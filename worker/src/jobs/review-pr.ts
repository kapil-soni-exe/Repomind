import type { Job } from "bullmq";
import { prisma } from "@repomind/db";
import type { Issue, ReviewJobData } from "@repomind/shared";

import { fetchCompareDiff, fetchPrDiff } from "../pipeline/fetch-diff";
import { reviewDiff } from "../pipeline/call-llm";
import { parseValidLines, splitIssues } from "../pipeline/map-lines";
import {
  postReview,
  postSkipNotice,
  hasReviewBeenPosted,
} from "../pipeline/post-review";
import { filterDiff } from "../pipeline/filter-diff";
import { calculateCostUsd } from "../pipeline/cost";
import {
  claimReview,
  heartbeatReview,
  ownsReviewClaim,
  finishReviewClaim,
  HEARTBEAT_INTERVAL_MS,
  type ReviewClaim,
} from "../lib/review-claim";
import { toSafeErrorMessage } from "../lib/safe-error";
import { buildContext } from "../pipeline/build-context";
import { createGithubReader } from "../pipeline/read-file";
import { findBaseReview } from "../lib/find-base-review";
import { parseAddedLines, validateFix } from "../pipeline/validate-fix";
import { takeOriginal, takeSnippet } from "../pipeline/track-issues";
import { resolveOldIssues } from "../lib/resolve-issues";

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
          installation: {
            select: { id: true, userId: true, state: true },
          },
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
    return {
      ok: false,
      reason: `installation is ${repo.installation.state}`,
    };
  }

  return { ok: true, installationId: repo.installationId };
}

function startHeartbeat(claim: ReviewClaim) {
  const abortController = new AbortController();
  let consecutiveFailures = 0;
  let stopped = false;
  let lostClaim = false;
  let heartbeatInFlight = false;

  const abortClaim = (message: string) => {
    lostClaim = true;
    if (!abortController.signal.aborted) {
      abortController.abort(new Error(message));
    }
  };

  const timer = setInterval(() => {
    if (stopped || lostClaim || heartbeatInFlight) return;

    heartbeatInFlight = true;

    void heartbeatReview(claim)
      .then((alive) => {
        if (!alive) {
          console.error("Review claim lost during heartbeat:", claim.reviewId);
          abortClaim(`Review claim lost: ${claim.reviewId}`);
        } else {
          consecutiveFailures = 0;
        }
      })
      .catch((error) => {
        consecutiveFailures += 1;
        console.error("Review heartbeat failed:", claim.reviewId, error);
        if (consecutiveFailures >= 2) {
          abortClaim(`Review heartbeat failed repeatedly: ${claim.reviewId}`);
        }
      })
      .finally(() => {
        heartbeatInFlight = false;
      });
  }, HEARTBEAT_INTERVAL_MS);

  return {
    signal: abortController.signal,

    stop() {
      stopped = true;
      clearInterval(timer);
      if (!abortController.signal.aborted) {
        abortController.abort(
          new Error(`Review claim stopped: ${claim.reviewId}`),
        );
      }
    },

    async assertOwnership() {
      if (stopped || lostClaim || abortController.signal.aborted) {
        throw new Error(`Review claim lost: ${claim.reviewId}`);
      }

      const owned = await ownsReviewClaim(claim);

      if (!owned) {
        abortClaim(`Review claim ownership lost: ${claim.reviewId}`);
        throw new Error(`Review claim ownership lost: ${claim.reviewId}`);
      }
    },
  };
}

