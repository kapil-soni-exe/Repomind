import fs from "node:fs";
import { App } from "octokit";

const appId = process.env.GITHUB_APP_ID;
const keyPath = process.env.GITHUB_APP_PRIVATE_KEY_PATH;

if (!appId || !keyPath) {
  throw new Error("GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY_PATH are required");
}

const app = new App({ appId, privateKey: fs.readFileSync(keyPath, "utf8") });

export function getInstallationOctokit(installationId: number) {
  return app.getInstallationOctokit(installationId);
}