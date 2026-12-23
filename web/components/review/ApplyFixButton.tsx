"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, GitCommitHorizontal } from "lucide-react";
import { applyFixAction } from "@/app/(dashboard)/repos/[repoId]/reviews/[reviewId]/actions";

interface ApplyFixButtonProps {
  repoId: string;
  reviewId: string;
  issueId: string;
  issueTitle: string;
  filePath: string;
  fixCommitSha: string | null;
  canApply: boolean;
}

export function ApplyFixButton({
  repoId,
  reviewId,
  issueId,
  issueTitle,
  filePath,
  fixCommitSha,
  canApply,
}: ApplyFixButtonProps) {
  const defaultCommitMessage = `RepoMind: apply fix in ${filePath}`;
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [commitMessage, setCommitMessage] = useState(defaultCommitMessage);
  const [isPending, setIsPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  if (fixCommitSha) {
    return (
      <div className="flex items-center justify-between gap-2 border-t border-[var(--severity-low-border)] bg-[var(--bg-recessed)]/50 px-3 py-1.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--status-completed)]">
          <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Committed {fixCommitSha.slice(0, 7)}</span>
        </span>
      </div>
    );
  }

  if (!canApply) {
    return null;
  }

  async function handleCommitFix() {
    setIsPending(true);
    setFeedback(null);

    try {
      const result = await applyFixAction(
        repoId,
        reviewId,
        issueId,
        commitMessage,
      );
      setFeedback(result);
      setConfirming(false);

      if (result.ok) {
        router.refresh();
      }
    } catch {
      setFeedback({
        ok: false,
        message: "Could not commit the fix. Please try again.",
      });
      setConfirming(false);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="border-t border-[var(--severity-low-border)] bg-[var(--bg-recessed)]/50 px-3 py-1.5">
      {!confirming ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setCommitMessage(defaultCommitMessage);
              setConfirming(true);
            }}
            disabled={isPending}
            aria-label={`Apply fix for ${issueTitle}`}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent)] hover:text-[var(--accent-text)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GitCommitHorizontal className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Apply fix</span>
          </button>

          <div aria-live="polite" role="status" className="contents">
            {feedback ? (
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium ${
                  feedback.ok
                    ? "text-[var(--status-completed)]"
                    : "text-[var(--severity-critical)]"
                }`}
              >
                {feedback.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.message}</span>
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
            <label htmlFor={`commit-msg-${issueId}`} className="sr-only">
              Commit message
            </label>
            <input
              id={`commit-msg-${issueId}`}
              type="text"
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              disabled={isPending}
              maxLength={200}
              placeholder={defaultCommitMessage}
              className="min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--border-focus)] focus:outline-none disabled:opacity-60"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCommitFix}
                disabled={isPending || commitMessage.trim().length === 0}
                className="cursor-pointer inline-flex items-center rounded-[var(--radius-sm)] bg-[var(--accent)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--accent-ink)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending ? "Committing…" : "Commit fix"}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={isPending}
                className="cursor-pointer inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            This commits the change to the PR branch.
          </p>
        </div>
      )}
    </div>
  );
}
