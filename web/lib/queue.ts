import { Queue } from "bullmq";
import { REVIEW_QUEUE_NAME } from "@repomind/shared";

const redisUrl = new URL(process.env.REDIS_URL ?? "redis://localhost:6379")

const globalForQueue = globalThis as unknown as {reviewQueue?:Queue}

export const reviewQueue=
 globalForQueue.reviewQueue??
 new Queue(REVIEW_QUEUE_NAME,{
    connection:{
        host:redisUrl.hostname,
        port:Number(redisUrl.port) || 6379,
        password:redisUrl.password || undefined
    }
 });

 if (process.env.NODE_ENV !== "production") globalForQueue.reviewQueue = reviewQueue;