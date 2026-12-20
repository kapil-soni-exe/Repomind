"use client";

import { useFormStatus } from "react-dom";
import { RotateCcw } from "lucide-react";

interface RetryReviewFormProps {
  action: () => Promise<void>;
}

function RetrySubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="cursor-pointer inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <RotateCcw
        aria-hidden="true"
        className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`}
      />
      <span>{pending ? "Retrying..." : "Retry review"}</span>
    </button>
  );
}

export function RetryReviewForm({ action }: RetryReviewFormProps) {
  return (
    <form action={action}>
      <RetrySubmitButton />
    </form>
  );
}
