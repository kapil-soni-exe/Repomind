"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCode2,
  SkipForward,
  Wrench,
} from "lucide-react";
import type { ReviewStatusType } from "@/components/ui/StatusBadge";
import {
  SeverityBadge,
  type IssueSeverityType,
} from "@/components/review/SeverityBadge";

export interface ReviewIssueItem {
  id: string;
  file: string;
  line: number;
  severity: IssueSeverityType;
  category: "security" | "bug" | "performance" | "style";
  title: string;
  explanation: string;
  suggestedFix: string | null;
}

interface ReviewFindingsProps {
  issues: ReviewIssueItem[];
  reviewStatus: ReviewStatusType;
  errorMessage?: string | null;
}

const SEVERITY_ORDER: Array<{
  key: IssueSeverityType;
  label: string;
  gutterVar: string;
}> = [
  { key: "critical", label: "Critical", gutterVar: "var(--severity-critical)" },
  { key: "high", label: "High", gutterVar: "var(--severity-high)" },
  { key: "medium", label: "Medium", gutterVar: "var(--severity-medium)" },
  { key: "low", label: "Low", gutterVar: "var(--severity-low)" },
];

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
            style={{ color: "var(--status-pending)" }}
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
  issues,
  reviewStatus,
  errorMessage,
}: ReviewFindingsProps) {
  const [selectedSeverity, setSelectedSeverity] =
    useState<IssueSeverityType | null>(null);

  const counts = useMemo(() => {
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

  const grouped = useMemo(() => {
    const activeGroups = selectedSeverity
      ? SEVERITY_ORDER.filter((g) => g.key === selectedSeverity)
      : SEVERITY_ORDER;

    return activeGroups
      .map((group) => ({
        ...group,
        items: issues.filter((i) => i.severity === group.key),
      }))
      .filter((group) => group.items.length > 0);
  }, [issues, selectedSeverity]);

  return (
    <section aria-label="Findings ledger" className="space-y-6">
      {/* Header & Severity Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Findings{" "}
          <span className="ml-1 font-mono tabular-nums text-[var(--ink-secondary)]">
            ({issues.length})
          </span>
        </h2>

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
            const count = counts[sev.key];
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

      {/* Empty / Clean / Non-Completed States */}
      {issues.length === 0 ? (
        renderEmptyFindingsState(reviewStatus, errorMessage)
      ) : grouped.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 text-center">
          <p className="text-sm text-[var(--ink-secondary)]">
            No {selectedSeverity} severity findings in this review.
          </p>
          <button
            type="button"
            onClick={() => setSelectedSeverity(null)}
            className="cursor-pointer mt-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            Show all findings
          </button>
        </div>
      ) : (
        /* Findings Grouped by Severity with Severity Gutter */
        <div className="space-y-6">
          {grouped.map((group) => (
            <div key={group.key} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: group.gutterVar }}
                    className="h-2.5 w-1 rounded-full"
                  />
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-primary)]">
                    {group.label}
                  </h3>
                </div>
                <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {group.items.length}{" "}
                  {group.items.length === 1 ? "finding" : "findings"}
                </span>
              </div>

              <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] ledger-stagger">
                {group.items.map((issue) => (
                  <article
                    key={issue.id}
                    style={{ borderLeftColor: group.gutterVar }}
                    className="border-l-[3px] p-4 sm:p-5 space-y-3"
                  >
                    {/* Location & Meta Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        title={`${issue.file}:${issue.line}`}
                        className="inline-flex min-w-0 max-w-full items-center gap-1.5 font-mono text-xs text-[var(--ink-secondary)]"
                      >
                        <FileCode2
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]"
                        />
                        <span className="truncate">
                          {issue.file}
                          <span className="text-[var(--ink-muted)]">
                            :{issue.line}
                          </span>
                        </span>
                      </span>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                          {issue.category}
                        </span>
                        <SeverityBadge severity={issue.severity} />
                      </div>
                    </div>

                    {/* Title & Explanation */}
                    <div className="space-y-1.5">
                      <h4
                        title={issue.title}
                        className="text-sm sm:text-[15px] font-semibold text-[var(--ink-primary)]"
                      >
                        {issue.title}
                      </h4>
                      <p className="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)] whitespace-pre-line">
                        {issue.explanation}
                      </p>
                    </div>

                    {/* Suggested Fix */}
                    {issue.suggestedFix && (
                      <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)]">
                        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-1.5">
                          <Wrench
                            aria-hidden="true"
                            className="h-3 w-3 text-[var(--accent-text)]"
                          />
                          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
                            Suggested Fix
                          </span>
                        </div>
                        <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--ink-primary)]">
                          <code>{issue.suggestedFix}</code>
                        </pre>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
