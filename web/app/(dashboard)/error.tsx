"use client";

import { AlertCircle, RotateCcw } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-8">
      <div
        role="alert"
        className="rounded-[var(--radius-md)] border border-[var(--severity-critical-border)] bg-[var(--severity-critical-bg)] p-6"
      >
        <div className="flex items-start gap-3">
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--severity-critical)]"
          />
          <div className="space-y-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Unable to load this view
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                {error.message ||
                  "An unexpected error occurred while reading repository data."}
              </p>
            </div>
            <button
              type="button"
              onClick={reset}
              className="cursor-pointer inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface-hover)]"
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
