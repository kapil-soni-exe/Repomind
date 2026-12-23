import type { CSSProperties } from "react";

export type ReviewStatusType =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "SKIPPED";

interface StatusBadgeProps {
  status: ReviewStatusType;
  className?: string;
}

const STATUS_META: Record<
  ReviewStatusType,
  { label: string; dotStyle: CSSProperties; textStyle: CSSProperties }
> = {
  COMPLETED: {
    label: "Completed",
    dotStyle: { backgroundColor: "var(--status-completed)" },
    textStyle: { color: "var(--ink-secondary)" },
  },
  PENDING: {
    label: "Pending",
    dotStyle: { backgroundColor: "var(--status-pending)" },
    textStyle: { color: "var(--status-pending)" },
  },
  FAILED: {
    label: "Failed",
    dotStyle: { backgroundColor: "var(--status-failed)" },
    textStyle: { color: "var(--status-failed)" },
  },
  SKIPPED: {
    label: "Skipped",
    dotStyle: { backgroundColor: "var(--status-skipped)" },
    textStyle: { color: "var(--ink-muted)" },
  },
  PROCESSING: {
    label: "Processing",
    dotStyle: { backgroundColor: "var(--status-processing)" },
    textStyle: { color: "var(--status-processing)" },
  },
};

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const meta = STATUS_META[status];

  return (
    <span
      style={meta.textStyle}
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium whitespace-nowrap ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        style={meta.dotStyle}
        className={`h-2 w-2 rounded-full shrink-0 ${
          status === "PENDING" || status === "PROCESSING" ? "animate-pulse" : ""
        }`}
      />
      <span>{meta.label}</span>
    </span>
  );
}