export async function processReviewJob(job: Job<ReviewJobData>) {
  const reviewId = job.data.reviewId;

  const initial = await prisma.prReview.findUnique({
    where: { id: reviewId },
    select: { id: true, status: true },
  });

  if (!initial) {
    throw new Error(`review not found: ${reviewId}`);
  }

  if (initial.status === "COMPLETED" || initial.status === "SKIPPED") {
    console.log("already processed, skipping:", reviewId, initial.status);
    return;
  }

  const claim = await claimReview(reviewId);

  if (!claim) {
    console.log(
      "review could not be claimed; another worker may own it:",
      reviewId,
    );
    return;
  }

  const heartbeat = startHeartbeat(claim);

  try {
    await heartbeat.assertOwnership();

    // Always load fresh data after acquiring the claim, including persisted issues.
    const row = await prisma.prReview.findUnique({
      where: { id: reviewId },
      include: { repo: true, issues: true },
    });

    if (!row) {
      throw new Error(`review disappeared after claim: ${reviewId}`);
    }

    const authz = await authorizeJob(row.id, job.data.installationId);

    if (!authz.ok) {
      const finished = await finishReviewClaim(claim, "SKIPPED", {
        errorMessage: `Not authorized: ${authz.reason}`,
      });

      if (!finished) {
        throw new Error(`Could not finish unauthorized review: ${reviewId}`);
      }

      console.warn(
        "job rejected, no GitHub or LLM call made:",
        reviewId,
        authz.reason,
      );
      return;
    }

    const installationId = authz.installationId;

    await heartbeat.assertOwnership();

    const base = await findBaseReview(row);
    const incremental = base
      ? await fetchCompareDiff(
          installationId,
          row.repo.fullName,
          base.headSha,
          row.headSha,
          {
            abortSignal: heartbeat.signal,
          },
        )
      : null;
    const rawDiff =
      incremental ??
      (await fetchPrDiff(installationId, row.repo.fullName, row.prNumber, {
        abortSignal: heartbeat.signal,
      }));
    console.log("review mode:", incremental === null ? "full" : "incremental");

    await heartbeat.assertOwnership();

    const { diff, skippedFiles } = filterDiff(rawDiff);

    if (diff.trim() === "") {
      const finished = await finishReviewClaim(claim, "SKIPPED", {
        errorMessage:
          "No reviewable files (only lock, generated or binary files changed)",
      });

      if (!finished) {
        throw new Error(`Could not finish skipped review: ${reviewId}`);
      }

      console.log(
        "skipped (nothing reviewable):",
        reviewId,
        skippedFiles.length,
      );
      return;
    }

    if (diff.length > MAX_DIFF_CHARS) {
      const finished = await finishReviewClaim(claim, "SKIPPED", {
        errorMessage: "Diff too large to review",
      });

      if (!finished) {
        throw new Error(`Could not finish oversized review: ${reviewId}`);
      }

      console.log("skipped (too large):", reviewId, diff.length);

      try {
        await postSkipNotice({
          installationId,
          fullName: row.repo.fullName,
          prNumber: row.prNumber,
          message:
            "RepoMind skipped this PR because the reviewable diff is too large " +
            "(limit: 40,000 characters, lock and generated files excluded). " +
            "Splitting it into smaller PRs lets RepoMind review it.",
          abortSignal: heartbeat.signal,
        });
      } catch (noticeError) {
        console.error("Failed to post skip notice:", reviewId, noticeError);
      }

      return;
    }

    await heartbeat.assertOwnership();

    const alreadyPosted = await hasReviewBeenPosted({
      reviewId: row.id,
      installationId,
      fullName: row.repo.fullName,
      prNumber: row.prNumber,
      abortSignal: heartbeat.signal,
    });

    await heartbeat.assertOwnership();

    const hasPersistedReview =
      row.model !== null &&
      row.summary !== null &&
      row.tokensIn !== null &&
      row.tokensOut !== null &&
      row.latencyMs !== null;

    if (alreadyPosted && hasPersistedReview) {
      const finished = await finishReviewClaim(claim, "COMPLETED");

      if (!finished) {
        throw new Error(
          `Could not complete existing GitHub review: ${reviewId}`,
        );
      }

      console.log(
        "Review already posted and DB result exists, skipping LLM:",
        reviewId,
      );
      return;
    }

    let summary: string;
    let issuesForPosting: Issue[];
    let totalIssuesCount: number;
    let totalTokensCount: number;

    if (hasPersistedReview) {
      // AI analysis for this immutable (repoId, prNumber, headSha) is already
      // persisted in DB (e.g., an earlier postReview failed/timed out or an
      // older GitHub comment lacked the marker). Reuse DB findings without calling LLM.
      console.log("Persisted DB review result exists, skipping LLM:", reviewId);
      summary = row.summary!;
      issuesForPosting = row.issues.map((issue) => ({
        file: issue.file,
        line: issue.line,
        severity: issue.severity,
        category: issue.category,
        title: issue.title,
        explanation: issue.explanation,
        ...(issue.suggestedFix !== null
          ? { suggestedFix: issue.suggestedFix }
          : {}),
        ...(issue.fix !== null
          ? { fix: issue.fix as unknown as Issue["fix"] }
          : {}),
      }));
      totalIssuesCount = issuesForPosting.length;
      totalTokensCount = (row.tokensIn ?? 0) + (row.tokensOut ?? 0);
    } else {
      if (alreadyPosted) {
        console.warn(
          "GitHub review exists but DB result is missing. Rebuilding DB result:",
          reviewId,
        );
      }

      let context = "";
      try {
        const readFile = await createGithubReader(
          installationId,
          row.repo.fullName,
          row.headSha,
          heartbeat.signal,
        );
        context = await buildContext(diff, readFile);
      } catch (error) {
        heartbeat.signal.throwIfAborted();
        console.warn(
          "context build failed, reviewing diff only:",
          reviewId,
          toSafeErrorMessage(error),
        );
      }
      console.log("context chars:", context.length);

      const ai = await reviewDiff(diff, {
        abortSignal: heartbeat.signal,
        context,
      });

      await heartbeat.assertOwnership();

      const added = parseAddedLines(diff);
      const reviewedIssues: Issue[] = ai.review.issues.map(
        ({ fix: _raw, ...issue }) => {
          const fix = validateFix({ ...issue, fix: _raw }, added);
          return fix ? { ...issue, fix } : issue;
        },
      );

      console.log(
        "fix per issue:",
        ai.review.issues.map((i, n) => ({
          raw: i.fix ? `${i.fix.startLine}-${i.fix.endLine}` : "none",
          validated: reviewedIssues[n].fix ? "ok" : "dropped",
        })),
      );

      summary = buildSummary(reviewedIssues);
      issuesForPosting = reviewedIssues;
      totalIssuesCount = ai.review.issues.length;
      totalTokensCount = ai.tokensIn + ai.tokensOut;

      const recheck = await authorizeJob(row.id, installationId);

      if (!recheck.ok) {
        const finished = await finishReviewClaim(claim, "SKIPPED", {
          errorMessage: `Not authorized: ${recheck.reason}`,
        });

        if (!finished) {
          throw new Error(`Could not finish unauthorized review: ${reviewId}`);
        }

        console.warn("authorization changed during processing:", reviewId);
        return;
      }

      await heartbeat.assertOwnership();

      // Claim ownership is checked inside the same transaction
      // before modifying issues or review metadata.
      await prisma.$transaction(
        async (tx) => {
          const ownership = await tx.prReview.updateMany({
            where: {
              id: reviewId,
              status: "PROCESSING",
              processingToken: claim.token,
            },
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

          if (ownership.count !== 1) {
            throw new Error(
              `Review claim lost before DB persistence: ${reviewId}`,
            );
          }

          await tx.issue.deleteMany({
            where: { reviewId },
          });

          await tx.issue.createMany({
            data: reviewedIssues.map((issue) => ({
              reviewId,
              ...issue,
              snippet: takeSnippet(issue, added),
              originalCode: takeOriginal(issue, added),
            })),
          });
        },
        { maxWait: 15_000, timeout: 30_000 },
      );
    }

    const { inline, outside } = splitIssues(
      issuesForPosting,
      parseValidLines(diff),
    );

    await heartbeat.assertOwnership();

    // Re-authorize immediately before posting to GitHub.
    const finalAuthz = await authorizeJob(row.id, installationId);

    if (!finalAuthz.ok) {
      const finished = await finishReviewClaim(claim, "SKIPPED", {
        errorMessage: `Not authorized: ${finalAuthz.reason}`,
      });

      if (!finished) {
        throw new Error(`Could not finish unauthorized review: ${reviewId}`);
      }

      console.warn("authorization changed before GitHub posting:", reviewId);
      return;
    }

    await heartbeat.assertOwnership();

    await postReview({
      reviewId: row.id,
      installationId: finalAuthz.installationId,
      fullName: row.repo.fullName,
      prNumber: row.prNumber,
      headSha: row.headSha,
      summary,
      inline,
      outside,
      abortSignal: heartbeat.signal,
      ensureOwnership: () => heartbeat.assertOwnership(),
    });

    console.log(
      "posted review:",
      inline.length,
      "inline,",
      outside.length,
      "outside",
    );

    try {
      const count = await resolveOldIssues({
        review: row,
        installationId,
        fullName: row.repo.fullName,
        signal: heartbeat.signal,
      });
      console.log("resolved old issues:", count);
    } catch (error) {
      console.warn(
        "issue tracking failed:",
        reviewId,
        toSafeErrorMessage(error),
      );
    }

    const completed = await finishReviewClaim(claim, "COMPLETED");

    if (!completed) {
      throw new Error(
        `GitHub review posted but DB claim was lost before completion: ${reviewId}`,
      );
    }

    console.log(
      "COMPLETED:",
      reviewId,
      "| issues:",
      totalIssuesCount,
      "| tokens:",
      totalTokensCount,
    );
  } catch (err) {
    // Full error goes to server logs only.
    console.error("Review failed:", reviewId, err);
    try {
      const failed = await finishReviewClaim(claim, "FAILED", {
        errorMessage: toSafeErrorMessage(err),
      });

      if (!failed) {
        console.warn(
          "Could not mark review FAILED because this worker no longer owns the claim:",
          reviewId,
        );
      }
    } catch (statusError) {
      console.error(
        "Failed to update review status to FAILED:",
        reviewId,
        statusError,
      );
    }

    throw err;
  } finally {
    heartbeat.stop();
  }
}
