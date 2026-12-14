import fs from "node:fs";
import { App } from "octokit";

const appId = process.env.GITHUB_APP_ID;
const keyPath = process.env.GITHUB_APP_PRIVATE_KEY_PATH;
const keyInline = process.env.GITHUB_APP_PRIVATE_KEY;

if (!appId || (!keyInline && !keyPath)) {
  throw new Error(
    "GITHUB_APP_ID and a private key (GITHUB_APP_PRIVATE_KEY or GITHUB_APP_PRIVATE_KEY_PATH) are required",
  );
}

const privateKey = keyInline
  ? keyInline.replace(/\\n/g, "\n")
  : fs.readFileSync(keyPath!, "utf8");

const app = new App({ appId, privateKey });

export function getInstallationOctokit(installationId: number) {
  return app.getInstallationOctokit(installationId);
}