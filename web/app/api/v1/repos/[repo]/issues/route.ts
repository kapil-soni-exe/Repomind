import { NextResponse } from "next/server";
import { prisma, Severity } from "@repomind/db";
import { requireApiUser, findOwnedRepo } from "@/lib/v1_auth";
import { parseLimit, parseSince } from "@/lib/v1_params";

const STATUSES = ["open", "resolved", "all"];

export async function GET(
  request: Request,
  { params }: { params: Promise<{ repo: string }> },
) {
  const auth = await requireApiUser(request);
  if ("error" in auth) return auth.error;

  const { repo } = await params;
  const ownedRepo = await findOwnedRepo(auth.userId, repo);
  if (!ownedRepo) {
    return NextResponse.json({ error: "Repository not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);

  const limit = parseLimit(searchParams.get("limit"), 50, 100);
  if (limit === null) {
    return NextResponse.json(
      { error: "limit must be a positive integer" },
      { status: 400 },
    );
  }

  const since = parseSince(searchParams.get("since"));
  if (since === null) {
    return NextResponse.json(
      { error: "since must be a valid ISO date (e.g. 2026-12-01)" },
      { status: 400 },
    );
  }

  const severityParam = searchParams.get("severity")?.toLowerCase();
  const validSeverities = Object.values(Severity) as string[];
  if (severityParam && !validSeverities.includes(severityParam)) {
    return NextResponse.json(
      { error: `severity must be one of: ${validSeverities.join(", ")}` },
      { status: 400 },
    );
  }
  const severity = severityParam as Severity | undefined;

  const status = (searchParams.get("status") ?? "open").toLowerCase();
  if (!STATUSES.includes(status)) {
    return NextResponse.json(
      { error: `status must be one of: ${STATUSES.join(", ")}` },
      { status: 400 },
    );
  }

  const issues = await prisma.issue.findMany({
    where: {
      review: {
        repoId: ownedRepo.id,
        ...(since ? { createdAt: { gte: since } } : {}),
      },
      ...(severity ? { severity } : {}),
      ...(status !== "all" ? { status: status.toUpperCase() } : {}),
    },
    orderBy: { review: { createdAt: "desc" } },
    take: limit,
    select: {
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
      review: { select: { prNumber: true, prTitle: true, createdAt: true } },
    },
  });

  return NextResponse.json({
    // tracked: false means RepoMind cannot tell whether this older issue was fixed
    issues: issues.map(({ snippet, ...issue }) => ({
      ...issue,
      tracked: snippet !== null,
    })),
  });
}