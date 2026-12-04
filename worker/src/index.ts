import "dotenv/config";
import { Worker } from "bullmq";
import { REVIEW_QUEUE_NAME, type ReviewJobData } from "@repomind/shared";
import { processReviewJob } from "./jobs/review-pr";

const redisUrl = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");

const worker = new Worker<ReviewJobData>(REVIEW_QUEUE_NAME, processReviewJob, {
  connection: {
    host: redisUrl.hostname,
    port: Number(redisUrl.port) || 6379,
    password: redisUrl.password || undefined,
  },
});

worker.on("completed", (job) => console.log("done:", job.id));
worker.on("failed", (job, err) => console.log("failed:", job?.id, err.message));

console.log("worker started");