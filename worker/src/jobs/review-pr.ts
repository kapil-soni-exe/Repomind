import type { Job } from "bullmq";
import { prisma } from "@repomind/db";
import type { ReviewJobData } from "@repomind/shared";
import { fetchPrDiff } from "../pipeline/fetch-diff";
import { reviewDiff } from "../pipeline/call-llm";
import { parseValidLines, splitIssues } from "../pipeline/map-lines";
import {
  postReview,
  postSkipNotice,
  hasReviewBeenPosted,
} from "../pipeline/post-review";
import { filterDiff } from "../pipeline/filter-diff";
import { calculateCostUsd } from "../pipeline/cost";

const MAX_DIFF_CHARS = 40_000;

function buildSummary(issues: { severity: string }[]): string {
  if (issues.length === 0) return "No issues found in the added lines.";

  const parts = ["critical", "high", "medium", "low"]
    .map(
      (s) =>
        [
          s,
          issues.filter((i) => i.severity.toLowerCase() === s).length,
        ] as const,
    )
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${s}`)
    .join(", ");

  return `Found ${issues.length} issue${issues.length === 1 ? "" : "s"}: ${parts}.`;
}

type Authz =
  | { ok: true; installationId: number }
  | { ok: false; reason: string };

// Reads the CURRENT DB state, never trusts the queued job payload.
async function authorizeJob(
  reviewId: string,
  jobInstallationId: number,
): Promise<Authz> {
  const review = await prisma.prReview.findUnique({
    where: { id: reviewId },
    select: {
      repo: {
        select: {
          enabled: true,
          userId: true,
          installationId: true,
          installation: { select: { id: true, userId: true, state: true } },
        },
      },
    },
  });

  const repo = review?.repo;
  if (!repo) return { ok: false, reason: "repository not found" };
  if (!repo.enabled) return { ok: false, reason: "repository is disabled" };

  if (repo.installationId === null || !repo.installation) {
    return { ok: false, reason: "repository has no linked installation" };
  }
  if (repo.installationId !== jobInstallationId) {
    return {
      ok: false,
      reason: "job installation does not match the repository installation",
    };
  }
  if (
    repo.installation.id !== repo.installationId ||
    repo.installation.userId !== repo.userId
  ) {
    return { ok: false, reason: "installation owner mismatch" };
  }
  if (repo.installation.state !== "ACTIVE") {
    return { ok: false, reason: `installation is ${repo.installation.state}` };
  }

  return { ok: true, installationId: repo.installationId };
}

async function skipUnauthorized(reviewId: string, reason: string) {
  await prisma.prReview.updateMany({
    where: { id: reviewId, status: { in: ["PENDING", "FAILED"] } },
    data: {
      status: "SKIPPED",
      errorMessage: `Not authorized: ${reason}`,
      completedAt: new Date(),
    },
  });
  console.warn("job rejected, no GitHub or LLM call made:", reviewId, reason);
}

export async function processReviewJob(job: Job<ReviewJobData>) {
  const row = await prisma.prReview.findUnique({
    where: { id: job.data.reviewId },
    include: { repo: true },
  });

  if (!row) throw new Error(`review not found: ${job.data.reviewId}`);

  if (row.status === "COMPLETED" || row.status === "SKIPPED") {
    console.log("already processed, skipping:", row.id, row.status);
    return;
  }

  if (row.status === "FAILED") {
    console.log("Retrying failed review:", row.id);
  }

  try {
    // Authorize BEFORE any GitHub or LLM call. From here on use only the
    // validated id, never job.data.installationId.
    const authz = await authorizeJob(row.id, job.data.installationId);
    if (!authz.ok) {
      await skipUnauthorized(row.id, authz.reason);
      return;
    }
    const installationId = authz.installationId;

    const rawDiff = await fetchPrDiff(
      installationId,
      row.repo.fullName,
      row.prNumber,
    );

    const { diff, skippedFiles } = filterDiff(rawDiff);

    if (diff.trim() === "") {
      await prisma.prReview.update({
        where: { id: row.id },
        data: {
          status: "SKIPPED",
          errorMessage:
            "No reviewable files (only lock, generated or binary files changed)",
          completedAt: new Date(),
        },
      });

      console.log("skipped (nothing reviewable):", row.id, skippedFiles.length);
      return;
    }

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

      try {
        await postSkipNotice({
          installationId,
          fullName: row.repo.fullName,
          prNumber: row.prNumber,
          message:
            "RepoMind skipped this PR because the reviewable diff is too large " +
            "(limit: 40,000 characters, lock and generated files excluded). " +
            "Splitting it into smaller PRs lets RepoMind review it.",
        });
      } catch (noticeError) {
        console.error("Failed to post skip notice:", row.id, noticeError);
      }

      return;
    }

    // Check GitHub before spending tokens on another LLM call.
    const alreadyPosted = await hasReviewBeenPosted({
      reviewId: row.id,
      installationId,
      fullName: row.repo.fullName,
      prNumber: row.prNumber,
    });

    // Only skip the LLM when the AI result was already saved in the DB.
    const hasPersistedAiResult =
      row.rawOutput !== null &&
      row.model !== null &&
      row.summary !== null &&
      row.tokensIn !== null &&
      row.tokensOut !== null &&
      row.latencyMs !== null;

    if (alreadyPosted && hasPersistedAiResult) {
      await prisma.prReview.update({
        where: { id: row.id },
        data: {
          status: "COMPLETED",
          errorMessage: null,
          completedAt: new Date(),
        },
      });

      console.log(
        "Review already posted and DB result exists, skipping LLM:",
        row.id,
      );
      return;
    }

    if (alreadyPosted && !hasPersistedAiResult) {
      console.warn(
        "GitHub review exists but DB result is incomplete. Rebuilding DB result:",
        row.id,
      );
    }

    const ai = await reviewDiff(diff);
    const summary = buildSummary(ai.review.issues);

    // Re-check before persisting or posting anything: the installation may
    // have been suspended, deleted or re-linked while the LLM was running.
    const recheck = await authorizeJob(row.id, installationId);
    if (!recheck.ok) {
      await skipUnauthorized(row.id, recheck.reason);
      return;
    }

    const { inline, outside } = splitIssues(
      ai.review.issues,
      parseValidLines(diff),
    );

    // Persist AI output before posting to GitHub.
    // Transaction keeps issues and review metadata consistent.
    await prisma.$transaction(
      async (tx) => {
        await tx.issue.deleteMany({
          where: { reviewId: row.id },
        });

        await tx.issue.createMany({
          data: ai.review.issues.map((i) => ({
            reviewId: row.id,
            ...i,
          })),
        });

        await tx.prReview.update({
          where: { id: row.id },
          data: {
            errorMessage: null,
            summary,
            rawOutput: ai.rawOutput,
            model: ai.model,
            tokensIn: ai.tokensIn,
            tokensOut: ai.tokensOut,
            latencyMs: ai.latencyMs,
            costUsd: calculateCostUsd(ai.model, ai.tokensIn, ai.tokensOut),
          },
        });
      },
      { maxWait: 15_000, timeout: 30_000 },
    );

    // Post only after the AI result is safely stored.
    // postReview also checks the marker to prevent duplicate GitHub reviews.
    await postReview({
      reviewId: row.id,
      installationId: recheck.installationId,
      fullName: row.repo.fullName,
      prNumber: row.prNumber,
      headSha: row.headSha,
      summary,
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

    // Mark completed only after GitHub posting succeeds.
    await prisma.prReview.update({
      where: { id: row.id },
      data: {
        status: "COMPLETED",
        errorMessage: null,
        completedAt: new Date(),
      },
    });

    console.log(
      "COMPLETED:",
      row.id,
      "| issues:",
      ai.review.issues.length,
      "| tokens:",
      ai.tokensIn + ai.tokensOut,
    );
  } catch (err) {
    try {
      await prisma.prReview.update({
        where: { id: row.id },
        data: {
          status: "FAILED",
          errorMessage: String(err).slice(0, 500),
        },
      });
    } catch (statusError) {
      console.error(
        "Failed to update review status to FAILED:",
        row.id,
        statusError,
      );
    }

    // Preserve the original processing error for BullMQ retry handling.
    throw err;
  }
}