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

export async function hasReviewBeenPosted(args: {
  reviewId: string;
  installationId: number;
  fullName: string;
  prNumber: number;
  abortSignal?: AbortSignal;
}): Promise<boolean> {
  args.abortSignal?.throwIfAborted();

  const octokit = await getInstallationOctokit(args.installationId);
  const [owner, repo] = args.fullName.split("/");

  if (!owner || !repo) {
    throw new Error(`Invalid repository name: ${args.fullName}`);
  }

  const marker = `<!-- repomind-review-id:${args.reviewId} -->`;

  const existingReviews = await octokit.paginate(
    "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews",
    {
      owner,
      repo,
      pull_number: args.prNumber,
      per_page: 100,
      ...(args.abortSignal ? { request: { signal: args.abortSignal } } : {}),
    },
  );

  return existingReviews.some((review) =>
    review.body?.includes(marker),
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
  abortSignal?: AbortSignal;
  ensureOwnership?: () => Promise<void>;
}) {
  args.abortSignal?.throwIfAborted();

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
      ...(args.abortSignal ? { request: { signal: args.abortSignal } } : {}),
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
      ...(args.abortSignal ? { request: { signal: args.abortSignal } } : {}),
    });

  await args.ensureOwnership?.();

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

    await args.ensureOwnership?.();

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

const SKIP_MARKER = "<!-- repomind-skipped -->";

export async function postSkipNotice(args: {
  installationId: number;
  fullName: string;
  prNumber: number;
  message: string;
  abortSignal?: AbortSignal;
}) {
  args.abortSignal?.throwIfAborted();

  const octokit = await getInstallationOctokit(args.installationId);
  const [owner, repo] = args.fullName.split("/");

  if (!owner || !repo) {
    throw new Error(`Invalid repository name: ${args.fullName}`);
  }

  // Don't repeat the notice on every push to the same PR.
  const comments = await octokit.paginate(
    "GET /repos/{owner}/{repo}/issues/{issue_number}/comments",
    {
      owner,
      repo,
      issue_number: args.prNumber,
      per_page: 100,
      ...(args.abortSignal ? { request: { signal: args.abortSignal } } : {}),
    },
  );

  if (comments.some((c) => c.body?.includes(SKIP_MARKER))) return;

  await octokit.request(
    "POST /repos/{owner}/{repo}/issues/{issue_number}/comments",
    {
      owner,
      repo,
      issue_number: args.prNumber,
      body: `${args.message}\n\n${SKIP_MARKER}`,
      ...(args.abortSignal ? { request: { signal: args.abortSignal } } : {}),
    },
  );
}