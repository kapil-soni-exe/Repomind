import { getInstallationOctokit } from "./github-client";

export async function fetchPrDiff(
  installationId: number,
  fullName: string,
  prNumber: number,
): Promise<string> {
  const octokit = await getInstallationOctokit(installationId);
  const [owner, repo] = fullName.split("/");

  const res = await octokit.request(
    "GET /repos/{owner}/{repo}/pulls/{pull_number}",
    {
      owner,
      repo,
      pull_number: prNumber,
      headers: { accept: "application/vnd.github.diff" },
    },
  );

  return res.data as unknown as string;
}
