"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  StatusBadge,
  type ReviewStatusType,
} from "@/components/ui/StatusBadge";

export interface RepoListItem {
  id: string;
  fullName: string;
  enabled: boolean;
  installed: boolean;
  reviewCount: number;
  latestReview: {
    id: string;
    prNumber: number;
    prTitle: string;
    headSha: string;
    status: ReviewStatusType;
    issueCount: number;
    createdAt: string;
  } | null;
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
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
  });
}

interface RepoListProps {
  repositories: RepoListItem[];
  toggleRepo: (formData: FormData) => Promise<void>;
  installUrl: string | null;
}

type StatusFilter = "all" | "active" | "paused" | "uninstalled";

export function RepoList({
  repositories,
  toggleRepo,
  installUrl,
}: RepoListProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [optimisticRepos, setOptimisticRepo] = useOptimistic(
    repositories,
    (state, update: { id: string; enabled: boolean }) =>
      state.map((repo) =>
        repo.id === update.id ? { ...repo, enabled: update.enabled } : repo,
      ),
  );

  const counts = useMemo(() => {
    const active = optimisticRepos.filter(
      (r) => r.enabled && r.installed,
    ).length;
    const paused = optimisticRepos.filter(
      (r) => !r.enabled && r.installed,
    ).length;
    const uninstalled = optimisticRepos.filter((r) => !r.installed).length;
    return {
      all: optimisticRepos.length,
      active,
      paused,
      uninstalled,
    };
  }, [optimisticRepos]);

  const filteredRepos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return optimisticRepos.filter((repo) => {
      if (filter === "active" && !(repo.enabled && repo.installed))
        return false;
      if (filter === "paused" && !(!repo.enabled && repo.installed))
        return false;
      if (filter === "uninstalled" && repo.installed) return false;
      if (q && !repo.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [optimisticRepos, filter, query]);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3200);
  };

  const handleToggle = (repo: RepoListItem) => {
    if (!repo.installed) return;
    const nextEnabled = !repo.enabled;
    const formData = new FormData();
    formData.set("repoId", repo.id);
    formData.set("enabled", String(nextEnabled));

    startTransition(async () => {
      setOptimisticRepo({ id: repo.id, enabled: nextEnabled });
      try {
        await toggleRepo(formData);
        showToast(
          "success",
          `Auto-review ${nextEnabled ? "enabled" : "paused"} for ${repo.fullName}`,
        );
      } catch (err) {
        showToast(
          "error",
          err instanceof Error
            ? err.message
            : "Could not update repository status.",
        );
      }
    });
  };

  if (repositories.length === 0) {
    return (
      <section
        aria-label="No repositories connected"
        className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center"
      >
        <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)]">
          <FolderGit2 aria-hidden="true" className="h-5 w-5" />
        </div>
        <h2 className="text-base font-semibold text-[var(--ink-primary)]">
          No repositories connected
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
          Install the RepoMind GitHub App on your account or organization to
          automatically review incoming pull requests.
        </p>
        <div className="mt-6">
          <a
            href={installUrl ?? undefined}
            aria-disabled={!installUrl}
            title={installUrl ? undefined : "GitHub App URL is not configured"}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)]"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            <span>Connect GitHub App</span>
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>
    );
  }

  const tabs = [
    { id: "all", label: "All", count: counts.all },
    { id: "active", label: "Active", count: counts.active },
    { id: "paused", label: "Paused", count: counts.paused },
    ...(counts.uninstalled > 0
      ? [
          {
            id: "uninstalled" as const,
            label: "Not installed",
            count: counts.uninstalled,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter repositories..."
            aria-label="Filter repositories"
            className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-8 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors duration-150 focus:border-[var(--border-strong)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear repository filter"
              className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded-[var(--radius-sm)] p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Repository status filter"
          className="inline-flex w-full sm:w-auto items-center overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
        >
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id as StatusFilter)}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? "bg-[var(--bg-recessed)] text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Repository Ledger */}
      <section
        aria-label="Connected repositories"
        className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div className="hidden md:grid md:grid-cols-12 md:gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
          <div className="col-span-5">Repository</div>
          <div className="col-span-3">Last Review</div>
          <div className="col-span-2">Auto-Review</div>
          <div className="col-span-2 text-right">History</div>
        </div>

        {filteredRepos.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm text-[var(--ink-secondary)]">
              No repositories match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
              className="cursor-pointer mt-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] ledger-stagger">
            {filteredRepos.map((repo) => {
              const slashIndex = repo.fullName.indexOf("/");
              const owner =
                slashIndex > 0 ? repo.fullName.slice(0, slashIndex) : "";
              const repoName =
                slashIndex > 0
                  ? repo.fullName.slice(slashIndex + 1)
                  : repo.fullName;

              const gutterColor = !repo.installed
                ? "var(--severity-medium)"
                : repo.enabled
                  ? "var(--accent)"
                  : "var(--border-strong)";

              return (
                <div
                  key={repo.id}
                  style={{ borderLeftColor: gutterColor }}
                  className="grid grid-cols-1 gap-3 border-l-[3px] px-4 py-3.5 transition-colors duration-150 hover:bg-[var(--bg-surface-hover)] md:grid-cols-12 md:items-center md:gap-4"
                >
                  {/* Repository + Connection State */}
                  <div className="flex min-w-0 items-start gap-2.5 md:items-center md:gap-3 md:col-span-5">
                    <GitBranch
                      aria-hidden="true"
                      className="mt-0.5 md:mt-0 h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/repos/${repo.id}`}
                        title={repo.fullName}
                        className="block truncate font-mono text-sm font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:text-[var(--accent-text)]"
                      >
                        {owner ? (
                          <>
                            <span className="font-normal text-[var(--ink-muted)]">
                              {owner}/
                            </span>
                            <span>{repoName}</span>
                          </>
                        ) : (
                          repo.fullName
                        )}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                        <span>
                          {repo.reviewCount}{" "}
                          {repo.reviewCount === 1 ? "review" : "reviews"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          style={{
                            color: repo.installed
                              ? "var(--status-completed)"
                              : "var(--status-pending)",
                          }}
                        >
                          {repo.installed ? "App installed" : "Not installed"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Last Review + Issue Count + Relative Time */}
                  <div className="min-w-0 md:col-span-3">
                    {repo.latestReview ? (
                      <Link
                        href={`/repos/${repo.id}/reviews/${repo.latestReview.id}`}
                        className="block space-y-1 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)]/60 px-3 py-2 md:bg-transparent md:p-0 group"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-medium tabular-nums text-[var(--ink-primary)] group-hover:text-[var(--accent-text)]">
                            #{repo.latestReview.prNumber}
                          </span>
                          <StatusBadge status={repo.latestReview.status} />
                          <span
                            suppressHydrationWarning
                            className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]"
                          >
                            {formatRelativeTime(repo.latestReview.createdAt)}
                          </span>
                        </div>
                        <p
                          title={repo.latestReview.prTitle}
                          className="truncate text-xs text-[var(--ink-secondary)]"
                        >
                          {repo.latestReview.prTitle}
                          {(repo.latestReview.status === "COMPLETED" ||
                            repo.latestReview.issueCount > 0) && (
                            <>
                              {" "}
                              ·{" "}
                              <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                                {repo.latestReview.issueCount}{" "}
                                {repo.latestReview.issueCount === 1
                                  ? "issue"
                                  : "issues"}
                              </span>
                            </>
                          )}
                        </p>
                      </Link>
                    ) : (
                      <span className="block rounded-[var(--radius-sm)] bg-[var(--bg-recessed)]/40 px-3 py-2 font-mono text-xs text-[var(--ink-muted)] md:bg-transparent md:p-0">
                        No reviews yet
                      </span>
                    )}
                  </div>

                  {/* Mobile Action Footer (Toggle + Reviews on one row); Grid columns on desktop */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 md:border-t-0 md:pt-0 md:contents">
                    {/* Toggle (Disabled + Install GitHub App when installationId is null) */}
                    <div className="flex items-center md:col-span-2 md:justify-start">
                      {repo.installed ? (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={repo.enabled}
                          disabled={isPending}
                          onClick={() => handleToggle(repo)}
                          aria-label={`${
                            repo.enabled ? "Disable" : "Enable"
                          } auto-reviews for ${repo.fullName}`}
                          className="cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
                        >
                          <span
                            style={{
                              backgroundColor: repo.enabled
                                ? "var(--accent)"
                                : "var(--border-strong)",
                            }}
                            className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150"
                          >
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: "var(--accent-ink)" }}
                              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-150 ${
                                repo.enabled
                                  ? "translate-x-4.5"
                                  : "translate-x-0.5"
                              }`}
                            />
                          </span>
                          <span className="font-mono text-xs text-[var(--ink-secondary)]">
                            {repo.enabled ? "Enabled" : "Disabled"}
                          </span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={false}
                            disabled
                            aria-label={`Auto-review unavailable until GitHub App is installed on ${repo.fullName}`}
                            className="inline-flex items-center opacity-45 cursor-not-allowed"
                          >
                            <span
                              style={{ backgroundColor: "var(--border-strong)" }}
                              className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full"
                            >
                              <span
                                aria-hidden="true"
                                style={{ backgroundColor: "var(--accent-ink)" }}
                                className="inline-block h-3.5 w-3.5 translate-x-0.5 rounded-full"
                              />
                            </span>
                          </button>
                          <a
                            href={installUrl ?? undefined}
                            aria-disabled={!installUrl}
                            title={
                              installUrl
                                ? undefined
                                : "GitHub App URL is not configured"
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-2 py-1 text-xs font-medium text-[var(--accent-text)] transition-colors duration-150 hover:border-[var(--border-strong)] ${
                              !installUrl ? "opacity-50 pointer-events-none" : ""
                            }`}
                          >
                            <span>Install App</span>
                            <ExternalLink
                              aria-hidden="true"
                              className="h-3 w-3 shrink-0"
                            />
                          </a>
                        </div>
                      )}
                    </div>

                    {/* History Link */}
                    <div className="flex items-center justify-end md:col-span-2">
                      <Link
                        href={`/repos/${repo.id}`}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                      >
                        <span>Reviews</span>
                        <ChevronRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-[var(--ink-muted)]"
                        />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Action Feedback Toast */}
      {toast && (
        <div
          role="status"
          style={{
            borderColor:
              toast.type === "success"
                ? "var(--border-strong)"
                : "var(--severity-critical-border)",
            backgroundColor:
              toast.type === "success"
                ? "var(--bg-surface)"
                : "var(--severity-critical-bg)",
          }}
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 z-50 flex items-center gap-2 rounded-[var(--radius-md)] border px-4 py-2.5 text-xs font-medium text-[var(--ink-primary)]"
        >
          {toast.type === "success" ? (
            <CheckCircle2
              aria-hidden="true"
              style={{ color: "var(--status-completed)" }}
              className="h-4 w-4 shrink-0"
            />
          ) : (
            <AlertCircle
              aria-hidden="true"
              style={{ color: "var(--severity-critical)" }}
              className="h-4 w-4 shrink-0"
            />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
