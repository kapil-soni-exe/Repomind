import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeft,
  ChevronRight,
  GitCommit,
  GitPullRequest,
} from "lucide-react";
import { prisma } from "@repomind/db";
import { auth } from "@/lib/auth";
import {
  StatusBadge,
  type ReviewStatusType,
} from "@/components/ui/StatusBadge";
import { AutoRefresh } from "@/components/review/AutoRefresh";

type SeverityKey = "critical" | "high" | "medium" | "low";

function formatRelativeDate(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.max(0, Math.floor(diffMs / 1000));

  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getReviewGutterColor(
  status: ReviewStatusType,
  counts: Record<SeverityKey, number>,
): string {
  if (counts.critical > 0) return "var(--severity-critical)";
  if (counts.high > 0) return "var(--severity-high)";
  if (counts.medium > 0) return "var(--severity-medium)";
  if (counts.low > 0) return "var(--severity-low)";

  switch (status) {
    case "FAILED":
      return "var(--status-failed)";
    case "PENDING":
    case "PROCESSING":
      return "var(--status-pending)";
    case "COMPLETED":
      return "var(--status-completed)";
    case "SKIPPED":
      return "var(--border-strong)";
    default: {
      const exhaustiveCheck: never = status;
      return exhaustiveCheck;
    }
  }
}

function RepoDetailSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="h-4 w-28 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
      <div className="h-8 w-64 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
      <div className="h-16 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
      <div className="h-64 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
    </div>
  );
}

