
import { randomUUID } from "node:crypto";
import { prisma } from "@repomind/db";

export const LEASE_DURATION_MS = 5 * 60 * 1000;
export const HEARTBEAT_INTERVAL_MS = 30 * 1000;
export const STALE_LEASE_ERROR =
  "Processing lease expired; scheduled recovery required";

export type ReviewClaim = {
  reviewId: string;
  token: string;
};

export async function claimReview(
  reviewId: string,
): Promise<ReviewClaim | null> {
  const token = randomUUID();
  const now = new Date();

  const result = await prisma.prReview.updateMany({
    where: {
      id: reviewId,
      status: { in: ["PENDING", "FAILED"] },
    },
    data: {
      status: "PROCESSING",
      processingToken: token,
      processingStartedAt: now,
      processingHeartbeatAt: now,
      errorMessage: null,
      completedAt: null,
    },
  });

  return result.count === 1 ? { reviewId, token } : null;
}

export async function heartbeatReview(
  claim: ReviewClaim,
): Promise<boolean> {
  const result = await prisma.prReview.updateMany({
    where: {
      id: claim.reviewId,
      status: "PROCESSING",
      processingToken: claim.token,
    },
    data: {
      processingHeartbeatAt: new Date(),
    },
  });

  return result.count === 1;
}

export async function ownsReviewClaim(
  claim: ReviewClaim,
): Promise<boolean> {
  const review = await prisma.prReview.findFirst({
    where: {
      id: claim.reviewId,
      status: "PROCESSING",
      processingToken: claim.token,
    },
    select: { id: true },
  });

  return review !== null;
}

export async function finishReviewClaim(
  claim: ReviewClaim,
  status: "COMPLETED" | "FAILED" | "SKIPPED",
  options?: {
    errorMessage?: string | null;
    completedAt?: Date | null;
  },
): Promise<boolean> {
  const result = await prisma.prReview.updateMany({
    where: {
      id: claim.reviewId,
      status: "PROCESSING",
      processingToken: claim.token,
    },
    data: {
      status,
      processingToken: null,
      processingStartedAt: null,
      processingHeartbeatAt: null,
      errorMessage: options?.errorMessage ?? null,
      completedAt:
        options?.completedAt === undefined
          ? status === "COMPLETED" || status === "SKIPPED"
            ? new Date()
            : null
          : options.completedAt,
    },
  });

  return result.count === 1;
}

/**
 * Atomically releases a stale lease.
 * A worker that updates its heartbeat concurrently will not be reclaimed.
 */
export async function recoverStaleReview(
  reviewId: string,
): Promise<boolean> {
  const cutoff = new Date(Date.now() - LEASE_DURATION_MS);

  const result = await prisma.prReview.updateMany({
    where: {
      id: reviewId,
      status: "PROCESSING",
      OR: [
        { processingHeartbeatAt: { lt: cutoff } },
        {
          processingHeartbeatAt: null,
          processingStartedAt: { lt: cutoff },
        },
      ],
    },
    data: {
      status: "FAILED",
      processingToken: null,
      errorMessage: STALE_LEASE_ERROR,
      recoveryCount:{increment:1},
      processingStartedAt: null,
      processingHeartbeatAt: null,
      completedAt: null,
    },
  });

  return result.count === 1;
}
