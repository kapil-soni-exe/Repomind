"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@repomind/db";
import { auth } from "@/lib/auth";
import { getReviewQueue } from "@/lib/queue";
import { rateLimit } from "@/lib/rate-limit";
import { wakeWorker } from "@/lib/wake-worker";
import { applyFix } from "@/lib/apply-fix";

export async function applyFixAction(
  repoId: string,
  reviewId: string,
  issueId: string,
  commitMessage?: string,
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, message: "Unauthorized" };

  const limit = await rateLimit(`applyfix:${userId}`, 20, 3600);
  if (!limit.ok) return { ok: false, message: "Too many requests, try later" };

  const result = await applyFix(userId, repoId, reviewId, issueId, commitMessage);
  if (result.ok) revalidatePath(`/repos/${repoId}/reviews/${reviewId}`);
  return result;
}

export async function retryReview(
  repoId: string,
  reviewId: string,
): Promise<void> {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    throw new Error("Unauthorized");
  }

  if (!repoId || !reviewId) {
    return;
  }

  const review = await prisma.prReview.findFirst({
    where: {
      id: reviewId,
      repoId,
      repo: { userId },
    },
    select: {
      id: true,
      repo: {
        select: {
          installationId: true,
        },
      },
    },
  });

  const installationId = review?.repo.installationId;
  if (!review || installationId === null || installationId === undefined) {
    return;
  }

  const limit = await rateLimit(`retry:${userId}`, 5, 3600);
  if (!limit.ok) {
    return;
  }

  // Atomically transition FAILED -> PENDING so concurrent clicks cannot enqueue twice.
  const reactivated = await prisma.prReview.updateMany({
    where: {
      id: review.id,
      status: "FAILED",
      repo: { userId },
    },
    data: {
      status: "PENDING",
      errorMessage: null,
      completedAt: null,
      processingToken: null,
      processingStartedAt: null,
      processingHeartbeatAt: null,
      recoveryCount: 0,
    },
  });

  if (reactivated.count !== 1) {
    return;
  }

  try {
    const queue = getReviewQueue();

    // A finished job with the same id would make add() a silent no-op.
    const existingJob = await queue.getJob(reviewId);
    if (existingJob) {
      const state = await existingJob.getState();
      if (state === "failed" || state === "completed") {
        await existingJob.remove();
      }
    }

    await queue.add(
      "review",
      { reviewId, installationId },
      { jobId: reviewId },
    );
  } catch (error) {
    // Keep the row in PENDING so the worker recovery sweep picks it up.
    console.error(
      "Failed to enqueue retry review job:",
      reviewId,
      error instanceof Error ? error.message : "Unknown enqueue error",
    );
  }

  after(() => wakeWorker());
  revalidatePath(`/repos/${repoId}/reviews/${reviewId}`);
}
