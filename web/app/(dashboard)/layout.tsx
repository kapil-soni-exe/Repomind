import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import { prisma } from "@repomind/db";
import { auth, signOut } from "@/lib/auth";
import { DashboardNav } from "@/components/dashboard/DashboardNav";
import {
  DashboardTopbar,
  type TopbarRepo,
} from "@/components/dashboard/DashboardTopbar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { getInstallUrl } from "@/lib/github-app";

function getInitials(name?: string | null, email?: string | null) {
  const source = name?.trim() || email?.trim() || "RM";
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function DashboardShellSkeleton() {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <aside className="hidden md:flex md:w-56 md:shrink-0 md:flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
        <div className="h-14 border-b border-[var(--border-subtle)] px-4 flex items-center">
          <div className="h-5 w-24 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
        </div>
        <div className="p-3 space-y-2">
          <div className="h-8 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
          <div className="h-8 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
          <div className="h-8 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
        </div>
      </aside>
      <div className="flex-1 flex flex-col">
        <div className="hidden md:block h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
        <main className="flex-1" />
      </div>
    </div>
  );
}

async function AuthenticatedDashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  const repos = await prisma.repository.findMany({
    where: { userId: session.user.id },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      fullName: true,
      enabled: true,
      installationId: true,
    },
  });

  const topbarRepos: TopbarRepo[] = repos.map((r) => ({
    id: r.id,
    fullName: r.fullName,
    enabled: r.enabled,
    installed: r.installationId !== null,
  }));

  const installUrl = getInstallUrl();

  const displayName =
    session.user.name ?? session.user.email ?? "Developer";
  const secondaryLabel = session.user.email ?? "GitHub account";
  const initials = getInitials(session.user.name, session.user.email);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-56 md:shrink-0 md:flex-col md:justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] md:sticky md:top-0 md:h-screen">
        <div>
          <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
            <Link href="/repos" className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                style={{ backgroundColor: "var(--severity-critical)" }}
                className="h-4 w-[3px]"
              />
              <span className="text-sm font-bold tracking-tight text-[var(--ink-primary)]">
                RepoMind
              </span>
            </Link>
            <span className="font-mono text-[11px] text-[var(--ink-muted)]">
              v1
            </span>
          </div>

          <div className="p-3">
            <p className="px-2.5 pb-2 pt-1 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              Workspace
            </p>
            <DashboardNav orientation="vertical" />
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] p-3">
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {session.user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={session.user.image}
                  alt={displayName}
                  className="h-7 w-7 shrink-0 rounded-full object-cover border border-[var(--border-subtle)]"
                />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-recessed)] font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                  {initials}
                </span>
              )}
              <div className="min-w-0">
                <p
                  title={displayName}
                  className="truncate text-xs font-medium text-[var(--ink-primary)]"
                >
                  {displayName}
                </p>
                <p
                  title={secondaryLabel}
                  className="truncate text-[11px] text-[var(--ink-muted)]"
                >
                  {secondaryLabel}
                </p>
              </div>
            </div>

            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="cursor-pointer flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--ink-muted)] transition-colors duration-150 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)]"
              >
                <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Compact Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] md:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link href="/repos" className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              style={{ backgroundColor: "var(--severity-critical)" }}
              className="h-4 w-[3px]"
            />
            <span className="text-sm font-bold tracking-tight text-[var(--ink-primary)]">
              RepoMind
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button
                type="submit"
                aria-label="Sign out"
                className="cursor-pointer inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </form>
          </div>
        </div>
        <div className="border-t border-[var(--border-subtle)] px-4 py-2 overflow-x-auto">
          <DashboardNav orientation="horizontal" />
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardTopbar repositories={topbarRepos} installUrl={installUrl} />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <AuthenticatedDashboardShell>{children}</AuthenticatedDashboardShell>
    </Suspense>
  );
}
