import type { Issue } from "@repomind/shared";
import { getInstallationOctokit } from "./github-client";

function commentBody(i: Issue) {
  const fix = i.suggestedFix
    ? `\n\n**Suggested fix:** ${i.suggestedFix}`
    : "";

  return `**${i.severity.toUpperCase()}** (${i.category}): ${i.title}\n\n${i.explanation}${fix}`;
}

function buildBody(summary: string, findings: Issue[], marker: string) {
  let body = `## RepoMind review\n\n${summary}`;

  if (findings.length > 0) {
    body +=
      "\n\n### Other findings\n" +
      findings
        .map(
          (i) =>
            `- **${i.severity.toUpperCase()}** \`${i.file}:${i.line}\` ${i.title}: ${i.explanation}`,
        )
        .join("\n");
  }

  return `${body}\n\n${marker}`;
}

function isValidationError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    (err as { status: number }).status === 422
  );
}

export async function postReview(args: {
  reviewId: string;
  installationId: number;
  fullName: string;
  prNumber: number;
  headSha: string;
  summary: string;
  inline: Issue[];
  outside: Issue[];
}) {
  const octokit = await getInstallationOctokit(args.installationId);
  const [owner, repo] = args.fullName.split("/");

  if (!owner || !repo) {
    throw new Error(`Invalid repository name: ${args.fullName}`);
  }

  const marker = `<!-- repomind-review-id:${args.reviewId} -->`;

  // Check whether this review was already posted (e.g. after a retry).
  const existingReviews = await octokit.paginate(
    "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews",
    {
      owner,
      repo,
      pull_number: args.prNumber,
      per_page: 100,
    },
  );

  const alreadyPosted = existingReviews.some(
    (review) => review.body?.includes(marker),
  );

  if (alreadyPosted) {
    console.log("GitHub review already posted, skipping:", args.reviewId);
    return;
  }

  const createReview = (
    body: string,
    comments: { path: string; line: number; side: "RIGHT"; body: string }[],
  ) =>
    octokit.request("POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews", {
      owner,
      repo,
      pull_number: args.prNumber,
      commit_id: args.headSha,
      body,
      event: "COMMENT",
      comments,
    });

  try {
    await createReview(
      buildBody(args.summary, args.outside, marker),
      args.inline.map((i) => ({
        path: i.file,
        line: i.line,
        side: "RIGHT" as const,
        body: commentBody(i),
      })),
    );
  } catch (err) {
    // 422 = GitHub rejected an inline line. Nothing was posted, so a
    // summary-only retry is safe: move every inline finding into the body.
    if (!isValidationError(err) || args.inline.length === 0) {
      throw err;
    }

    console.warn(
      "inline comments rejected (422), posting summary-only:",
      args.reviewId,
    );

    await createReview(
      buildBody(args.summary, [...args.inline, ...args.outside], marker),
      [],
    );
  }
}