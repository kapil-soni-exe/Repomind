"use client";

import { Check, Copy, FileCode2 } from "lucide-react";
import { ApplyFixButton } from "@/components/review/ApplyFixButton";

interface UnifiedDiffFixData {
  startLine: number;
  endLine: number;
  replacement: string;
}

interface UnifiedDiffBlockProps {
  repoId: string;
  reviewId: string;
  issueId: string;
  issueTitle: string;
  file: string;
  originalCode: string;
  fix: UnifiedDiffFixData;
  snippet: string | null;
  status: string;
  fixCommitSha: string | null;
  copied: boolean;
  onCopy: () => void;
}

function splitLines(value: string | null | undefined): string[] {
  if (!value) return [];
  return value.replace(/\r\n/g, "\n").split("\n");
}

export function UnifiedDiffBlock({
  repoId,
  reviewId,
  issueId,
  issueTitle,
  file,
  originalCode,
  fix,
  snippet,
  status,
  fixCommitSha,
  copied,
  onCopy,
}: UnifiedDiffBlockProps) {
  const removedLines = splitLines(originalCode);
  const addedLines = splitLines(fix.replacement);
  const lineRangeLabel =
    fix.endLine !== fix.startLine
      ? `L${fix.startLine}–L${fix.endLine}`
      : `L${fix.startLine}`;

  return (
    <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)]">
      {/* Header: file path, line range, Apply fix, Copy */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileCode2
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]"
          />
          <span className="truncate font-mono text-xs text-[var(--ink-primary)]" title={file}>
            {file}
          </span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
            {lineRangeLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ApplyFixButton
            repoId={repoId}
            reviewId={reviewId}
            issueId={issueId}
            issueTitle={issueTitle}
            filePath={file}
            fixCommitSha={fixCommitSha}
            canApply={Boolean(
              snippet &&
                snippet.trim().length > 0 &&
                status === "OPEN" &&
                !fixCommitSha,
            )}
          />
          <button
            type="button"
            onClick={onCopy}
            aria-label={`Copy suggested change for ${issueTitle}`}
            className="cursor-pointer inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            {copied ? (
              <>
                <Check
                  aria-hidden="true"
                  className="h-3 w-3 text-[var(--status-completed)]"
                />
                <span className="text-[var(--status-completed)]">Copied</span>
              </>
            ) : (
              <>
                <Copy aria-hidden="true" className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Unified Diff Body: horizontal scroll inside the block only */}
      <div className="overflow-x-auto bg-[var(--bg-surface)]">
        <table className="w-max min-w-full border-collapse font-mono text-xs leading-5">
          <tbody>
            {removedLines.map((line, index) => {
              const lineNumber = fix.startLine + index;
              return (
                <tr
                  key={`del-${lineNumber}-${index}`}
                  className="bg-[var(--diff-del-bg)] text-[var(--diff-del-ink)]"
                >
                  <td className="w-10 select-none px-2 py-0.5 text-right tabular-nums text-[var(--ink-muted)] opacity-80">
                    {lineNumber}
                  </td>
                  <td className="w-10 select-none px-2 py-0.5 text-right tabular-nums text-[var(--ink-muted)] opacity-40" />
                  <td className="w-5 select-none px-1 py-0.5 text-center font-semibold text-[var(--diff-del-marker)]">
                    <span aria-hidden="true">-</span>
                    <span className="sr-only">removed</span>
                  </td>
                  <td className="whitespace-pre pr-3 py-0.5">
                    {line.length > 0 ? line : " "}
                  </td>
                </tr>
              );
            })}

            {addedLines.map((line, index) => {
              const lineNumber = fix.startLine + index;
              return (
                <tr
                  key={`add-${lineNumber}-${index}`}
                  className="bg-[var(--diff-add-bg)] text-[var(--diff-add-ink)]"
                >
                  <td className="w-10 select-none px-2 py-0.5 text-right tabular-nums text-[var(--ink-muted)] opacity-40" />
                  <td className="w-10 select-none px-2 py-0.5 text-right tabular-nums text-[var(--ink-muted)] opacity-80">
                    {lineNumber}
                  </td>
                  <td className="w-5 select-none px-1 py-0.5 text-center font-semibold text-[var(--diff-add-marker)]">
                    <span aria-hidden="true">+</span>
                    <span className="sr-only">added</span>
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
    </div>
  );
}
