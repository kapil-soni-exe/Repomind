import type { Issue } from "@repomind/shared";
import { getInstallationOctokit } from "./github-client";

function commentBody(i: Issue) {
  const fix = i.suggestedFix ? `\n\n**Suggested fix:** ${i.suggestedFix}` : "";
  return `**${i.severity.toUpperCase()}** (${i.category}): ${i.title}\n\n${i.explanation}${fix}`;
}

export async function postReview(args: {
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

  let body = `## RepoMind review\n\n${args.summary}`;
  if (args.outside.length > 0) {
    body +=
      "\n\n### Other findings\n" +
      args.outside
        .map((i) => `- **${i.severity.toUpperCase()}** \`${i.file}:${i.line}\` ${i.title}: ${i.explanation}`)
        .join("\n");
  }

  await octokit.request("POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews", {
    owner,
    repo,
    pull_number: args.prNumber,
    commit_id: args.headSha,
    body,
    event: "COMMENT",
    comments: args.inline.map((i) => ({
      path: i.file,
      line: i.line,
      side: "RIGHT",
      body: commentBody(i),
    })),
  });
}