import fs from "node:fs";
import { App } from "octokit";

const appId = process.env.GITHUB_APP_ID;
const keyPath = process.env.GITHUB_APP_PRIVATE_KEY_PATH;

if (!appId || !keyPath) {
  throw new Error("GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY_PATH are required");
}

const app = new App({
  appId,
  privateKey: fs.readFileSync(keyPath, "utf8"),
});

export async function fetchPrDiff(
  installationId: number,
  fullName: string,
  prNumber: number,
): Promise<string> {
  const octokit = await app.getInstallationOctokit(installationId);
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
