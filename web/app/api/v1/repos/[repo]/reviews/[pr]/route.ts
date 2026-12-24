import { NextResponse } from "next/server";
import { prisma } from "@repomind/db";
import { requireApiUser, findOwnedRepo } from "@/lib/v1_auth";
import { parsePositiveInt } from "@/lib/v1_params";

const issueSelect = {
  id: true,
  file: true,
  line: true,
  severity: true,
  category: true,
  title: true,
  explanation: true,
  suggestedFix: true,
  status: true,
  resolvedSha: true,
  fix: true,
  fixCommitSha: true,
  snippet: true,
} as const;

// tracked: false means RepoMind cannot tell whether this issue was fixed
function toPublic<T extends { snippet: string | null }>({ snippet, ...issue }: T) {
  return { ...issue, tracked: snippet !== null };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ repo: string; pr: string }> },
) {
  const auth = await requireApiUser(request);
  if ("error" in auth) return auth.error;

  const { repo, pr } = await params;

  const prNumber = parsePositiveInt(pr);
  if (prNumber === null) {
    return NextResponse.json(
      { error: "pr must be a positive integer" },
      { status: 400 },
    );
  }

  const ownedRepo = await findOwnedRepo(auth.userId, repo);
  if (!ownedRepo) {
    return NextResponse.json({ error: "Repository not found" }, { status: 404 });
  }

  const review = await prisma.prReview.findFirst({
    where: { repoId: ownedRepo.id, prNumber },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      prNumber: true,
      prTitle: true,
      headSha: true,
      status: true,
      summary: true,
      model: true,
      tokensIn: true,
      tokensOut: true,
      latencyMs: true,
      costUsd: true,
      errorMessage: true,
      createdAt: true,
      completedAt: true,
      issues: { select: issueSelect },
    },
  });

  if (!review) {
    return NextResponse.json({ error: "Review not found" }, { status: 404 });
  }

  // An incremental review only holds new findings, so add what is still open from earlier ones.
  const earlier = await prisma.issue.findMany({
    where: {
      status: "OPEN",
      reviewId: { not: review.id },
      review: { repoId: ownedRepo.id, prNumber },
    },
    orderBy: { review: { createdAt: "desc" } },
    take: 50,
    select: issueSelect,
  });

  return NextResponse.json({
    review: { ...review, issues: review.issues.map(toPublic) },
    openFromEarlierReviews: earlier.map(toPublic),
  });
}