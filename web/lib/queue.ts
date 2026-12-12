import { Queue } from "bullmq";
import { REVIEW_QUEUE_NAME, type ReviewJobData } from "@repomind/shared";

function createRedisConnection() {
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
    connectTimeout: 5_000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  };
}

const globalForQueue = globalThis as typeof globalThis & {
  reviewQueue?: Queue<ReviewJobData>;
};

export function getReviewQueue(): Queue<ReviewJobData> {
  if (!globalForQueue.reviewQueue) {
    globalForQueue.reviewQueue = new Queue<ReviewJobData>(REVIEW_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2_000,
        },
        removeOnComplete: {
          age: 24 * 60 * 60,
          count: 1_000,
        },
        removeOnFail: {
          age: 7 * 24 * 60 * 60,
        },
      },
    });
  }

  return globalForQueue.reviewQueue;
}
