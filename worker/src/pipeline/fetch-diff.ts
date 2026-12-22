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

// Returns null when an incremental diff is not safe; the caller then reviews the full PR.
export async function fetchCompareDiff(
  installationId: number,
  fullName: string,
  baseSha: string,
  headSha: string,
  options?: { abortSignal?: AbortSignal },
): Promise<string | null> {
  options?.abortSignal?.throwIfAborted();

  const octokit = await getInstallationOctokit(installationId);
  const [owner, repo] = fullName.split("/");
  const params = {
    owner,
    repo,
    basehead: `${baseSha}...${headSha}`,
    ...(options?.abortSignal ? { request: { signal: options.abortSignal } } : {}),
  };
  const route = "GET /repos/{owner}/{repo}/compare/{basehead}";

  try {
    const { data } = await octokit.request(route, params);
    const hasMerge = data.commits.some((c) => c.parents.length > 1);
    if (data.status !== "ahead" || hasMerge || data.total_commits > data.commits.length) {
      return null;
    }

    const res = await octokit.request(route, {
      ...params,
      headers: { accept: "application/vnd.github.diff" },
    });
    return res.data as unknown as string;
  } catch (err) {
    if ((err as { status?: number }).status === 404) return null;
    throw err;
  }
}
