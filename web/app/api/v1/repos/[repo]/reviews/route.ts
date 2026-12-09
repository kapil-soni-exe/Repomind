import { findOwnedRepo, requireApiUser } from "@/lib/v1_auth";
import { parseLimit } from "@/lib/v1_params";
import { prisma } from "@repomind/db";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ repo: string }> },
) {
  const auth = await requireApiUser(request);
  if ("error" in auth) return auth.error;

  const { repo } = await params;
  const ownedRepo = await findOwnedRepo(auth.userId, repo);
  if (!ownedRepo) {
    return NextResponse.json(
      { error: "Repository not found" },
      { status: 404 },
    );
  }

  const { searchParams } = new URL(request.url);
  const limit = parseLimit(searchParams.get('limit'),5,20)
   if (limit === null) {
    return NextResponse.json(
      { error: "limit must be a positive integer" },
      { status: 400 },
    );
  }
  const reviews = await prisma.prReview.findMany({
    where: { repoId: ownedRepo.id },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      prNumber: true,
      prTitle: true,
      status: true,
      summary: true,
      createdAt: true,
      _count: { select: { issues: true } },
    },
  });

  return NextResponse.json({ reviews });
}
