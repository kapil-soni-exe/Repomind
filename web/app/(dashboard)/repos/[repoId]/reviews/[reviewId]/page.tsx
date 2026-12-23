import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  GitCommit,
} from "lucide-react";
import { prisma } from "@repomind/db";
import { FixSchema } from "@repomind/shared";
import { auth } from "@/lib/auth";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SeverityBadge } from "@/components/review/SeverityBadge";
import {
  ReviewFindings,
  type ReviewIssueItem,
} from "@/components/review/ReviewFindings";
import { RetryReviewForm } from "@/components/review/RetryReviewForm";
import { AutoRefresh } from "@/components/review/AutoRefresh";
import { retryReview } from "./actions";

const SEVERITY_PRIORITY: Record<ReviewIssueItem["severity"], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function ReviewDetailSkeleton() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div className="h-4 w-40 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
      <div className="h-8 w-80 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
      <div className="h-24 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
      <div className="h-56 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
    </div>
  );
}

async function ReviewDetailContent({
  params,
}: {
  params: Promise<{ repoId: string; reviewId: string }>;
}) {
  await connection();
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  const { repoId, reviewId } = await params;

  const review = await prisma.prReview.findFirst({
    where: {
      id: reviewId,
      repoId,
      repo: {
        userId: session.user.id,
      },
    },
    include: {
      repo: true,
      issues: true,
    },
  });

  if (!review) {
    notFound();
  }

  const earlierOpenRaw = await prisma.issue.findMany({
    where: {
      status: "OPEN",
      snippet: { not: null },
      review: {
        repoId: review.repoId,
        prNumber: review.prNumber,
        createdAt: { lt: review.createdAt },
        repo: {
          userId: session.user.id,
        },
      },
    },
    orderBy: [{ review: { createdAt: "desc" } }, { line: "asc" }],
    select: {
      id: true,
      file: true,
      line: true,
      severity: true,
      category: true,
      title: true,
      snippet: true,
      review: {
        select: {
          id: true,
          headSha: true,
        },
      },
    },
  });

  const earlierOpenIssues = earlierOpenRaw
    .filter((issue) => Boolean(issue.snippet && issue.snippet.trim().length > 0))
    .sort((a, b) => {
      const sevDiff =
        SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity];
      if (sevDiff !== 0) return sevDiff;
      const fileDiff = a.file.localeCompare(b.file);
      if (fileDiff !== 0) return fileDiff;
      return a.line - b.line;
    });

  const severityCounts: Record<ReviewIssueItem["severity"], number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };

  for (const issue of review.issues) {
    severityCounts[issue.severity] += 1;
  }

  const sortedIssues: ReviewIssueItem[] = [...review.issues]
    .sort((a, b) => {
      const severityDiff =
        SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity];
      if (severityDiff !== 0) return severityDiff;

      const fileDiff = a.file.localeCompare(b.file);
      if (fileDiff !== 0) return fileDiff;

      return a.line - b.line;
    })
    .map((issue) => {
      const parsedFix =
        issue.fix !== null && issue.fix !== undefined
          ? FixSchema.safeParse(issue.fix)
          : null;

      return {
        id: issue.id,
        file: issue.file,
        line: issue.line,
        severity: issue.severity,
        category: issue.category,
        title: issue.title,
        explanation: issue.explanation,
        suggestedFix: issue.suggestedFix,
        fix: parsedFix?.success ? parsedFix.data : null,
        originalCode: issue.originalCode,
        snippet: issue.snippet,
        status: issue.status,
        resolvedSha: issue.resolvedSha,
        fixCommitSha: issue.fixCommitSha,
      };
    });

  const tokensIn = review.tokensIn ?? 0;
  const tokensOut = review.tokensOut ?? 0;
  const latencySeconds = ((review.latencyMs ?? 0) / 1000).toFixed(2);
  const isInProgress =
    review.status === "PENDING" || review.status === "PROCESSING";
  const githubPrUrl = `https://github.com/${review.repo.fullName}/pull/${review.prNumber}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <AutoRefresh active={isInProgress} />
      <div className="space-y-3">
        <Link
          href={`/repos/${repoId}`}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{review.repo.fullName}</span>
        </Link>

        <header className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <h1
              title={review.prTitle}
              className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--ink-primary)]"
            >
              <span className="mr-2 font-mono tabular-nums text-[var(--accent-text)]">
                #{review.prNumber}
              </span>
              {review.prTitle}
            </h1>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
              <StatusBadge status={review.status} />
              <a
                href={githubPrUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
              >
                <span>Open on GitHub</span>
                <ExternalLink aria-hidden="true" className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1">
                <GitCommit aria-hidden="true" className="h-3.5 w-3.5" />
                {review.headSha.slice(0, 7)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{review.model ?? "gemini"}</span>
              <span aria-hidden="true">·</span>
              <span>
                {tokensIn.toLocaleString("en-US")} in /{" "}
                {tokensOut.toLocaleString("en-US")} out
              </span>
              <span aria-hidden="true">·</span>
              <span>{latencySeconds}s</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs tabular-nums">
              <span style={{ color: "var(--severity-critical)" }}>
                {severityCounts.critical} critical
              </span>
              <span style={{ color: "var(--severity-high)" }}>
                {severityCounts.high} high
              </span>
              <span style={{ color: "var(--severity-medium)" }}>
                {severityCounts.medium} medium
              </span>
              <span style={{ color: "var(--severity-low)" }}>
                {severityCounts.low} low
              </span>
            </div>
          </div>
        </header>
      </div>

      {/* FAILED / SKIPPED Error or Reason Banner */}
      {(review.status === "FAILED" || review.status === "SKIPPED") && (
        <section
          aria-label="Review status details"
          style={{
            borderColor:
              review.status === "FAILED"
                ? "var(--severity-critical-border)"
                : "var(--border-subtle)",
            backgroundColor:
              review.status === "FAILED"
                ? "var(--severity-critical-bg)"
                : "var(--bg-surface)",
          }}
          className="flex items-start gap-3 rounded-[var(--radius-md)] border p-4"
        >
          <AlertCircle
            aria-hidden="true"
            style={{
              color:
                review.status === "FAILED"
                  ? "var(--severity-critical)"
                  : "var(--ink-muted)",
            }}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-primary)]">
              {review.status === "FAILED" ? "Review Failed" : "Review Skipped"}
            </p>
            <p className="font-mono text-xs leading-relaxed text-[var(--ink-secondary)] break-words">
              {review.errorMessage?.trim() ||
                (review.status === "FAILED"
                  ? "Automated analysis failed before completing."
                  : "Automated review was skipped for this pull request.")}
            </p>
          </div>
        </section>
      )}

      {review.status === "FAILED" && (
        <RetryReviewForm action={retryReview.bind(null, repoId, reviewId)} />
      )}

      {/* AI Summary */}
      {review.summary && (
        <section
          aria-label="Review summary"
          className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
        >
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Summary
          </h2>
          <p className="text-sm leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
            {review.summary}
          </p>
        </section>
      )}

      {/* Still open from earlier reviews (not counted in this review's totals) */}
      {earlierOpenIssues.length > 0 && (
        <section
          aria-label="Still open from earlier reviews"
          className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Still open from earlier reviews
            </h2>
            <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
              {earlierOpenIssues.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {earlierOpenIssues.map((item) => (
              <Link
                key={item.id}
                href={`/repos/${repoId}/reviews/${item.review.id}`}
                className="flex flex-col gap-2 px-4 py-3 transition-colors duration-150 hover:bg-[var(--bg-surface-hover)] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={item.severity} />
                    <span
                      title={item.title}
                      className="truncate text-sm font-medium text-[var(--ink-primary)]"
                    >
                      {item.title}
                    </span>
                  </div>
                  <p
                    title={`${item.file}:${item.line}`}
                    className="truncate font-mono text-xs text-[var(--ink-muted)]"
                  >
                    {item.file}:{item.line}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 font-mono text-xs text-[var(--ink-secondary)]">
                  <span>{item.review.headSha.slice(0, 7)}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[var(--ink-muted)]"
                  />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Findings Grouped by File */}
      <ReviewFindings
        repoId={repoId}
        reviewId={review.id}
        issues={sortedIssues}
        reviewStatus={review.status}
        errorMessage={review.errorMessage}
      />
    </div>
  );
}

export default function ReviewDetailPage({
  params,
}: {
  params: Promise<{ repoId: string; reviewId: string }>;
}) {
  return (
    <Suspense fallback={<ReviewDetailSkeleton />}>
      <ReviewDetailContent params={params} />
    </Suspense>
  );
}
