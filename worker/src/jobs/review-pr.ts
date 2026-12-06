import type { Job } from "bullmq";
import { prisma } from "@repomind/db";
import type { ReviewJobData } from "@repomind/shared";
import { fetchPrDiff } from "../pipeline/fetch-diff";
import { reviewDiff } from "../pipeline/call-llm";
import { parseValidLines, splitIssues } from "../pipeline/map-lines";
import { postReview } from "../pipeline/post-review";

const MAX_DIFF_CHARS = 40_000;

export async function processReviewJob(job: Job<ReviewJobData>) {
  const row = await prisma.prReview.findUnique({
    where: { id: job.data.reviewId },
    include: { repo: true },
  });
  if (!row) throw new Error(`review not found: ${job.data.reviewId}`);

  if (row.status !== "PENDING") {
    console.log("already processed, skipping:", row.id, row.status);
    return;
  }

  try {
    const diff = await fetchPrDiff(
      job.data.installationId,
      row.repo.fullName,
      row.prNumber,
    );

    if (diff.length > MAX_DIFF_CHARS) {
      await prisma.prReview.update({
        where: { id: row.id },
        data: {
          status: "SKIPPED",
          errorMessage: "Diff too large to review",
          completedAt: new Date(),
        },
      });
      console.log("skipped (too large):", row.id, diff.length);
      return;
    }

    const ai = await reviewDiff(diff);

    const { inline, outside } = splitIssues(
      ai.review.issues,
      parseValidLines(diff),
    );

    await postReview({
      installationId: job.data.installationId,
      fullName: row.repo.fullName,
      prNumber: row.prNumber,
      headSha: row.headSha,
      summary: ai.review.summary,
      inline,
      outside,
    });
    console.log(
      "posted review:",
      inline.length,
      "inline,",
      outside.length,
      "outside",
    );

    await prisma.$transaction(
      async (tx) => {
        await tx.issue.createMany({
          data: ai.review.issues.map((i) => ({ reviewId: row.id, ...i })),
        });
        await tx.prReview.update({
          where: { id: row.id },
          data: {
            status: "COMPLETED",
            summary: ai.review.summary,
            model: ai.model,
            tokensIn: ai.tokensIn,
            tokensOut: ai.tokensOut,
            latencyMs: ai.latencyMs,
            completedAt: new Date(),
          },
        });
      },
      { maxWait: 15_000, timeout: 30_000 },
    );

    console.log(
      "COMPLETED:",
      row.id,
      "| issues:",
      ai.review.issues.length,
      "| tokens:",
      ai.tokensIn + ai.tokensOut,
    );
  } catch (err) {
    await prisma.prReview.update({
      where: { id: row.id },
      data: { status: "FAILED", errorMessage: String(err).slice(0, 500) },
    });
    throw err;
  }
}
