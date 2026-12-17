import "dotenv/config";
import http from "node:http";
import { Queue, Worker } from "bullmq";
import { REVIEW_QUEUE_NAME, type ReviewJobData } from "@repomind/shared";

import { processReviewJob } from "./jobs/review-pr";
import { startRecoveryScheduler } from "./lib/recovery-scheduler";

function createRedisConnection(maxRetriesPerRequest: number | null) {
  const rawUrl = process.env.REDIS_URL;

  if (!rawUrl) {
    throw new Error("REDIS_URL is not set");
  }

  let redisUrl: URL;

  try {
    redisUrl = new URL(rawUrl);
  } catch {
    throw new Error("REDIS_URL is not a valid URL");
  }

  if (!["redis:", "rediss:"].includes(redisUrl.protocol)) {
    throw new Error(`Unsupported Redis protocol: ${redisUrl.protocol}`);
  }

  return {
    host: redisUrl.hostname,
    port: Number(redisUrl.port) || 6379,

    username: redisUrl.username
      ? decodeURIComponent(redisUrl.username)
      : undefined,

    password: redisUrl.password
      ? decodeURIComponent(redisUrl.password)
      : undefined,

    ...(redisUrl.protocol === "rediss:" ? { tls: {} } : {}),

    connectTimeout: 10_000,
    maxRetriesPerRequest,
    ...(maxRetriesPerRequest !== null ? { enableOfflineQueue: false } : {}),
  };
}

// Dedicated recovery producer queue.
const recoveryQueue = new Queue<ReviewJobData>(REVIEW_QUEUE_NAME, {
  connection: createRedisConnection(1),
});

// Review worker.
const worker = new Worker<ReviewJobData>(REVIEW_QUEUE_NAME, processReviewJob, {
  connection: createRedisConnection(null),
  concurrency: 2,
});

// Start stale-review recovery scheduler.
const recoveryScheduler = startRecoveryScheduler(recoveryQueue);
recoveryQueue.on("error", (error) => {
  console.error("Recovery queue connection error:", error);
});

worker.on("ready", () => {
  console.log("Redis connected. Worker is ready.");
});

worker.on("completed", (job) => {
  console.log("Review completed:", job.id);
});

worker.on("failed", (job, error) => {
  console.error("Review failed:", job?.id, error.message);
});

worker.on("error", (error) => {
  console.error("Worker connection error:", error);
});

console.log("Review worker initialized");

// Render web service needs an open port; also used as the wake-up ping target.
const port = Number(process.env.PORT) || 3001;

const server = http.createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("ok");
});

server.listen(port, () => {
  console.log(`Health server listening on port ${port}`);
});

// Graceful shutdown.
let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`${signal} received. Shutting down worker...`);

  try {
    // Stop accepting new pings.
    server.close();

    // Stop scheduler before closing queues.
    await recoveryScheduler.stop();

    await worker.close();
    await recoveryQueue.close();

    console.log("Worker shut down successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Worker shutdown failed:", error);
    process.exit(1);
  }
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));