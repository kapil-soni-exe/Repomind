import { LANDING_HERO_DIFF } from "@/components/marketing/pr-preview-sample";

export function HeroShowcase() {
  const { file, prMeta, line1, line2, line3, line4, line5 } = LANDING_HERO_DIFF;

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Scan Line Sequence */}
      <div aria-hidden="true" className="hero-scan-line" />

      {/* Code Window Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 font-mono text-xs">
        <span className="text-[var(--ink-secondary)]">{file}</span>
        <span className="tabular-nums text-[var(--ink-muted)]">{prMeta}</span>
      </div>

      {/* Diff + Inline Bot Reviews */}
      <div className="font-mono text-xs leading-6">
        {/* Line 1 */}
        <div className="diff-row-1 flex items-baseline gap-3 px-4 py-1 text-[var(--ink-secondary)]">
          <span className="w-4 shrink-0 select-none text-right tabular-nums text-[var(--ink-muted)]">
            {line1.num}
          </span>
          <span className="overflow-x-auto whitespace-pre">{line1.code}</span>
        </div>

        {/* Line 2 (Critical Severity Gutter) */}
        <div
          style={{
            borderLeftColor: "var(--severity-critical)",
            backgroundColor: "var(--diff-add-bg)",
            color: "var(--diff-add-ink)",
          }}
          className="diff-row-2 flex items-baseline gap-3 border-l-[3px] px-4 py-1"
        >
          <span className="w-4 shrink-0 select-none text-right tabular-nums text-[var(--ink-muted)]">
            {line2.num}
          </span>
          <span className="overflow-x-auto whitespace-pre">{line2.code}</span>
        </div>

        {/* Inline Bot Card 1 */}
        <div className="bot-card-1 border-y border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
          <div
            style={{ borderLeftColor: "var(--severity-critical)" }}
            className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] border-l-[3px] bg-[var(--bg-surface)] p-3.5 font-sans"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
                RepoMind[bot]
              </span>
              <span
                style={{
                  color: "var(--severity-critical)",
                  backgroundColor: "var(--severity-critical-bg)",
                  borderColor: "var(--severity-critical-border)",
                }}
                className="rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider"
              >
                {line2.finding.badge}
              </span>
            </div>
            <p className="mt-2 text-xs font-semibold text-[var(--ink-primary)]">
              {line2.finding.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {line2.finding.explanation}
            </p>
          </div>
        </div>

        {/* Line 3 (High Severity Gutter) */}
        <div
          style={{
            borderLeftColor: "var(--severity-high)",
            backgroundColor: "var(--diff-add-bg)",
            color: "var(--diff-add-ink)",
          }}
          className="diff-row-3 flex items-baseline gap-3 border-l-[3px] px-4 py-1"
        >
          <span className="w-4 shrink-0 select-none text-right tabular-nums text-[var(--ink-muted)]">
            {line3.num}
          </span>
          <span className="overflow-x-auto whitespace-pre">{line3.code}</span>
        </div>

        {/* Inline Bot Card 2 */}
        <div className="bot-card-2 border-y border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
          <div
            style={{ borderLeftColor: "var(--severity-high)" }}
            className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] border-l-[3px] bg-[var(--bg-surface)] px-3.5 py-2.5 font-sans"
          >
            <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
              RepoMind[bot]
            </span>
            <span
              style={{
                color: "var(--severity-high)",
                backgroundColor: "var(--severity-high-bg)",
                borderColor: "var(--severity-high-border)",
              }}
              className="rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider"
            >
              {line3.finding.badge}
            </span>
            <span className="text-xs font-medium text-[var(--ink-primary)]">
              {line3.finding.title}
            </span>
          </div>
        </div>

        {/* Line 4 (Low Severity Gutter — the only green accent) */}
        <div
          style={{
            borderLeftColor: "var(--severity-low)",
            backgroundColor: "var(--diff-add-bg)",
            color: "var(--diff-add-ink)",
          }}
          className="diff-row-4 flex items-baseline gap-3 border-l-[3px] px-4 py-1"
        >
          <span className="w-4 shrink-0 select-none text-right tabular-nums text-[var(--ink-muted)]">
            {line4.num}
          </span>
          <span className="overflow-x-auto whitespace-pre">{line4.code}</span>
        </div>

        {/* Line 5 */}
        <div className="diff-row-5 flex items-baseline gap-3 px-4 py-1 text-[var(--ink-secondary)]">
          <span className="w-4 shrink-0 select-none text-right tabular-nums text-[var(--ink-muted)]">
            {line5.num}
          </span>
          <span className="overflow-x-auto whitespace-pre">{line5.code}</span>
        </div>
      </div>
    </div>
  );
}
