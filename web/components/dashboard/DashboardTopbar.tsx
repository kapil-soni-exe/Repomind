"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  ChevronRight,
  Command,
  ExternalLink,
  FolderGit2,
  GitBranch,
  KeyRound,
  Plus,
  Search,
} from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export interface TopbarRepo {
  id: string;
  fullName: string;
  enabled: boolean;
  installed: boolean;
}

interface DashboardTopbarProps {
  repositories: TopbarRepo[];
  installUrl: string | null;
}

const ROUTE_LABELS: Array<{
  match: (path: string) => boolean;
  label: string;
  href: string;
}> = [
  {
    match: (p) => p === "/repos" || p.startsWith("/repos/"),
    label: "Repositories",
    href: "/repos",
  },
  { match: (p) => p === "/usage", label: "Usage", href: "/usage" },
  {
    match: (p) => p === "/settings/api-keys",
    label: "API Keys",
    href: "/settings/api-keys",
  },
];

const QUICK_PAGES = [
  {
    label: "Repositories",
    href: "/repos",
    icon: FolderGit2,
    hint: "Manage connected repositories",
  },
  {
    label: "Usage & Cost",
    href: "/usage",
    icon: BarChart3,
    hint: "Token consumption and latency",
  },
  {
    label: "API Keys",
    href: "/settings/api-keys",
    icon: KeyRound,
    hint: "Personal MCP access keys",
  },
] as const;

export function DashboardTopbar({
  repositories,
  installUrl,
}: DashboardTopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const activeRoute = ROUTE_LABELS.find((r) => r.match(pathname));
  const isReviewDetail = /\/repos\/[^/]+\/reviews\/[^/]+/.test(pathname);
  const isNestedRepo = pathname.startsWith("/repos/") && pathname !== "/repos";
  const repoMatch = pathname.match(/^\/repos\/([^/]+)/);
  const repoHref = repoMatch ? `/repos/${repoMatch[1]}` : "/repos";
  const currentRepo = repoMatch
    ? repositories.find((r) => r.id === repoMatch[1])
    : undefined;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return QUICK_PAGES;
    return QUICK_PAGES.filter(
      (p) =>
        p.label.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q),
    );
  }, [search]);

  const filteredRepos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return repositories.slice(0, 6);
    return repositories
      .filter((r) => r.fullName.toLowerCase().includes(q))
      .slice(0, 6);
  }, [repositories, search]);

  const navigateTo = (href: string) => {
    setOpen(false);
    setSearch("");
    router.push(href);
  };

  return (
    <>
      <div className="hidden md:flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-8 sticky top-0 z-20">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs min-w-0"
        >
          <span className="font-medium text-[var(--ink-muted)]">Workspace</span>
          {activeRoute && (
            <>
              <ChevronRight
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0"
              />
              <Link
                href={activeRoute.href}
                className={`font-medium transition-colors duration-150 ${
                  isNestedRepo
                    ? "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    : "text-[var(--ink-primary)]"
                }`}
              >
                {activeRoute.label}
              </Link>
            </>
          )}
          {isNestedRepo && (
            <>
              <ChevronRight
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0"
              />
              {isReviewDetail ? (
                <Link
                  href={repoHref}
                  title={currentRepo?.fullName}
                  className="truncate font-mono text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] max-w-[220px]"
                >
                  {currentRepo ? currentRepo.fullName : "Pull Requests"}
                </Link>
              ) : (
                <span
                  title={currentRepo?.fullName}
                  className="truncate font-mono text-[var(--ink-primary)] max-w-[260px]"
                >
                  {currentRepo ? currentRepo.fullName : "Pull Requests"}
                </span>
              )}
            </>
          )}
          {isReviewDetail && (
            <>
              <ChevronRight
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0"
              />
              <span className="font-mono text-[var(--ink-primary)]">
                Review
              </span>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open command palette"
            className="cursor-pointer inline-flex h-8 items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <Search
              aria-hidden="true"
              className="h-3.5 w-3.5 text-[var(--ink-muted)]"
            />
            <span>Jump to...</span>
            <kbd className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
              <Command aria-hidden="true" className="h-2.5 w-2.5" />K
            </kbd>
          </button>

          <ThemeToggle />
        </div>
      </div>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-24"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Workspace command palette"
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <Search
                aria-hidden="true"
                className="h-4 w-4 text-[var(--ink-muted)] shrink-0"
              />
              <input
                autoFocus
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Jump to repository or page..."
                aria-label="Search repositories and pages"
                className="w-full bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close command palette"
                className="cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-3">
              {filteredPages.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Pages
                  </p>
                  <div className="space-y-0.5">
                    {filteredPages.map(({ label, href, icon: Icon, hint }) => (
                      <button
                        key={href}
                        type="button"
                        onClick={() => navigateTo(href)}
                        className="cursor-pointer flex w-full items-center justify-between rounded-[var(--radius-sm)] px-2.5 py-2 text-left transition-colors duration-150 hover:bg-[var(--bg-surface-hover)]"
                      >
                        <div className="flex items-center gap-2.5">
                          <Icon
                            aria-hidden="true"
                            className="h-4 w-4 text-[var(--accent-text)]"
                          />
                          <div>
                            <p className="text-xs font-medium text-[var(--ink-primary)]">
                              {label}
                            </p>
                            <p className="text-[11px] text-[var(--ink-muted)]">
                              {hint}
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-[var(--ink-muted)]"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {filteredRepos.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Repositories
                  </p>
                  <div className="space-y-0.5">
                    {filteredRepos.map((repo) => (
                      <button
                        key={repo.id}
                        type="button"
                        onClick={() => navigateTo(`/repos/${repo.id}`)}
                        className="cursor-pointer flex w-full items-center justify-between rounded-[var(--radius-sm)] px-2.5 py-2 text-left transition-colors duration-150 hover:bg-[var(--bg-surface-hover)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GitBranch
                            aria-hidden="true"
                            className="h-4 w-4 text-[var(--ink-muted)] shrink-0"
                          />
                          <span
                            title={repo.fullName}
                            className="truncate font-mono text-xs text-[var(--ink-primary)]"
                          >
                            {repo.fullName}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--ink-muted)] shrink-0">
                          {!repo.installed
                            ? "Uninstalled"
                            : repo.enabled
                              ? "Enabled"
                              : "Paused"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-[var(--border-subtle)] pt-2">
                <a
                  href={installUrl ?? undefined}
                  aria-disabled={!installUrl}
                  title={
                    installUrl ? undefined : "GitHub App URL is not configured"
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between rounded-[var(--radius-sm)] px-2.5 py-2 text-xs font-medium text-[var(--accent-text)] transition-colors duration-150 hover:bg-[var(--accent-subtle)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Connect GitHub App</span>
                  </span>
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
