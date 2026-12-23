"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  Copy,
  FileCode2,
  MinusCircle,
  SkipForward,
  Wrench,
} from "lucide-react";
import type { ReviewStatusType } from "@/components/ui/StatusBadge";
import {
  SeverityBadge,
  type IssueSeverityType,
} from "@/components/review/SeverityBadge";
import { ApplyFixButton } from "@/components/review/ApplyFixButton";
import { UnifiedDiffBlock } from "@/components/review/UnifiedDiffBlock";

export interface IssueFixData {
  startLine: number;
  endLine: number;
  replacement: string;
}

export interface ReviewIssueItem {
  id: string;
  file: string;
  line: number;
  severity: IssueSeverityType;
  category: "security" | "bug" | "performance" | "style";
  title: string;
  explanation: string;
  suggestedFix: string | null;
  fix: IssueFixData | null;
  originalCode: string | null;
  snippet: string | null;
  status: string;
  resolvedSha: string | null;
  fixCommitSha: string | null;
}

interface ReviewFindingsProps {
  repoId: string;
  reviewId: string;
  issues: ReviewIssueItem[];
  reviewStatus: ReviewStatusType;
  errorMessage?: string | null;
}

function NumberedCodeBlock({
  code,
  startLine,
  variant,
}: {
  code: string;
  startLine: number;
  variant: "removed" | "added";
}) {
  const lines = code === "" ? [""] : code.replace(/\r\n/g, "\n").split("\n");
  const isRemoved = variant === "removed";
  const marker = isRemoved ? "-" : "+";
  const srLabel = isRemoved ? "removed" : "added";

  return (
    <div className="overflow-x-auto">
      <table className="w-max min-w-full border-collapse font-mono text-xs leading-5">
        <tbody>
          {lines.map((line, index) => {
            const lineNumber = startLine + index;
            return (
              <tr
                key={`${variant}-${lineNumber}-${index}`}
                className={
                  isRemoved
                    ? "text-[var(--diff-del-ink)]"
                    : "text-[var(--diff-add-ink)]"
                }
              >
                <td className="w-10 select-none border-r border-[var(--border-subtle)] px-2 py-0.5 text-right tabular-nums text-[var(--ink-muted)] opacity-80">
                  {lineNumber}
                </td>
                <td
                  className={`w-5 select-none px-1.5 py-0.5 text-center font-semibold ${
                    isRemoved
                      ? "text-[var(--diff-del-marker)]"
                      : "text-[var(--diff-add-marker)]"
                  }`}
                >
                  <span aria-hidden="true">{marker}</span>
                  <span className="sr-only">{srLabel}</span>
                </td>
                <td className="whitespace-pre pr-3 py-0.5">
                  {line.length > 0 ? line : " "}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type IssueTrackingFilter = "all" | "open" | "resolved" | "untracked";
type DisplayIssueStatus = "open" | "resolved" | "untracked";

const SEVERITY_ORDER: Array<{
  key: IssueSeverityType;
  label: string;
  priority: number;
  gutterVar: string;
}> = [
  {
    key: "critical",
    label: "Critical",
    priority: 0,
    gutterVar: "var(--severity-critical)",
  },
  {
    key: "high",
    label: "High",
    priority: 1,
    gutterVar: "var(--severity-high)",
  },
  {
    key: "medium",
    label: "Medium",
    priority: 2,
    gutterVar: "var(--severity-medium)",
  },
  {
    key: "low",
    label: "Low",
    priority: 3,
    gutterVar: "var(--severity-low)",
  },
];

const SEVERITY_PRIORITY_MAP: Record<IssueSeverityType, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const SEVERITY_GUTTER_MAP: Record<IssueSeverityType, string> = {
  critical: "var(--severity-critical)",
  high: "var(--severity-high)",
  medium: "var(--severity-medium)",
  low: "var(--severity-low)",
};

function getDisplayStatus(issue: ReviewIssueItem): DisplayIssueStatus {
  const hasSnippet = Boolean(issue.snippet && issue.snippet.trim().length > 0);
  if (!hasSnippet) return "untracked";
  if (issue.status === "RESOLVED") return "resolved";
  return "open";
}

function IssueTrackingBadge({
  displayStatus,
  resolvedSha,
}: {
  displayStatus: DisplayIssueStatus;
  resolvedSha: string | null;
}) {
  if (displayStatus === "untracked") {
    return (
      <span
        style={{
          color: "var(--ink-muted)",
          backgroundColor: "var(--bg-recessed)",
          borderColor: "var(--border-subtle)",
        }}
        className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap"
      >
        <MinusCircle aria-hidden="true" className="h-3 w-3 shrink-0" />
        <span>Not tracked</span>
      </span>
    );
  }

  if (displayStatus === "resolved") {
    return (
      <span
        style={{
          color: "var(--status-completed)",
          backgroundColor: "var(--status-completed-bg)",
          borderColor: "var(--border-subtle)",
        }}
        className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap"
      >
        <CheckCircle2 aria-hidden="true" className="h-3 w-3 shrink-0" />
        <span>
          Resolved
          {resolvedSha ? ` · ${resolvedSha.slice(0, 7)}` : ""}
        </span>
      </span>
    );
  }

  return (
    <span
      style={{
        color: "var(--status-pending)",
        backgroundColor: "var(--status-pending-bg)",
        borderColor: "var(--border-subtle)",
      }}
      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap"
    >
      <CircleDot aria-hidden="true" className="h-3 w-3 shrink-0" />
      <span>Open</span>
    </span>
  );
}

function renderEmptyFindingsState(
  reviewStatus: ReviewStatusType,
  errorMessage?: string | null,
) {
  const details = errorMessage?.trim() || null;

  switch (reviewStatus) {
    case "COMPLETED":
      return (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <CheckCircle2
            aria-hidden="true"
            style={{ color: "var(--status-completed)" }}
            className="mx-auto mb-2.5 h-5 w-5"
          />
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            No issues found
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            This pull request passed automated review without flagged defects.
          </p>
        </div>
      );
    case "FAILED":
      return (
        <div
          role="status"
          style={{
            borderColor: "var(--severity-critical-border)",
            backgroundColor: "var(--bg-surface)",
          }}
          className="rounded-[var(--radius-md)] border px-6 py-12 text-center"
        >
          <AlertCircle
            aria-hidden="true"
            style={{ color: "var(--status-failed)" }}
            className="mx-auto mb-2.5 h-5 w-5"
          />
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            Review failed
          </p>
          <p className="mx-auto mt-1 max-w-xl font-mono text-xs text-[var(--ink-secondary)] break-words">
            {details ??
              "Automated analysis failed before findings could be recorded."}
          </p>
        </div>
      );
    case "SKIPPED":
      return (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center"
        >
          <SkipForward
            aria-hidden="true"
            style={{ color: "var(--status-skipped)" }}
            className="mx-auto mb-2.5 h-5 w-5"
          />
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            Review skipped
          </p>
          <p className="mx-auto mt-1 max-w-xl font-mono text-xs text-[var(--ink-secondary)] break-words">
            {details ?? "Automated review was skipped for this pull request."}
          </p>
        </div>
      );
    case "PENDING":
      return (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <Clock
            aria-hidden="true"
            style={{ color: "var(--status-pending)" }}
            className="mx-auto mb-2.5 h-5 w-5"
          />
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            Review queued
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Waiting for a worker to analyze this pull request.
          </p>
        </div>
      );
    case "PROCESSING":
      return (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <Clock
            aria-hidden="true"
            style={{ color: "var(--status-processing)" }}
            className="mx-auto mb-2.5 h-5 w-5"
          />
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            Review in progress
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Findings will appear here as soon as analysis finishes.
          </p>
        </div>
      );
    default: {
      const exhaustiveCheck: never = reviewStatus;
      return exhaustiveCheck;
    }
  }
}

export function ReviewFindings({
  repoId,
  reviewId,
  issues,
  reviewStatus,
  errorMessage,
}: ReviewFindingsProps) {
  const [selectedSeverity, setSelectedSeverity] =
    useState<IssueSeverityType | null>(null);
  const [statusFilter, setStatusFilter] = useState<IssueTrackingFilter>("all");
  const [expandedResolvedIds, setExpandedResolvedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const severityCounts = useMemo(() => {
    const map: Record<IssueSeverityType, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    };
    for (const issue of issues) {
      map[issue.severity] += 1;
    }
    return map;
  }, [issues]);

  const statusCounts = useMemo(() => {
    const map = { all: issues.length, open: 0, resolved: 0, untracked: 0 };
    for (const issue of issues) {
      map[getDisplayStatus(issue)] += 1;
    }
    return map;
  }, [issues]);

  const fileGroups = useMemo(() => {
    const filtered = issues.filter((issue) => {
      if (selectedSeverity && issue.severity !== selectedSeverity) {
        return false;
      }
      if (statusFilter !== "all" && getDisplayStatus(issue) !== statusFilter) {
        return false;
      }
      return true;
    });

    const byFile = new Map<string, ReviewIssueItem[]>();
    for (const issue of filtered) {
      const list = byFile.get(issue.file);
      if (list) {
        list.push(issue);
      } else {
        byFile.set(issue.file, [issue]);
      }
    }

    return Array.from(byFile.entries())
      .map(([file, items]) => {
        const sortedItems = [...items].sort((a, b) => {
          const sevDiff =
            SEVERITY_PRIORITY_MAP[a.severity] -
            SEVERITY_PRIORITY_MAP[b.severity];
          if (sevDiff !== 0) return sevDiff;
          return a.line - b.line;
        });

        const highestSeverityPriority = sortedItems.reduce(
          (min, item) => Math.min(min, SEVERITY_PRIORITY_MAP[item.severity]),
          Number.POSITIVE_INFINITY,
        );

        return {
          file,
          items: sortedItems,
          highestSeverityPriority,
        };
      })
      .sort((a, b) => {
        const sevDiff = a.highestSeverityPriority - b.highestSeverityPriority;
        if (sevDiff !== 0) return sevDiff;
        return a.file.localeCompare(b.file);
      });
  }, [issues, selectedSeverity, statusFilter]);

  const toggleResolved = (id: string) => {
    setExpandedResolvedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCopyFix = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const statusTabs: Array<{
    id: IssueTrackingFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: statusCounts.all },
    { id: "open", label: "Open", count: statusCounts.open },
    { id: "resolved", label: "Resolved", count: statusCounts.resolved },
    { id: "untracked", label: "Not tracked", count: statusCounts.untracked },
  ];

  return (
    <section aria-label="Findings ledger" className="space-y-5">
      {/* Header & Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Findings{" "}
            <span className="ml-1 font-mono tabular-nums text-[var(--ink-secondary)]">
              ({issues.length})
            </span>
          </h2>

          {/* Severity Filter */}
          <div
            role="tablist"
            aria-label="Filter findings by severity"
            className="inline-flex flex-wrap items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedSeverity === null}
              onClick={() => setSelectedSeverity(null)}
              className={`cursor-pointer rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                selectedSeverity === null
                  ? "bg-[var(--bg-recessed)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              All{" "}
              <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                {issues.length}
              </span>
            </button>

            {SEVERITY_ORDER.map((sev) => {
              const count = severityCounts[sev.key];
              const isSelected = selectedSeverity === sev.key;

              return (
                <button
                  key={sev.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() =>
                    setSelectedSeverity((prev) =>
                      prev === sev.key ? null : sev.key,
                    )
                  }
                  className={`cursor-pointer rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    isSelected
                      ? "bg-[var(--bg-recessed)] text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {sev.label}{" "}
                  <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Status Filter */}
        {issues.length > 0 && (
          <div
            role="tablist"
            aria-label="Filter findings by tracking status"
            className="inline-flex flex-wrap items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
          >
            {statusTabs.map((tab) => {
              const isSelected = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`cursor-pointer rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    isSelected
                      ? "bg-[var(--bg-recessed)] text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {tab.label}{" "}
                  <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Empty / Filtered / File-Grouped Findings */}
      {issues.length === 0 ? (
        renderEmptyFindingsState(reviewStatus, errorMessage)
      ) : fileGroups.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 text-center">
          <p className="text-sm text-[var(--ink-secondary)]">
            No findings match the selected filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedSeverity(null);
              setStatusFilter("all");
            }}
            className="cursor-pointer mt-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {fileGroups.map((group) => (
            <section
              key={group.file}
              aria-label={`Findings in ${group.file}`}
              className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              {/* File Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <FileCode2
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]"
                  />
                  <h3
                    title={group.file}
                    className="truncate font-mono text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    {group.file}
                  </h3>
                </div>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {group.items.length}{" "}
                  {group.items.length === 1 ? "issue" : "issues"}
                </span>
              </div>

              {/* Issues in File */}
              <div className="divide-y divide-[var(--border-subtle)] ledger-stagger">
                {group.items.map((issue) => {
                  const displayStatus = getDisplayStatus(issue);
                  const isResolved = displayStatus === "resolved";
                  const isExpanded =
                    !isResolved || expandedResolvedIds.has(issue.id);
                  const gutterColor = isResolved
                    ? "var(--border-strong)"
                    : SEVERITY_GUTTER_MAP[issue.severity];
                  const trimmedSnippet = issue.snippet?.trim() || null;

                  return (
                    <article
                      key={issue.id}
                      style={{ borderLeftColor: gutterColor }}
                      className={`border-l-[3px] transition-colors duration-150 ${
                        isResolved ? "bg-[var(--bg-canvas)]/50" : ""
                      }`}
                    >
                      <div className="p-4 sm:p-5 space-y-3">
                        {/* Meta Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <SeverityBadge severity={issue.severity} />
                            <span
                              title={`${issue.file}:${issue.line}`}
                              className="font-mono text-xs tabular-nums text-[var(--ink-secondary)]"
                            >
                              {issue.file}:{issue.line}
                            </span>
                            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                              {issue.category}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <IssueTrackingBadge
                              displayStatus={displayStatus}
                              resolvedSha={issue.resolvedSha}
                            />
                            {isResolved && (
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => toggleResolved(issue.id)}
                                className="cursor-pointer inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                              >
                                {isExpanded ? (
                                  <>
                                    <ChevronDown
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                    <span>Hide</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronRight
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                    <span>Details</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Title */}
                        <h4
                          title={issue.title}
                          className={`text-sm sm:text-[15px] font-semibold ${
                            isResolved
                              ? "text-[var(--ink-secondary)]"
                              : "text-[var(--ink-primary)]"
                          }`}
                        >
                          {issue.title}
                        </h4>

                        {/* Collapsible Body for Resolved Issues */}
                        {isExpanded && (
                          <div className="space-y-3">
                            <p className="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
                              {issue.explanation}
                            </p>

                            {/* Flagged Code (Snippet) */}
                            {!(issue.fix && issue.originalCode !== null) &&
                              trimmedSnippet && (
                                <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--severity-critical-border)] bg-[var(--diff-del-bg)]">
                                  <div className="flex items-center justify-between border-b border-[var(--severity-critical-border)] bg-[var(--bg-recessed)]/70 px-3 py-1.5">
                                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--diff-del-marker)]">
                                      Flagged code
                                    </span>
                                    <span className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                                      L{issue.line}
                                    </span>
                                  </div>
                                  <NumberedCodeBlock
                                    code={trimmedSnippet}
                                    startLine={
                                      issue.fix?.startLine ?? issue.line
                                    }
                                    variant="removed"
                                  />
                                </div>
                              )}

                            {/* Suggested Change (Valid FixSchema) */}
                            {issue.fix && issue.originalCode !== null ? (
                              <UnifiedDiffBlock
                                repoId={repoId}
                                reviewId={reviewId}
                                issueId={issue.id}
                                issueTitle={issue.title}
                                file={issue.file}
                                originalCode={issue.originalCode}
                                fix={issue.fix}
                                snippet={issue.snippet}
                                status={issue.status}
                                fixCommitSha={issue.fixCommitSha}
                                copied={copiedId === issue.id}
                                onCopy={() =>
                                  handleCopyFix(
                                    issue.id,
                                    issue.fix!.replacement,
                                  )
                                }
                              />
                            ) : issue.fix ? (
                              <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--severity-low-border)] bg-[var(--diff-add-bg)]">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--severity-low-border)] bg-[var(--bg-recessed)]/70 px-3 py-1.5">
                                  <div className="flex items-center gap-2">
                                    <Wrench
                                      aria-hidden="true"
                                      className="h-3 w-3 text-[var(--diff-add-marker)]"
                                    />
                                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--diff-add-marker)]">
                                      Suggested change
                                    </span>
                                    <span className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                                      L{issue.fix.startLine}
                                      {issue.fix.endLine !== issue.fix.startLine
                                        ? `–L${issue.fix.endLine}`
                                        : ""}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyFix(
                                        issue.id,
                                        issue.fix!.replacement,
                                      )
                                    }
                                    aria-label={`Copy suggested change for ${issue.title}`}
                                    className="cursor-pointer inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
                                  >
                                    {copiedId === issue.id ? (
                                      <>
                                        <Check
                                          aria-hidden="true"
                                          style={{
                                            color: "var(--status-completed)",
                                          }}
                                          className="h-3 w-3"
                                        />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy
                                          aria-hidden="true"
                                          className="h-3 w-3"
                                        />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <NumberedCodeBlock
                                  code={issue.fix.replacement}
                                  startLine={issue.fix.startLine}
                                  variant="added"
                                />
                                <ApplyFixButton
                                  repoId={repoId}
                                  reviewId={reviewId}
                                  issueId={issue.id}
                                  issueTitle={issue.title}
                                  filePath={issue.file}
                                  fixCommitSha={issue.fixCommitSha}
                                  canApply={Boolean(
                                    issue.fix &&
                                    issue.snippet &&
                                    issue.snippet.trim().length > 0 &&
                                    issue.status === "OPEN" &&
                                    !issue.fixCommitSha,
                                  )}
                                />
                              </div>
                            ) : (
                              issue.suggestedFix && (
                                <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--severity-low-border)] bg-[var(--diff-add-bg)]">
                                  <div className="flex items-center gap-2 border-b border-[var(--severity-low-border)] bg-[var(--bg-recessed)]/70 px-3 py-1.5">
                                    <Wrench
                                      aria-hidden="true"
                                      className="h-3 w-3 text-[var(--diff-add-marker)]"
                                    />
                                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--diff-add-marker)]">
                                      Suggested Fix
                                    </span>
                                  </div>
                                  <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--diff-add-ink)]">
                                    <code>{issue.suggestedFix}</code>
                                  </pre>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
