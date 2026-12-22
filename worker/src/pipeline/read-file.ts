import { getInstallationOctokit } from "./github-client";
import type { ReadFile } from "./build-context";

const MAX_REQUESTS = 40;

export async function createGithubReader(
  installationId: number,
  fullName: string,
  ref: string,
  signal?: AbortSignal,
): Promise<ReadFile> {
  const octokit = await getInstallationOctokit(installationId);
  const [owner, repo] = fullName.split("/");
  let requests = 0;

  return async (path) => {
    signal?.throwIfAborted();
    if (++requests > MAX_REQUESTS) return null;

    try {
      const res = await octokit.request("GET /repos/{owner}/{repo}/contents/{path}", {
        owner,
        repo,
        path,
        ref,
        mediaType: { format: "raw" },
        request: { signal },
      });
      return typeof res.data === "string" ? res.data : null;
    } catch (err) {
      if ((err as { status?: number }).status === 404) return null;
      throw err;
    }
  };
}