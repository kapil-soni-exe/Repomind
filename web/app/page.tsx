import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { auth, signIn } from "@/lib/auth";
import { HeroShowcase } from "@/components/marketing/HeroShowcase";
import {
  LANDING_MARQUEE_FINDINGS,
  LANDING_MCP_PREVIEW,
} from "@/components/marketing/pr-preview-sample";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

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
  const padding = compact ? "px-3.5 py-1.5 text-xs" : "px-4 py-2.5 text-sm";

  if (authenticated) {
    return (
      <Link
        href="/repos"
        className={`inline-flex items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] font-medium text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] ${padding}`}
      >
        Open Dashboard
      </Link>
    );
  }

  return (
    <form action={signInWithGithub}>
      <button
        type="submit"
        className={`cursor-pointer inline-flex items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] font-medium text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] ${padding}`}
      >
        Sign in with GitHub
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
    title: "One review per commit",
    body: "Unique on PR and SHA, so retries never double-post.",
  },
  {
    title: "Findings are rows",
    body: "Filter by severity, file or date. Not a text blob.",
  },
  {
    title: "Schema-checked output",
    body: "Every model answer is validated before it is saved.",
  },
  {
    title: "Read-only keys",
    body: "Stored hashed, revocable, scoped to your repos.",
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Install the GitHub App",
    body: "Pick the repos you want covered. Nothing else is touched.",
  },
  {
    step: "02",
    title: "Open a pull request",
    body: "A webhook queues a job. GitHub gets its answer in milliseconds.",
  },
  {
    step: "03",
    title: "Get one clean review",
    body: "Inline comments on the right lines, plus a short summary.",
  },
  {
    step: "04",
    title: "Ask your assistant",
    body: "Query the same findings from Claude through MCP.",
  },
] as const;

const SEVERITY_GUTTER_MAP = {
  critical: "var(--severity-critical)",
  high: "var(--severity-high)",
  medium: "var(--severity-medium)",
  low: "var(--severity-low)",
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
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <span
              aria-hidden="true"
              style={{ backgroundColor: "var(--severity-critical)" }}
              className="h-4 w-[3px]"
            />
            <span className="text-sm font-bold tracking-tight text-[var(--ink-primary)]">
              RepoMind
            </span>
          </Link>

          <div className="flex items-center gap-5 sm:gap-7">
            <nav
              aria-label="Landing navigation"
              className="hidden sm:flex items-center gap-6 text-xs font-medium text-[var(--ink-secondary)]"
            >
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
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                AI CODE REVIEW FOR GITHUB
              </p>

              <h1 className="text-4xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-[44px] sm:leading-[1.08]">
                Every pull request,{" "}
                <span className="marker-highlight">read</span> before you
                merge.
              </h1>

              <p className="max-w-md text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                RepoMind reviews each commit, comments on the exact line, and
                keeps every finding as a row you can query, even from your AI
                assistant.
              </p>

              <div className="flex flex-wrap items-center gap-5 pt-2">
                <PrimaryAuthAction authenticated={isAuthenticated} />
                <a
                  href="#how-it-works"
                  className="text-xs font-medium text-[var(--accent-text)] underline underline-offset-4 transition-colors duration-150 hover:text-[var(--ink-primary)]"
                >
                  See how it works
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <HeroShowcase />
            </div>
          </div>
        </section>

        {/* Findings Marquee */}
        <section
          aria-label="Sample ledger findings marquee"
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-3"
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
                  className="inline-flex shrink-0 items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] border-l-[3px] bg-[var(--bg-surface)] px-3 py-1.5"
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

        {/* 4-Column Feature Strip */}
        <section
          aria-label="Core guarantees"
          className="scroll-reveal border-y border-[var(--border-subtle)] bg-[var(--bg-recessed)]"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
            {VALUE_PROPS.map((item) => (
              <div key={item.title} className="space-y-1.5">
                <h2 className="text-xs font-semibold text-[var(--ink-primary)]">
                  {item.title}
                </h2>
                <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="scroll-reveal mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20 space-y-10"
        >
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              HOW IT WORKS
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              From push to a review you can act on.
            </h2>
          </div>

          <div className="grid grid-cols-1 border-t border-[var(--border-subtle)] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x divide-[var(--border-subtle)]">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="space-y-2 py-6 sm:px-5 lg:first:pl-0 lg:last:pr-0 border-b border-[var(--border-subtle)] lg:border-b-0"
              >
                <p className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {item.step}
                </p>
                <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Dark Contrast MCP Server Band */}
        <section
          id="mcp"
          style={{
            backgroundColor: "var(--bg-contrast)",
            color: "var(--ink-contrast-primary)",
          }}
          className="scroll-reveal py-16 sm:py-24"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-8 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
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
                RepoMind ships a read-only MCP server. Claude calls it, the API
                checks your key, and only your repositories answer.
              </p>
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
                  className="rounded-[var(--radius-sm)] border px-4 py-3 text-xs sm:text-sm"
                >
                  {LANDING_MCP_PREVIEW.prompt}
                </div>

                <p className="font-mono text-xs text-[var(--accent-text)]">
                  {LANDING_MCP_PREVIEW.toolCall}
                </p>

                <div className="space-y-2">
                  {LANDING_MCP_PREVIEW.rows.map((row) => (
                    <div
                      key={row.location}
                      style={{
                        backgroundColor: "var(--bg-contrast)",
                        borderColor: "var(--border-contrast)",
                        borderLeftColor: "var(--severity-critical)",
                      }}
                      className="rounded-[var(--radius-sm)] border border-l-[3px] px-4 py-3"
                    >
                      <p
                        style={{ color: "var(--ink-contrast-muted)" }}
                        className="font-mono text-[11px]"
                      >
                        {row.location}
                      </p>
                      <p
                        style={{ color: "var(--ink-contrast-primary)" }}
                        className="mt-0.5 text-xs font-semibold"
                      >
                        {row.title}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Centered CTA */}
        <section className="scroll-reveal mx-auto max-w-6xl px-4 py-20 text-center sm:px-8 sm:py-24">
          <div className="mx-auto max-w-lg space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Point it at a repo. Open a PR. Read the review.
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
              Free to try on your own repositories.
            </p>
            <div className="pt-2">
              <PrimaryAuthAction authenticated={isAuthenticated} />
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[var(--border-subtle)] py-6">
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
