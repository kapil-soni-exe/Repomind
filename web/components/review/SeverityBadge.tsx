import type { CSSProperties } from "react";

export type IssueSeverityType = "critical" | "high" | "medium" | "low";

interface SeverityBadgeProps {
  severity: IssueSeverityType;
  className?: string;
}

const SEVERITY_META: Record<
  IssueSeverityType,
  { label: string; style: CSSProperties }
> = {
  critical: {
    label: "Critical",
    style: {
      color: "var(--severity-critical)",
      backgroundColor: "var(--severity-critical-bg)",
      borderColor: "var(--severity-critical-border)",
    },
  },
  high: {
    label: "High",
    style: {
      color: "var(--severity-high)",
      backgroundColor: "var(--severity-high-bg)",
      borderColor: "var(--severity-high-border)",
    },
  },
  medium: {
    label: "Medium",
    style: {
      color: "var(--severity-medium)",
      backgroundColor: "var(--severity-medium-bg)",
      borderColor: "var(--severity-medium-border)",
    },
  },
  low: {
    label: "Low",
    style: {
      color: "var(--severity-low)",
      backgroundColor: "var(--severity-low-bg)",
      borderColor: "var(--severity-low-border)",
    },
  },
};

export function SeverityBadge({
  severity,
  className = "",
}: SeverityBadgeProps) {
  const meta = SEVERITY_META[severity];

  return (
    <span
      style={meta.style}
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wider leading-4 whitespace-nowrap ${className}`.trim()}
    >
      <span>{meta.label}</span>
    </span>
  );
}
