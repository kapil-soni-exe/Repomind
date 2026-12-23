import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BarChart3 } from "lucide-react";
import { prisma } from "@repomind/db";
import { auth } from "@/lib/auth";
import { StatusBadge } from "@/components/ui/StatusBadge";

const INPUT_COST_PER_MILLION_USD = 0.3;
const OUTPUT_COST_PER_MILLION_USD = 2.5;
const USD_TO_INR = 85;

function estimateCostUsd(tokensIn: number, tokensOut: number): number {
  return (
    (tokensIn / 1_000_000) * INPUT_COST_PER_MILLION_USD +
    (tokensOut / 1_000_000) * OUTPUT_COST_PER_MILLION_USD
  );
}

// Saved cost for new reviews, estimate for older ones without a saved cost.
function reviewCostUsd(r: {
  costUsd: unknown;
  tokensIn: number | null;
  tokensOut: number | null;
}): number {
  if (r.costUsd !== null && r.costUsd !== undefined) return Number(r.costUsd);
  return estimateCostUsd(r.tokensIn ?? 0, r.tokensOut ?? 0);
}

function formatInr(amount: number): string {
  return `₹${amount.toFixed(4)}`;
}

function UsageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
      </div>
      <div className="h-16 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
      <div className="h-44 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
      <div className="h-64 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
    </div>
  );
}

