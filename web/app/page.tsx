import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  Bot,
  Database,
  GitBranch,
  GitCommit,
  KeyRound,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { auth, signIn } from "@/lib/auth";
import { HeroShowcase } from "@/components/marketing/HeroShowcase";
import {
  LANDING_MARQUEE_FINDINGS,
  LANDING_MCP_PREVIEW,
} from "@/components/marketing/pr-preview-sample";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { BrandLogo } from "@/components/ui/BrandLogo";

async function signInWithGithub() {
  "use server";
  await signIn("github", { redirectTo: "/repos" });
}

function PrimaryAuthAction({
  authenticated,
  compact = false,
}: {
  authenticated: boolean;
  compact?: boolean;
}) {
  const padding = compact
    ? "px-3.5 py-1.5 text-xs"
    : "px-4 py-2.5 text-xs sm:text-sm";

  if (authenticated) {
    return (
      <Link
        href="/repos"
        className={`inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] font-medium text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] ${padding}`}
      >
        <span>Open Dashboard</span>
        {!compact && <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />}
      </Link>
    );
  }

  return (
    <form action={signInWithGithub}>
      <button
        type="submit"
        className={`cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] font-medium text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] ${padding}`}
      >
        <span>Sign in with GitHub</span>
        {!compact && <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />}
      </button>
    </form>
  );
}

function LandingSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <div className="h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 space-y-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 w-40 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
            <div className="h-28 w-full rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
            <div className="h-16 w-full rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
          </div>
          <div className="lg:col-span-7 h-80 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
        </div>
      </div>
    </div>
  );
}

const VALUE_PROPS = [
  {
    index: "01",
    icon: GitCommit,
    title: "One review per commit",
    body: "Unique on PR and SHA with lease tokens, so webhook retries never double-post.",
  },
  {
    index: "02",
    icon: Database,
    title: "Findings are rows",
    body: "Query severity, file path, and suggested fix cleanly in PostgreSQL — not prose.",
  },
  {
    index: "03",
    icon: ShieldCheck,
    title: "Schema-checked output",
    body: "Every model answer is validated against Zod before inline comments or DB writes.",
  },
  {
    index: "04",
    icon: KeyRound,
    title: "Read-only API keys",
    body: "SHA-256 hashed, revocable keys scoped strictly to your installed repositories.",
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    icon: GitBranch,
    title: "Install the GitHub App",
    body: "Pick the repositories you want covered. RepoMind tracks installations per owner.",
  },
  {
    step: "02",
    icon: ShieldCheck,
    title: "Open a pull request",
    body: "Webhooks verify HMAC signatures, enforce daily quotas, and queue a BullMQ job.",
  },
  {
    step: "03",
    icon: Bot,
    title: "Get one clean review",
    body: "Diffs are filtered, line-numbered, reviewed with Gemini, and posted inline.",
  },
  {
    step: "04",
    icon: Terminal,
    title: "Ask your assistant",
    body: "Query past reviews and open findings from Claude Desktop via stdio MCP.",
  },
] as const;

const SEVERITY_GUTTER_MAP = {
  critical: "var(--severity-critical)",
  high: "var(--severity-high)",
  medium: "var(--severity-medium)",
  low: "var(--severity-low)",
} as const;

const SEVERITY_CONTRAST_MAP = {
  critical: "var(--ink-contrast-critical)",
  high: "var(--ink-contrast-high)",
} as const;

