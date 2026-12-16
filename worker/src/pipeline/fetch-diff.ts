import { getInstallationOctokit } from "./github-client";

export async function fetchPrDiff(
  installationId: number,
  fullName: string,
  prNumber: number,
  options?: { abortSignal?: AbortSignal },
): Promise<string> {
  options?.abortSignal?.throwIfAborted();

  const octokit = await getInstallationOctokit(installationId);
  const [owner, repo] = fullName.split("/");

  const res = await octokit.request(
    "GET /repos/{owner}/{repo}/pulls/{pull_number}",
    {
      owner,
      repo,
      pull_number: prNumber,
      headers: { accept: "application/vnd.github.diff" },
      ...(options?.abortSignal
        ? { request: { signal: options.abortSignal } }
        : {}),
    },
  );

  return res.data as unknown as string;
}
