import { Queue } from "bullmq";
import { prisma } from "@repomind/db";
import { type ReviewJobData } from "@repomind/shared";

import {
  LEASE_DURATION_MS,
  recoverStaleReview,
  STALE_LEASE_ERROR,
} from "./review-claim";

const RECOVERY_INTERVAL_MS = 30_000;
const RECOVERY_BATCH_SIZE = 100;
const MAX_RECOVERIES = 3;

// A PENDING row younger than this may still be on its way into the queue.
const PENDING_MIN_AGE_MS = 5 * 60 * 1000;
// Older PENDING reviews are no longer worth reviewing (PR likely moved on).
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function startRecoveryScheduler(queue: Queue<ReviewJobData>) {
  let running = false;

  async function recover() {
    if (running) return;
    running = true;

    try {
      const cutoff = new Date(Date.now() - LEASE_DURATION_MS);

      // 1. Find stale PROCESSING reviews.
      const staleReviews = await prisma.prReview.findMany({
        where: {
          status: "PROCESSING",
          OR: [
            { processingHeartbeatAt: { lt: cutoff } },
            {
              processingHeartbeatAt: null,
              processingStartedAt: { lt: cutoff },
            },
          ],
        },
        select: { id: true },
        take: RECOVERY_BATCH_SIZE,
        orderBy: { processingStartedAt: "asc" },
      });

      // 2. Atomically release their expired leases.
      for (const review of staleReviews) {
        const recovered = await recoverStaleReview(review.id);

        if (recovered) {
          console.warn("Recovered stale review:", review.id);
        }
      }

      // Repos that lost their installation: nothing left to recover.
      await prisma.prReview.updateMany({
        where: {
          status: "FAILED",
          errorMessage: STALE_LEASE_ERROR,
          repo: { installationId: null },
        },
        data: {
          status: "SKIPPED",
          errorMessage: "Recovery skipped: repository has no installation",
          completedAt: new Date(),
        },
      });

      // Too many stale leases: stop retrying and keep the row for inspection.
      await prisma.prReview.updateMany({
        where: {
          status: "FAILED",
          errorMessage: STALE_LEASE_ERROR,
          recoveryCount: { gt: MAX_RECOVERIES },
        },
        data: { errorMessage: "Gave up after repeated stale-lease recoveries" },
      });

      // 3. Find reviews that still need queue delivery.
      const pendingRecovery = await prisma.prReview.findMany({
        where: {
          status: "FAILED",
          errorMessage: STALE_LEASE_ERROR,
          recoveryCount: { lte: MAX_RECOVERIES },
        },
        select: {
          id: true,
          repo: {
            select: { installationId: true },
          },
        },
        take: RECOVERY_BATCH_SIZE,
        orderBy: { createdAt: "asc" },
      });

      // 4. Re-enqueue using a separate deterministic job ID.
      for (const review of pendingRecovery) {
        const installationId = review.repo.installationId;

        if (installationId === null) {
          console.error(
            "Recovery skipped: repository has no installation:",
            review.id,
          );
          continue;
        }

        try {
          await queue.add(
            "review",
            {
              reviewId: review.id,
              installationId,
            },
            {
              jobId: `recovery-${review.id}`,
              attempts: 3,
              backoff: {
                type: "exponential",
                delay: 2_000,
              },
              removeOnComplete: true,
              removeOnFail: true,
            },
          );

          console.log("Recovery job enqueued:", review.id);
        } catch (error) {
          // Keep the DB marker. The next scheduler cycle will retry.
          console.error("Recovery enqueue failed:", review.id, error);
        }
      }

      // 5. Sweep PENDING reviews that never reached the queue
      // (for example the webhook returned 503 while Redis was down).
      const pendingCutoff = new Date(Date.now() - PENDING_MIN_AGE_MS);

      const expiredCutoff = new Date(Date.now() - PENDING_MAX_AGE_MS);

      await prisma.prReview.updateMany({
        where: { status: "PENDING", createdAt: { lt: expiredCutoff } },
        data: {
          status: "SKIPPED",
          errorMessage: "Pending review expired before it could be processed",
          completedAt: new Date(),
        },
      });

      const stuckPending = await prisma.prReview.findMany({
        where: {
          status: "PENDING",
          createdAt: { gte: expiredCutoff, lt: pendingCutoff },
        },
        select: {
          id: true,
          repo: { select: { installationId: true } },
        },
        take: RECOVERY_BATCH_SIZE,
        orderBy: { createdAt: "asc" },
      });

      for (const pending of stuckPending) {
        const pendingInstallationId = pending.repo.installationId;

        if (pendingInstallationId === null) {
          await prisma.prReview.updateMany({
            where: { id: pending.id, status: "PENDING" },
            data: {
              status: "SKIPPED",
              errorMessage:
                "Pending sweep skipped: repository has no installation",
              completedAt: new Date(),
            },
          });
          continue;
        }

        try {
          await queue.add(
            "review",
            { reviewId: pending.id, installationId: pendingInstallationId },
            {
              jobId: `pending-${pending.id}`,
              attempts: 3,
              backoff: { type: "exponential", delay: 2_000 },
              removeOnComplete: true,
              removeOnFail: true,
            },
          );
          console.log("Pending sweep enqueued:", pending.id);
        } catch (error) {
          console.error("Pending sweep enqueue failed:", pending.id, error);
        }
      }
    } catch (error) {
      console.error("Recovery scheduler cycle failed:", error);
    } finally {
      running = false;
    }
  }

  const timer = setInterval(() => {
    void recover();
  }, RECOVERY_INTERVAL_MS);

  // Run once immediately at startup.
  void recover();

  return {
    async stop() {
      clearInterval(timer);

      // Wait for an active recovery cycle to finish.
      while (running) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    },
  };
}
