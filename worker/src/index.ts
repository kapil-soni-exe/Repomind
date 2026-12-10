
import "dotenv/config";
import { Worker } from "bullmq";
import { REVIEW_QUEUE_NAME, type ReviewJobData } from "@repomind/shared";
import { processReviewJob } from "./jobs/review-pr";

function createRedisConnection() {
  const redisUrl = new URL(
    process.env.REDIS_URL ?? "redis://localhost:6379",
  );

  if (!["redis:", "rediss:"].includes(redisUrl.protocol)) {
    throw new Error(
      `Unsupported Redis protocol: ${redisUrl.protocol}`,
    );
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

    ...(redisUrl.protocol === "rediss:"
      ? { tls: {} }
      : {}),

    connectTimeout: 10_000,
    maxRetriesPerRequest: null,
  };
}

const worker = new Worker<ReviewJobData>(
  REVIEW_QUEUE_NAME,
  processReviewJob,
  {
    connection: createRedisConnection(),
    concurrency:2
  },
);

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

// Graceful shutdown
async function shutdown(signal: string) {
  console.log(`${signal} received. Shutting down worker...`);

  try {
    await worker.close();
    console.log("Worker shut down successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Worker shutdown failed:", error);
    process.exit(1);
  }
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
