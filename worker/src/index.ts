import "dotenv/config";
import { Worker } from "bullmq";
import { prisma } from "@repomind/db";
import { REVIEW_QUEUE_NAME, type ReviewJobData } from "@repomind/shared";
import { fetchPrDiff } from "./github";

const redisUrl = new URL(process.env.REDIS_URL!);

const worker = new Worker<ReviewJobData>(
  REVIEW_QUEUE_NAME,
  async (job) => {
    const review = await prisma.prReview.findUnique({
      where: { id: job.data.reviewId },
      include: { repo: true },
    });

    if (!review) {
      throw new Error(`review not found: ${job.data.reviewId}`);
    }
    console.log(
      "reviewing:",
      review.repo.fullName,
      "| PR #" + review.prNumber,
      "| sha:",
      review.headSha.slice(0, 7),
      "| status:",
      review.status,
      "| installation:",
      job.data.installationId,
    );

    const diff = await fetchPrDiff(
      job.data.installationId,
      review.repo.fullName,
      review.prNumber,
    );
    console.log("diff length:", diff.length);
    console.log(diff.slice(0, 300));
  },
  {
    connection: {
      host: redisUrl.hostname,
      port: Number(redisUrl.port) || 6379,
      password: redisUrl.password || undefined,
    },
  },
);
worker.on("completed", (job) => console.log("done:", job.id));
worker.on("failed", (job, err) => console.log("failed:", job?.id, err.message));

console.log("worker started");