async function LandingContent() {
  await connection();
  const session = await auth();
  const isAuthenticated = Boolean(session?.user);

  const marqueeItems = [
    ...LANDING_MARQUEE_FINDINGS,
    ...LANDING_MARQUEE_FINDINGS,
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo className="h-9 sm:h-10 w-auto" />
          </Link>

          <div className="flex items-center gap-5 sm:gap-7">
            <nav
              aria-label="Landing navigation"
              className="hidden sm:flex items-center gap-6 text-xs font-medium text-[var(--ink-secondary)]"
            >
              <a
                href="#guarantees"
                className="transition-colors duration-150 hover:text-[var(--ink-primary)]"
              >
                Guarantees
              </a>
              <a
                href="#how-it-works"
                className="transition-colors duration-150 hover:text-[var(--ink-primary)]"
              >
                How it works
              </a>
              <a
                href="#mcp"
                className="transition-colors duration-150 hover:text-[var(--ink-primary)]"
              >
                MCP
              </a>
            </nav>

            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <PrimaryAuthAction authenticated={isAuthenticated} compact />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="hero-mesh-bg border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: "var(--accent)" }}
                    className="h-1.5 w-1.5 rounded-full"
                  />
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
                    AI CODE REVIEW FOR GITHUB
                  </span>
                </div>

                <div className="space-y-4">
                  <h1 className="text-4xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-[48px] lg:text-[52px] sm:leading-[1.06]">
                    Every pull request,{" "}
                    <span className="marker-highlight">read</span> before you
                    merge.
                  </h1>

                  <p className="max-w-md text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                    RepoMind reviews each commit, comments on the exact added
                    line, and keeps every finding as a structured row you can
                    inspect or query from your AI assistant.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <PrimaryAuthAction authenticated={isAuthenticated} />
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs sm:text-sm font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--bg-surface-hover)]"
                  >
                    See how it works
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border-subtle)] pt-4 font-mono text-[11px] text-[var(--ink-muted)]">
                  <span>Inline PR comments</span>
                  <span aria-hidden="true">·</span>
                  <span>Token &amp; cost ledger</span>
                  <span aria-hidden="true">·</span>
                  <span>Read-only MCP</span>
                </div>
              </div>

              <div className="lg:col-span-7">
                <HeroShowcase />
              </div>
            </div>
          </div>
        </section>

        {/* Findings Marquee */}
        <section
          aria-label="Sample ledger findings marquee"
          className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3"
        >
          <div className="findings-marquee">
            <div className="findings-marquee-track px-4">
              {marqueeItems.map((item, idx) => (
                <div
                  key={`${item.location}-${idx}`}
                  aria-hidden={idx >= LANDING_MARQUEE_FINDINGS.length}
                  style={{
                    borderLeftColor: SEVERITY_GUTTER_MAP[item.severity],
                  }}
                  className="inline-flex shrink-0 items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] border-l-[3px] bg-[var(--bg-canvas)] px-3 py-1.5"
                >
                  <span
                    style={{ color: SEVERITY_GUTTER_MAP[item.severity] }}
                    className="font-mono text-[10px] font-semibold uppercase tracking-wider"
                  >
                    {item.label}
                  </span>
                  <span className="font-mono text-xs text-[var(--ink-muted)]">
                    {item.location}
                  </span>
                  <span className="text-xs font-medium text-[var(--ink-primary)]">
                    {item.title}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4-Column Feature Matrix */}
        <section
          id="guarantees"
          aria-label="Core guarantees"
          className="scroll-reveal border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)]"
        >
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8">
            <div className="grid grid-cols-1 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
              {VALUE_PROPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="p-5 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] text-[var(--accent-text)]">
                        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                        {item.index}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                        {item.title}
                      </h2>
                      <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {item.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="scroll-reveal mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20 space-y-10"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-text)]">
                HOW IT WORKS
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                From push to a review you can act on.
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-[var(--ink-muted)]">
              Backed by PostgreSQL leases, BullMQ retries, and line-numbered
              unified diffs.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-colors duration-150 hover:border-[var(--border-strong)] space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-text)]">
                      {item.step}
                    </span>
                    <Icon
                      aria-hidden="true"
                      className="h-4 w-4 text-[var(--ink-muted)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {item.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Dark Contrast MCP Server Band */}
        <section
          id="mcp"
          style={{
            color: "var(--ink-contrast-primary)",
          }}
          className="scroll-reveal contrast-mesh-bg border-y border-[var(--border-contrast)] py-16 sm:py-24"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-8 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-3">
                <p
                  style={{ color: "var(--ink-contrast-muted)" }}
                  className="font-mono text-[11px] uppercase tracking-[0.12em]"
                >
                  MCP SERVER
                </p>
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Your review history, one question away.
                </h2>
                <p
                  style={{ color: "var(--ink-contrast-secondary)" }}
                  className="text-sm leading-relaxed"
                >
                  RepoMind ships a read-only stdio MCP server. Claude Desktop
                  calls it,{" "}
                  <code
                    style={{ color: "var(--ink-contrast-primary)" }}
                    className="font-mono text-xs"
                  >
                    /api/v1
                  </code>{" "}
                  hashes and checks your key, and only your repositories answer.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {LANDING_MCP_PREVIEW.tools.map((toolName) => (
                  <code
                    key={toolName}
                    style={{
                      backgroundColor: "var(--bg-contrast-surface)",
                      borderColor: "var(--border-contrast)",
                      color: "var(--ink-contrast-secondary)",
                    }}
                    className="rounded-[var(--radius-sm)] border px-2 py-1 font-mono text-[11px]"
                  >
                    {toolName}
                  </code>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div
                style={{
                  backgroundColor: "var(--bg-contrast-surface)",
                  borderColor: "var(--border-contrast)",
                }}
                className="rounded-[var(--radius-md)] border p-5 space-y-4"
              >
                <div
                  style={{
                    backgroundColor: "var(--bg-contrast-recessed)",
                    borderColor: "var(--border-contrast)",
                    color: "var(--ink-contrast-primary)",
                  }}
                  className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border px-4 py-3 text-xs sm:text-sm"
                >
                  <Terminal
                    aria-hidden="true"
                    style={{ color: "var(--ink-contrast-accent)" }}
                    className="h-3.5 w-3.5 shrink-0"
                  />
                  <span>{LANDING_MCP_PREVIEW.prompt}</span>
                </div>

                <p
                  style={{ color: "var(--ink-contrast-accent)" }}
                  className="font-mono text-xs"
                >
                  {LANDING_MCP_PREVIEW.toolCall}
                </p>

                <div className="space-y-2">
                  {LANDING_MCP_PREVIEW.rows.map((row) => {
                    const sevColor = SEVERITY_CONTRAST_MAP[row.severity];
                    return (
                      <div
                        key={row.location}
                        style={{
                          backgroundColor: "var(--bg-contrast)",
                          borderColor: "var(--border-contrast)",
                          borderLeftColor: sevColor,
                        }}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-l-[3px] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p
                            style={{ color: "var(--ink-contrast-muted)" }}
                            className="truncate font-mono text-[11px]"
                          >
                            {row.location}
                          </p>
                          <p
                            style={{ color: "var(--ink-contrast-primary)" }}
                            className="mt-0.5 truncate text-xs font-semibold"
                          >
                            {row.title}
                          </p>
                        </div>
                        <span
                          style={{
                            color: sevColor,
                            borderColor: "var(--border-contrast)",
                            backgroundColor: "var(--bg-contrast-recessed)",
                          }}
                          className="shrink-0 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider"
                        >
                          {row.severity}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Centered CTA Card */}
        <section className="scroll-reveal mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
          <div className="cta-mesh-card rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-6 py-12 text-center sm:px-12 sm:py-16">
            <div className="mx-auto max-w-lg space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-text)]">
                START REVIEWING
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                Point it at a repo. Open a PR. Read the review.
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                Connect your GitHub account, install the App on selected
                repositories, and inspect every finding in one ledger.
              </p>
              <div className="pt-2">
                <PrimaryAuthAction authenticated={isAuthenticated} />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 font-mono text-xs text-[var(--ink-muted)] sm:flex-row sm:px-8">
          <span>RepoMind</span>
          <span>Next.js · Prisma · BullMQ · MCP</span>
        </div>
      </footer>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<LandingSkeleton />}>
      <LandingContent />
    </Suspense>
  );
}
