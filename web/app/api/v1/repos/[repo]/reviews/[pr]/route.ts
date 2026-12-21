import { NextResponse } from "next/server";
import { prisma } from "@repomind/db";
import { requireApiUser, findOwnedRepo } from "@/lib/v1_auth";
import { parsePositiveInt } from "@/lib/v1_params";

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
      issues: {
        select: {
          id: true,
          file: true,
          line: true,
          severity: true,
          category: true,
          title: true,
          explanation: true,
          suggestedFix: true,
        },
      },
    },
  });

  if (!review) {
    return NextResponse.json({ error: "Review not found" }, { status: 404 });
  }

  return NextResponse.json({ review });
}