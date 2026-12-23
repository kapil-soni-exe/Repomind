import fs from "node:fs";
import { App } from "octokit";
import { prisma } from "@repomind/db";
import { FixSchema } from "@repomind/shared";

type Result = { ok: boolean; message: string };
const fail = (message: string): Result => ({ ok: false, message });

function getApp() {
  const appId = process.env.GITHUB_APP_ID;
  const inline = process.env.GITHUB_APP_PRIVATE_KEY;
  const path = process.env.GITHUB_APP_PRIVATE_KEY_PATH;
  if (!appId || (!inline && !path)) throw new Error("GitHub App credentials missing");
  const privateKey = inline ? inline.replace(/\\n/g, "\n") : fs.readFileSync(path!, "utf8");
  return new App({ appId, privateKey });
}

const normalize = (s: string) =>
  s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join("\n");

function buildCommitMessage(
  rawMessage: string | undefined,
  file: string,
): { headline: string; body?: string } {
  const defaultHeadline = `RepoMind: apply fix in ${file}`;
  if (!rawMessage) return { headline: defaultHeadline };

  const normalized = rawMessage.replace(/\r\n/g, "\n").trim();
  if (!normalized) return { headline: defaultHeadline };

  const [firstLine, ...restLines] = normalized.split("\n");
  const headline = (firstLine.trim() || defaultHeadline).slice(0, 200);
  const body = restLines.join("\n").trim().slice(0, 2000);

  return body ? { headline, body } : { headline };
}

export async function applyFix(
  userId: string,
  repoId: string,
  reviewId: string,
  issueId: string,
  commitMessage?: string,
): Promise<Result> {
  const review = await prisma.prReview.findFirst({
    where: { id: reviewId, repoId, repo: { userId } },
    select: {
      headSha: true,
      prNumber: true,
      repo: {
        select: {
          fullName: true, enabled: true, installationId: true,
          installation: { select: { state: true } },
        },
      },
    },
  });
  const issue = review && (await prisma.issue.findFirst({ where: { id: issueId, reviewId } }));
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { githubId: true } });
  if (!review || !issue || !user) return fail("Not found");

  const { repo } = review;
  if (!repo.enabled || !repo.installationId || repo.installation?.state !== "ACTIVE") {
    return fail("Repository is not connected");
  }
  const parsed = FixSchema.safeParse(issue.fix);
  if (!parsed.success || !issue.snippet || issue.status !== "OPEN") return fail("No applicable fix");
  if (issue.file.startsWith(".github/")) return fail("Workflow files cannot be changed");
  const { startLine, endLine, replacement } = parsed.data;

  const octokit = await getApp().getInstallationOctokit(repo.installationId);
  const [owner, name] = repo.fullName.split("/");

  // the logged-in user must have write access on GitHub right now
  const { data: ghUser } = await octokit.request("GET /user/{account_id}", {
    account_id: Number(user.githubId),
  });
  const { data: access } = await octokit.request(
    "GET /repos/{owner}/{repo}/collaborators/{username}/permission",
    { owner, repo: name, username: ghUser.login },
  );
  if (!["admin", "write"].includes(access.permission)) return fail("You need write access");

  const { data: pr } = await octokit.request("GET /repos/{owner}/{repo}/pulls/{pull_number}", {
    owner, repo: name, pull_number: review.prNumber,
  });
  if (pr.state !== "open") return fail("PR is not open");
  if (pr.head.repo?.full_name !== pr.base.repo.full_name) return fail("Fork PRs are not supported");
  if (pr.head.sha !== review.headSha) return fail("Outdated: the PR has newer commits");

  // one click wins; a claim older than 2 minutes can be retried
  const claim = await prisma.issue.updateMany({
    where: {
      id: issue.id,
      fixCommitSha: null,
      OR: [{ fixClaimedAt: null }, { fixClaimedAt: { lt: new Date(Date.now() - 120_000) } }],
    },
    data: { fixClaimedAt: new Date() },
  });
  if (claim.count !== 1) return fail("This fix is already applied or in progress");

  try {
    const file = await octokit.request("GET /repos/{owner}/{repo}/contents/{path}", {
      owner, repo: name, path: issue.file, ref: review.headSha, mediaType: { format: "raw" },
    });
    const content = file.data as unknown as string;
    const eol = content.includes("\r\n") ? "\r\n" : "\n";
    const lines = content.split(/\r?\n/);

    if (normalize(lines.slice(startLine - 1, endLine).join("\n")) !== issue.snippet) {
      throw new Error("The code no longer matches the flagged lines");
    }
    lines.splice(startLine - 1, endLine - startLine + 1,
      ...(replacement === "" ? [] : replacement.split(/\r?\n/)));

    // GitHub rejects this commit if the branch moved after expectedHeadOid
    const result = await octokit.graphql<{ createCommitOnBranch: { commit: { oid: string } } }>(
      `mutation($input: CreateCommitOnBranchInput!) {
        createCommitOnBranch(input: $input) { commit { oid } }
      }`,
      {
        input: {
          branch: { repositoryNameWithOwner: repo.fullName, branchName: pr.head.ref },
          expectedHeadOid: review.headSha,
          message: buildCommitMessage(commitMessage, issue.file),
          fileChanges: {
            additions: [{ path: issue.file, contents: Buffer.from(lines.join(eol)).toString("base64") }],
          },
        },
      },
    );

    await prisma.issue.update({
      where: { id: issue.id },
      data: { fixCommitSha: result.createCommitOnBranch.commit.oid },
    });
    return { ok: true, message: "Fix committed" };
  } catch (error) {
    console.error("applyFix failed:", issue.id, error);
    await prisma.issue.updateMany({
      where: { id: issue.id, fixCommitSha: null },
      data: { fixClaimedAt: null },
    });
    return fail("Could not commit the fix. Check the app permission and try again.");
  }
}