async function UsageContent() {
  await connection();
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  const reviews = await prisma.prReview.findMany({
    where: {
      repo: {
        userId: session.user.id,
      },
    },
    orderBy: { createdAt: "desc" },
    include: {
      repo: {
        select: {
          id: true,
          fullName: true,
        },
      },
      issues: {
        select: {
          severity: true,
          status: true,
          snippet: true,
        },
      },
    },
  });

  let completedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let totalTokensIn = 0;
  let totalTokensOut = 0;
  let completedLatencySum = 0;
  let completedLatencyCount = 0;
  let totalCostInr = 0;

  const severityCounts = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  let trackedOpenCount = 0;
  let trackedResolvedCount = 0;

  const repoMap = new Map<
    string,
    {
      repoId: string;
      fullName: string;
      reviewCount: number;
      totalTokens: number;
      costInr: number;
    }
  >();

  const dailyMap = new Map<
    string,
    {
      dateKey: string;
      label: string;
      reviewCount: number;
      totalTokens: number;
      costInr: number;
    }
  >();

  for (const review of reviews) {
    const tIn = review.tokensIn ?? 0;
    const tOut = review.tokensOut ?? 0;
    const costInr = reviewCostUsd(review) * USD_TO_INR;
    totalCostInr += costInr;
    const total = tIn + tOut;

    totalTokensIn += tIn;
    totalTokensOut += tOut;

    if (review.status === "COMPLETED") {
      completedCount += 1;
      if (review.latencyMs !== null) {
        completedLatencySum += review.latencyMs;
        completedLatencyCount += 1;
      }
    } else if (review.status === "FAILED") {
      failedCount += 1;
    } else if (review.status === "SKIPPED") {
      skippedCount += 1;
    }

    for (const issue of review.issues) {
      severityCounts[issue.severity] += 1;
      const isTracked = Boolean(issue.snippet && issue.snippet.trim().length > 0);
      if (isTracked) {
        if (issue.status === "RESOLVED") {
          trackedResolvedCount += 1;
        } else {
          trackedOpenCount += 1;
        }
      }
    }

    const existingRepo = repoMap.get(review.repo.fullName);
    if (existingRepo) {
      existingRepo.reviewCount += 1;
      existingRepo.totalTokens += total;
      existingRepo.costInr += costInr;
    } else {
      repoMap.set(review.repo.fullName, {
        repoId: review.repo.id,
        fullName: review.repo.fullName,
        reviewCount: 1,
        totalTokens: total,
        costInr,
      });
    }

    const dateKey = review.createdAt.toISOString().slice(0, 10);
    const existingDay = dailyMap.get(dateKey);
    if (existingDay) {
      existingDay.reviewCount += 1;
      existingDay.totalTokens += total;
      existingDay.costInr += costInr;
    } else {
      dailyMap.set(dateKey, {
        dateKey,
        label: review.createdAt.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        reviewCount: 1,
        totalTokens: total,
        costInr,
      });
    }
  }

  const totalTokens = totalTokensIn + totalTokensOut;
  const avgLatencyLabel =
    completedLatencyCount > 0
      ? `${(completedLatencySum / completedLatencyCount / 1000).toFixed(1)}s`
      : "—";

  const repoBreakdown = Array.from(repoMap.values()).sort(
    (a, b) => b.totalTokens - a.totalTokens || b.reviewCount - a.reviewCount,
  );
  const dailyBreakdown = Array.from(dailyMap.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-14);
  const maxDailyTokens = Math.max(
    1,
    ...dailyBreakdown.map((d) => d.totalTokens),
  );
  const totalIssuesCount =
    severityCounts.critical +
    severityCounts.high +
    severityCounts.medium +
    severityCounts.low;
  const totalTrackedCount = trackedOpenCount + trackedResolvedCount;
  const resolvedPct =
    totalTrackedCount > 0
      ? Math.round((trackedResolvedCount / totalTrackedCount) * 100)
      : 0;
  const recentReviews = reviews.slice(0, 15);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-[var(--ink-primary)]">
          Token Usage &amp; Cost
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          LLM consumption, latency, and estimated spend across your repositories
          (Flash-Lite · 1 USD = ₹{USD_TO_INR}).
        </p>
      </header>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:grid-cols-4 sm:divide-x divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Reviews Run</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {reviews.length.toLocaleString("en-US")}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
            {completedCount.toLocaleString("en-US")} completed ·{" "}
            {failedCount.toLocaleString("en-US")} failed ·{" "}
            {skippedCount.toLocaleString("en-US")} skipped
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Total Tokens</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {totalTokens.toLocaleString("en-US")}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
            {totalTokensIn.toLocaleString("en-US")} in /{" "}
            {totalTokensOut.toLocaleString("en-US")} out
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Estimated Spend</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {formatInr(totalCostInr)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
            INR estimate
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Avg Latency</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {avgLatencyLabel}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
            Completed runs
          </p>
        </div>
      </div>

      {reviews.length === 0 ? (
        <section
          aria-label="No usage data"
          className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center"
        >
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)]">
            <BarChart3 aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            No consumption recorded yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
            Token usage, latency, and estimated cost appear here once RepoMind
            completes a pull request review.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Usage Over Time + By Repository */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Daily Ledger */}
            <section
              aria-label="Token usage over time"
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Usage Over Time
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  Last {dailyBreakdown.length}{" "}
                  {dailyBreakdown.length === 1 ? "day" : "days"}
                </span>
              </div>

              <div className="space-y-3">
                {dailyBreakdown.map((day) => {
                  const pct = Math.max(
                    day.totalTokens > 0 ? 3 : 0,
                    Math.round((day.totalTokens / maxDailyTokens) * 100),
                  );
                  return (
                    <div
                      key={day.dateKey}
                      className="flex items-center gap-3 text-xs"
                    >
                      <span className="w-14 shrink-0 font-mono whitespace-nowrap text-[var(--ink-secondary)]">
                        {day.label}
                      </span>
                      <div className="h-1.5 flex-1 min-w-[40px] overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-recessed)]">
                        <div
                          style={{
                            width: `${pct}%`,
                            backgroundColor: "var(--accent)",
                          }}
                          className="h-full rounded-[var(--radius-sm)]"
                        />
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                        {day.reviewCount}{" "}
                        {day.reviewCount === 1 ? "rev" : "revs"} ·{" "}
                        {day.totalTokens.toLocaleString("en-US")} tok ·{" "}
                        {formatInr(day.costInr)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Per-Repository Breakdown */}
            <section
              aria-label="Usage by repository"
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  By Repository
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {repoBreakdown.length}{" "}
                  {repoBreakdown.length === 1 ? "repo" : "repos"}
                </span>
              </div>

              <div className="space-y-3.5">
                {repoBreakdown.map((entry) => {
                  const sharePct =
                    totalTokens > 0
                      ? Math.round((entry.totalTokens / totalTokens) * 100)
                      : 0;
                  const barWidth =
                    totalTokens > 0
                      ? Math.max(
                          entry.totalTokens > 0 ? 3 : 0,
                          (entry.totalTokens / totalTokens) * 100,
                        )
                      : 0;

                  return (
                    <div key={entry.repoId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <Link
                          href={`/repos/${entry.repoId}`}
                          title={entry.fullName}
                          className="truncate font-mono font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:text-[var(--accent-text)]"
                        >
                          {entry.fullName}
                        </Link>
                        <span className="shrink-0 font-mono tabular-nums text-[var(--ink-secondary)]">
                          {entry.totalTokens.toLocaleString("en-US")} tok (
                          {sharePct}%) · {formatInr(entry.costInr)}
                        </span>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-recessed)]">
                        <div
                          style={{
                            width: `${barWidth}%`,
                            backgroundColor: "var(--accent)",
                          }}
                          className="h-full rounded-[var(--radius-sm)]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Issues by Severity + Open vs Resolved */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Issues by Severity */}
            <section
              aria-label="Issues by severity"
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Issues by Severity
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {totalIssuesCount.toLocaleString("en-US")} total
                </span>
              </div>

              <div className="space-y-3">
                {(
                  [
                    {
                      key: "critical",
                      label: "Critical",
                      count: severityCounts.critical,
                      color: "var(--severity-critical)",
                    },
                    {
                      key: "high",
                      label: "High",
                      count: severityCounts.high,
                      color: "var(--severity-high)",
                    },
                    {
                      key: "medium",
                      label: "Medium",
                      count: severityCounts.medium,
                      color: "var(--severity-medium)",
                    },
                    {
                      key: "low",
                      label: "Low",
                      count: severityCounts.low,
                      color: "var(--severity-low)",
                    },
                  ] as const
                ).map((item) => {
                  const pct =
                    totalIssuesCount > 0
                      ? Math.max(
                          item.count > 0 ? 3 : 0,
                          Math.round((item.count / totalIssuesCount) * 100),
                        )
                      : 0;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center gap-3 text-xs"
                    >
                      <span
                        style={{ color: item.color }}
                        className="w-16 shrink-0 font-mono font-medium"
                      >
                        {item.label}
                      </span>
                      <div className="h-1.5 flex-1 min-w-[40px] overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-recessed)]">
                        <div
                          style={{
                            width: `${pct}%`,
                            backgroundColor: item.color,
                          }}
                          className="h-full rounded-[var(--radius-sm)]"
                        />
                      </div>
                      <span className="w-12 shrink-0 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                        {item.count.toLocaleString("en-US")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Tracked Issues: Open vs Resolved */}
            <section
              aria-label="Open versus resolved tracked issues"
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Open vs Resolved
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {totalTrackedCount.toLocaleString("en-US")} tracked
                </span>
              </div>

              {totalTrackedCount === 0 ? (
                <p className="py-6 text-xs text-[var(--ink-muted)]">
                  No tracked issues recorded yet.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="h-2.5 w-full overflow-hidden rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] flex">
                    {trackedResolvedCount > 0 && (
                      <div
                        style={{
                          width: `${resolvedPct}%`,
                          backgroundColor: "var(--status-completed)",
                        }}
                        className="h-full"
                      />
                    )}
                    {trackedOpenCount > 0 && (
                      <div
                        style={{
                          width: `${100 - resolvedPct}%`,
                          backgroundColor: "var(--status-pending)",
                        }}
                        className="h-full"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5">
                      <p className="text-xs text-[var(--ink-muted)]">Open</p>
                      <p
                        style={{ color: "var(--status-pending)" }}
                        className="mt-1 font-mono text-lg font-semibold tabular-nums"
                      >
                        {trackedOpenCount.toLocaleString("en-US")}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5">
                      <p className="text-xs text-[var(--ink-muted)]">
                        Resolved
                      </p>
                      <p
                        style={{ color: "var(--status-completed)" }}
                        className="mt-1 font-mono text-lg font-semibold tabular-nums"
                      >
                        {trackedResolvedCount.toLocaleString("en-US")}{" "}
                        <span className="text-xs font-normal text-[var(--ink-muted)]">
                          ({resolvedPct}%)
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Per-Review Consumption Ledger (Responsive Stacked on Mobile) */}
          <section
            aria-label="Recent review consumption ledger"
            className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-4 py-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Recent Review Consumption
              </h2>
              <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                Latest {recentReviews.length}
              </span>
            </div>

            <div className="hidden md:grid md:grid-cols-12 md:gap-4 border-b border-[var(--border-subtle)] px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              <div className="col-span-5">Pull Request</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-2 text-right">Tokens (In / Out)</div>
              <div className="col-span-1 text-right">Time</div>
              <div className="col-span-2 text-right">Cost</div>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] ledger-stagger">
              {recentReviews.map((review) => {
                const tIn = review.tokensIn ?? 0;
                const tOut = review.tokensOut ?? 0;
                const costInr = reviewCostUsd(review) * USD_TO_INR;

                return (
                  <Link
                    key={review.id}
                    href={`/repos/${review.repoId}/reviews/${review.id}`}
                    className="grid grid-cols-1 gap-2 px-4 py-3 transition-colors duration-150 hover:bg-[var(--bg-surface-hover)] md:grid-cols-12 md:items-center md:gap-4"
                  >
                    <div className="min-w-0 md:col-span-5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-[var(--accent-text)]">
                          #{review.prNumber}
                        </span>
                        <span
                          title={review.prTitle}
                          className="truncate text-sm font-medium text-[var(--ink-primary)]"
                        >
                          {review.prTitle}
                        </span>
                      </div>
                      <p
                        title={review.repo.fullName}
                        className="truncate font-mono text-[11px] text-[var(--ink-muted)]"
                      >
                        {review.repo.fullName} · {review.model ?? "—"}
                      </p>
                    </div>

                    <div className="md:col-span-2">
                      <StatusBadge status={review.status} />
                    </div>

                    <div className="font-mono text-xs tabular-nums text-[var(--ink-secondary)] md:col-span-2 md:text-right">
                      <span className="md:hidden text-[var(--ink-muted)]">
                        Tokens:{" "}
                      </span>
                      {tIn.toLocaleString("en-US")} /{" "}
                      {tOut.toLocaleString("en-US")}
                    </div>

                    <div className="font-mono text-xs tabular-nums text-[var(--ink-muted)] md:col-span-1 md:text-right">
                      {review.latencyMs !== null
                        ? `${(review.latencyMs / 1000).toFixed(1)}s`
                        : "—"}
                    </div>

                    <div className="font-mono text-xs font-medium tabular-nums text-[var(--ink-primary)] md:col-span-2 md:text-right">
                      <span className="md:hidden text-[var(--ink-muted)]">
                        Cost:{" "}
                      </span>
                      {formatInr(costInr)}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default function UsagePage() {
  return (
    <Suspense fallback={<UsageSkeleton />}>
      <UsageContent />
    </Suspense>
  );
}
