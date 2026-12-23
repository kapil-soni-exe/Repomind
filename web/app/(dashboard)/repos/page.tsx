import { Suspense } from "react";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ExternalLink, Plus } from "lucide-react";
import { prisma } from "@repomind/db";
import { auth } from "@/lib/auth";
import { RepoList, type RepoListItem } from "@/components/dashboard/RepoList";
import { AutoRefresh } from "@/components/review/AutoRefresh";
import { getInstallUrl } from "@/lib/github-app";

async function toggleRepo(formData: FormData) {
  "use server";

  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  const repoId = formData.get("repoId");
  const nextEnabled = formData.get("enabled") === "true";

  if (typeof repoId !== "string" || repoId.length === 0) {
    return;
  }

  const result = await prisma.repository.updateMany({
    where: {
      id: repoId,
      userId: session.user.id,
      installationId: { not: null },
    },
    data: {
      enabled: nextEnabled,
    },
  });

  if (result.count === 0) {
    throw new Error("Repository not found or App not installed");
  }

  revalidatePath("/repos");
}

function ReposSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-36 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
          <div className="h-4 w-72 max-w-full rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
        </div>
        <div className="h-9 w-40 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
      </div>
      <div className="h-24 sm:h-16 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
      <div className="h-64 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
    </div>
  );
}

async function ReposContent() {
  await connection();
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  const [repositories, totalIssuesCount] = await Promise.all([
    prisma.repository.findMany({
      where: { userId: session.user.id },
      orderBy: { fullName: "asc" },
      include: {
        _count: {
          select: { reviews: true },
        },
        reviews: {
          take: 1,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            prNumber: true,
            prTitle: true,
            headSha: true,
            status: true,
            createdAt: true,
            _count: {
              select: { issues: true },
            },
          },
        },
      },
    }),
    prisma.issue.count({
      where: {
        review: {
          repo: { userId: session.user.id },
        },
      },
    }),
  ]);

  const connectedCount = repositories.length;
  const installedCount = repositories.filter(
    (repo) => repo.installationId !== null,
  ).length;
  const activeCount = repositories.filter(
    (repo) => repo.enabled && repo.installationId !== null,
  ).length;
  const totalReviewsCount = repositories.reduce(
    (sum, repo) => sum + repo._count.reviews,
    0,
  );

  const items: RepoListItem[] = repositories.map((repo) => {
    const latest = repo.reviews[0];
    return {
      id: repo.id,
      fullName: repo.fullName,
      enabled: repo.enabled,
      installed: repo.installationId !== null,
      reviewCount: repo._count.reviews,
      latestReview: latest
        ? {
            id: latest.id,
            prNumber: latest.prNumber,
            prTitle: latest.prTitle,
            headSha: latest.headSha,
            status: latest.status,
            issueCount: latest._count.issues,
            createdAt: latest.createdAt.toISOString(),
          }
        : null,
    };
  });

  const installUrl = getInstallUrl();
  const hasInProgressReview = items.some(
    (repo) =>
      repo.latestReview?.status === "PENDING" ||
      repo.latestReview?.status === "PROCESSING",
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <AutoRefresh active={hasInProgressReview} />
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-[var(--ink-primary)]">
            Repositories
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--ink-secondary)]">
            Manage GitHub App installations, toggle automated PR reviews, and
            inspect review ledgers.
          </p>
        </div>

        <a
          href={installUrl ?? undefined}
          aria-disabled={!installUrl}
          title={installUrl ? undefined : "GitHub App URL is not configured"}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] ${
            !installUrl ? "opacity-50 pointer-events-none" : ""
          }`}
        >
          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Connect GitHub App</span>
          <ExternalLink aria-hidden="true" className="h-3 w-3" />
        </a>
      </header>

      {/* Segmented Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
        <div className="bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Repositories</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {connectedCount}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">App Installed</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {installedCount}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Auto-Review Active</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--accent-text)]">
            {activeCount}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-xs text-[var(--ink-muted)]">Reviews / Issues</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {totalReviewsCount}{" "}
            <span className="text-xs font-normal text-[var(--ink-muted)]">
              / {totalIssuesCount}
            </span>
          </p>
        </div>
      </div>

      <RepoList
        repositories={items}
        toggleRepo={toggleRepo}
        installUrl={installUrl}
      />
    </div>
  );
}

export default function ReposPage() {
  return (
    <Suspense fallback={<ReposSkeleton />}>
      <ReposContent />
    </Suspense>
  );
}
