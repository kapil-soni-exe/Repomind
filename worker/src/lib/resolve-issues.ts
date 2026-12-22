import { prisma } from "@repomind/db";
import { createGithubReader } from "../pipeline/read-file";
import { stillPresent } from "../pipeline/track-issues";

const MAX_FILES = 30; // stays below the reader's request limit

export async function resolveOldIssues(args: {
  review: { id: string; repoId: string; prNumber: number; createdAt: Date; headSha: string };
  installationId: number;
  fullName: string;
  signal?: AbortSignal;
}) {
  const { review } = args;

  const previous = await prisma.prReview.findMany({
    where: {
      repoId: review.repoId,
      prNumber: review.prNumber,
      status: "COMPLETED",
      id: { not: review.id },
      createdAt: { lt: review.createdAt },
    },
    select: { id: true },
  });

  const open = await prisma.issue.findMany({
    where: {
      reviewId: { in: previous.map((r) => r.id) },
      status: "OPEN",
      snippet: { not: null },
    },
    select: { id: true, file: true, snippet: true },
  });
  if (open.length === 0) return 0;

  const readFile = await createGithubReader(
    args.installationId, args.fullName, review.headSha, args.signal,
  );
  const files = [...new Set(open.map((i) => i.file))].slice(0, MAX_FILES);
  const resolved: string[] = [];

  for (const file of files) {
    const content = await readFile(file);
    // null can mean deleted or unreadable: leave the issue OPEN rather than guess
    if (content === null) continue;

    for (const issue of open) {
      if (issue.file === file && !stillPresent(issue.snippet!, content)) {
        resolved.push(issue.id);
      }
    }
  }

  await prisma.issue.updateMany({
    where: { id: { in: resolved }, status: "OPEN" },
    data: { status: "RESOLVED", resolvedSha: review.headSha },
  });
  return resolved.length;
}