async function RepoReviewsContent({
  params,
}: {
  params: Promise<{ repoId: string }>;
}) {
  await connection();
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  const { repoId } = await params;

  const repo = await prisma.repository.findFirst({
    where: {
      id: repoId,
      userId: session.user.id,
    },
  });

  if (!repo) {
    notFound();
  }

  const reviews = await prisma.prReview.findMany({
    where: { repoId: repo.id },
    orderBy: { createdAt: "desc" },
    include: {
      issues: {
        select: { severity: true },
      },
    },
  });

  const slashIndex = repo.fullName.indexOf("/");
  const owner = slashIndex > 0 ? repo.fullName.slice(0, slashIndex) : "";
  const repoName =
    slashIndex > 0 ? repo.fullName.slice(slashIndex + 1) : repo.fullName;

  const totalReviews = reviews.length;
  let criticalAndHighCount = 0;
  let totalTokens = 0;
  let latencySum = 0;
  let latencyCount = 0;

  for (const review of reviews) {
    totalTokens += (review.tokensIn ?? 0) + (review.tokensOut ?? 0);
    if (review.latencyMs !== null) {
      latencySum += review.latencyMs;
      latencyCount += 1;
    }
    for (const issue of review.issues) {
      if (issue.severity === "critical" || issue.severity === "high") {
        criticalAndHighCount += 1;
      }
    }
  }

  const avgLatencyLabel =
    latencyCount > 0
      ? `${(latencySum / latencyCount / 1000).toFixed(1)}s`
      : "—";

  const isInstalled = repo.installationId !== null;
  const hasInProgressReview = reviews.some(
    (review) => review.status === "PENDING" || review.status === "PROCESSING",
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <AutoRefresh active={hasInProgressReview} />
      <div className="space-y-3">
        <Link
          href="/repos"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Repositories</span>
        </Link>

        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1
            title={repo.fullName}
            className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)] break-all"
          >
            {owner && (
              <span className="font-normal text-[var(--ink-muted)]">
                {owner}/
              </span>
            )}
            <span>{repoName}</span>
          </h1>

          <span
            style={{
              color: !isInstalled
                ? "var(--status-pending)"
                : repo.enabled
                  ? "var(--status-completed)"
                  : "var(--ink-muted)",
            }}
            className="inline-flex items-center gap-1.5 self-start font-mono text-xs font-medium sm:self-auto"
          >
            <span
              aria-hidden="true"
              style={{
                backgroundColor: !isInstalled
                  ? "var(--status-pending)"
                  : repo.enabled
                    ? "var(--status-completed)"
                    : "var(--ink-muted)",
              }}
              className="h-2 w-2 rounded-full"
            />
            <span>
              {!isInstalled
                ? "App not installed"
                : repo.enabled
                  ? "Auto-review enabled"
                  : "Auto-review disabled"}
            </span>
          </span>
        </header>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:grid-cols-4 sm:divide-x divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Pull Requests</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {totalReviews}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Critical &amp; High</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {criticalAndHighCount}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Total Tokens</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {totalTokens.toLocaleString("en-US")}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Avg Latency</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {avgLatencyLabel}
          </p>
        </div>
      </div>

      {/* Git-Log Style Review Ledger */}
      {reviews.length === 0 ? (
        <section
          aria-label="No pull request reviews"
          className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center"
        >
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)]">
            <GitPullRequest aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            No pull request reviews yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
            Open a pull request on{" "}
            <span className="font-mono text-[var(--ink-primary)]">
              {repo.fullName}
            </span>{" "}
            to record your first automated review in this ledger.
          </p>
        </section>
      ) : (
        <section
          aria-label="Pull request review log"
          className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] ledger-stagger"
        >
          {reviews.map((review) => {
            const counts: Record<SeverityKey, number> = {
              critical: 0,
              high: 0,
              medium: 0,
              low: 0,
            };
            for (const issue of review.issues) {
              counts[issue.severity] += 1;
            }

            const gutterColor = getReviewGutterColor(review.status, counts);
            const reviewTokens =
              (review.tokensIn ?? 0) + (review.tokensOut ?? 0);
            const hasTokens =
              review.tokensIn !== null || review.tokensOut !== null;
            const totalIssues = review.issues.length;

            return (
              <Link
                key={review.id}
                href={`/repos/${repo.id}/reviews/${review.id}`}
                style={{ borderLeftColor: gutterColor }}
                className="group flex flex-col gap-3 border-l-[3px] px-4 py-3.5 transition-colors duration-150 hover:bg-[var(--bg-surface-hover)] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--accent-text)]">
                      #{review.prNumber}
                    </span>
                    <span
                      title={review.prTitle}
                      className="truncate text-sm font-medium text-[var(--ink-primary)]"
                    >
                      {review.prTitle}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                    <span className="text-[var(--ink-secondary)]">
                      {formatRelativeDate(review.createdAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <GitCommit aria-hidden="true" className="h-3 w-3" />
                      {review.headSha.slice(0, 7)}
                    </span>
                    {hasTokens && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{reviewTokens.toLocaleString("en-US")} tok</span>
                      </>
                    )}
                    {review.latencyMs !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{(review.latencyMs / 1000).toFixed(1)}s</span>
                      </>
                    )}
                  </div>

                  {(review.status === "FAILED" || review.status === "SKIPPED") &&
                    review.errorMessage && (
                      <p
                        title={review.errorMessage}
                        style={{
                          color:
                            review.status === "FAILED"
                              ? "var(--status-failed)"
                              : "var(--ink-muted)",
                        }}
                        className="truncate font-mono text-xs"
                      >
                        {review.errorMessage}
                      </p>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                    {counts.critical > 0 && (
                      <span style={{ color: "var(--severity-critical)" }}>
                        {counts.critical} critical
                      </span>
                    )}
                    {counts.high > 0 && (
                      <span style={{ color: "var(--severity-high)" }}>
                        {counts.high} high
                      </span>
                    )}
                    {counts.medium > 0 && (
                      <span style={{ color: "var(--severity-medium)" }}>
                        {counts.medium} medium
                      </span>
                    )}
                    {counts.low > 0 && (
                      <span style={{ color: "var(--severity-low)" }}>
                        {counts.low} low
                      </span>
                    )}
                    {totalIssues === 0 && review.status === "COMPLETED" && (
                      <span style={{ color: "var(--status-completed)" }}>
                        0 issues
                      </span>
                    )}
                  </div>

                  <StatusBadge status={review.status} />

                  <ChevronRight
                    aria-hidden="true"
                    className="h-4 w-4 text-[var(--ink-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--ink-primary)]"
                  />
                </div>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default function RepoDetailPage({
  params,
}: {
  params: Promise<{ repoId: string }>;
}) {
  return (
    <Suspense fallback={<RepoDetailSkeleton />}>
      <RepoReviewsContent params={params} />
    </Suspense>
  );
}
