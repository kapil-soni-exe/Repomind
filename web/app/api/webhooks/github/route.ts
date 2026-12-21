import crypto from "node:crypto";
import { prisma } from "@repomind/db";
import { z } from "zod";
import { after } from "next/server";
import { wakeWorker } from "@/lib/wake-worker";

import { getReviewQueue } from "@/lib/queue";
import { rateLimit } from "@/lib/rate-limit";
import { handleInstallationEvent } from "@/lib/github-installation";
import {
  enqueueIfInstallationAuthorized,
  isAuthorizedInstallation,
} from "@repomind/shared";

const REVIEW_ACTIONS = new Set([
  "opened",
  "reopened",
  "synchronize",
  "ready_for_review",
]);
const ENQUEUE_TIMEOUT_MS = 5_000;
const DEFAULT_DAILY_REVIEW_LIMIT = 20;
const MAX_FAILED_RETRIES = 3;
const MAX_BODY_BYTES = 1_000_000;
const WEBHOOK_IP_LIMIT_PER_MIN = 300;

function getDailyReviewLimit(): number {
  const raw = process.env.DAILY_REVIEW_LIMIT;
  if (raw === undefined || raw.trim() === "") {
    return DEFAULT_DAILY_REVIEW_LIMIT;
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(
      `Invalid DAILY_REVIEW_LIMIT: ${JSON.stringify(raw)} (expected a non-negative integer)`,
    );
  }

  return parsed;
}

function getClientIp(request: Request): string {
  const vercelIp = request.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (vercelIp) return vercelIp;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  return forwarded || "unknown";
}

type BodyReadResult =
  | { ok: true; body: Buffer }
  | { ok: false; reason: "too_large" | "read_error" };

async function readBodyWithLimit(
  request: Request,
  maxBytes: number,
): Promise<BodyReadResult> {
  if (!request.body) {
    return { ok: true, body: Buffer.alloc(0) };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value || value.byteLength === 0) {
        continue;
      }

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel errors on closed streams.
        }
        return { ok: false, reason: "too_large" };
      }

      chunks.push(value);
    }

    return { ok: true, body: Buffer.concat(chunks, totalBytes) };
  } catch (error) {
    console.error("Failed to read webhook request stream:", error);
    try {
      await reader.cancel();
    } catch {
      // Ignore cancel errors on errored streams.
    }
    return { ok: false, reason: "read_error" };
  } finally {
    reader.releaseLock();
  }
}

function isValidSignature(
  body: Buffer,
  signatureHeader: string | null,
): boolean {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;

  if (!secret || !signatureHeader) {
    return false;
  }

  const expected =
    "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

  const receivedBuffer = Buffer.from(signatureHeader);
  const expectedBuffer = Buffer.from(expected);

  if (receivedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

const InstallationRepoSchema = z.object({
  id: z.number().int().positive(),
  full_name: z.string().min(1),
});

const InstallationWebhookSchema = z.object({
  action: z.string().optional(),
  installation: z.object({
    id: z.number().int().positive(),
    updated_at: z.string().datetime({ offset: true }),
  }),
  sender: z
    .object({
      id: z.number().int().positive().optional(),
    })
    .optional(),
  repositories: z.array(InstallationRepoSchema).optional(),
  repositories_added: z.array(InstallationRepoSchema).optional(),
  repositories_removed: z.array(InstallationRepoSchema).optional(),
});

const PullRequestActionSchema = z.object({
  action: z.string().min(1),
});

const PullRequestWebhookSchema = z.object({
  action: z.enum(["opened", "reopened", "synchronize", "ready_for_review"]),

  installation: z.object({
    id: z.number().int().positive(),
  }),

  repository: z.object({
    id: z.number().int().positive(),
    full_name: z.string().min(1),
  }),

  pull_request: z.object({
    number: z.number().int().positive(),
    title: z.string(),
    draft: z.boolean().default(false),

    head: z.object({
      sha: z.string().min(1),
    }),

    user: z
      .object({
        type: z.string(),
      })
      .nullable()
      .optional(),
  }),
});

async function enqueueReviewJob(
  reviewId: string,
  installationId: number,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const work = (async () => {
    const queue = getReviewQueue();

    // A finished job with the same id would make add() a silent no-op.
    const existingJob = await queue.getJob(reviewId);
    if (existingJob) {
      const state = await existingJob.getState();
      if (state === "failed" || state === "completed") {
        await existingJob.remove();
      }
    }

    await queue.add(
      "review",
      { reviewId, installationId },
      { jobId: reviewId },
    );
  })();

  // Prevent unhandled rejections if the timeout wins and Redis rejects later.
  work.catch(() => {});

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new Error(`Queue enqueue timed out after ${ENQUEUE_TIMEOUT_MS}ms`),
      );
    }, ENQUEUE_TIMEOUT_MS);
  });

  try {
    await Promise.race([work, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function POST(request: Request) {
  // 0. Rate limit incoming webhook requests by IP before reading the body.
  const limit = await rateLimit(
    `webhook:ip:${getClientIp(request)}`,
    WEBHOOK_IP_LIMIT_PER_MIN,
  );
  if (!limit.ok) {
    return new Response("too many requests", {
      status: 429,
      headers: { "Retry-After": String(limit.retryAfter) },
    });
  }

  // 1. Read raw request body incrementally and enforce byte cap on the wire.
  const bodyResult = await readBodyWithLimit(request, MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    if (bodyResult.reason === "too_large") {
      return new Response("payload too large", { status: 413 });
    }
    return new Response("invalid request body", { status: 400 });
  }

  const rawBody = bodyResult.body;

  // 2. Verify GitHub webhook signature against exact raw bytes.
  const signature = request.headers.get("x-hub-signature-256");

  if (!isValidSignature(rawBody, signature)) {
    return new Response("invalid signature", { status: 401 });
  }

  // 3. Parse JSON safely
  let payload: unknown;

  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    console.error("Invalid webhook JSON");

    return new Response("invalid JSON", { status: 400 });
  }

  const event = request.headers.get("x-github-event");

  // 4. Handle installation events separately
  if (event === "installation" || event === "installation_repositories") {
    const parsedInstallation = InstallationWebhookSchema.safeParse(payload);

    if (!parsedInstallation.success) {
      console.error(
        "Invalid installation webhook payload:",
        parsedInstallation.error.issues,
      );

      return new Response("invalid payload", { status: 400 });
    }

    try {
      const result = await handleInstallationEvent(
        event,
        parsedInstallation.data,
      );
      if (result === "owner-not-linked") {
        return new Response(
          "installation owner not linked yet; retry delivery",
          {
            status: 503,
          },
        );
      }
    } catch (error) {
      console.error("Failed to process installation webhook:", error);

      return new Response("database error", { status: 500 });
    }

    return new Response("ok", { status: 200 });
  }

  // 5. Ignore unrelated GitHub events
  if (event !== "pull_request") {
    return new Response("ignored", { status: 200 });
  }

  // 6. Ignore unsupported PR actions cleanly before strict PR payload validation
  const parsedAction = PullRequestActionSchema.safeParse(payload);

  if (!parsedAction.success) {
    console.error(
      "Invalid pull request webhook action:",
      parsedAction.error.issues,
    );

    return new Response("invalid payload", { status: 400 });
  }

  if (!REVIEW_ACTIONS.has(parsedAction.data.action)) {
    return new Response("ignored", { status: 200 });
  }

  // 7. Validate supported pull request payload
  const parsed = PullRequestWebhookSchema.safeParse(payload);

  if (!parsed.success) {
    console.error("Invalid pull request webhook payload:", parsed.error.issues);

    return new Response("invalid payload", { status: 400 });
  }

  const {
    installation,
    repository,
    pull_request: pullRequest,
    action,
  } = parsed.data;

  const installationId = installation.id;

  // 8. Skip draft PRs
  if (pullRequest.draft) {
    console.log("Skipping draft PR:", pullRequest.number);

    return new Response("draft PR skipped", { status: 200 });
  }

  // 9. Skip bot-created PRs
  if (pullRequest.user?.type === "Bot") {
    console.log("Skipping bot PR:", pullRequest.number);

    return new Response("bot PR skipped", { status: 200 });
  }

  console.log(
    `Processing PR #${pullRequest.number} (${action}) in ${repository.full_name}`,
  );

  // 10. Find connected repository and sync full name
  let repo: {
    id: string;
    fullName: string;
    userId: string;
    installationId: number | null;
    installation: {
      id: number;
      userId: string;
      state: "ACTIVE" | "SUSPENDED" | "DELETED" | "UNVERIFIED";
    } | null;
  } | null;

  try {
    const t0 = Date.now();

    repo = await prisma.repository.findFirst({
      where: {
        githubRepoId: String(repository.id),
        enabled: true,
        installationId,
        installation: { is: { state: "ACTIVE" } },
      },
      select: {
        id: true,
        fullName: true,
        userId: true,
        installationId: true,
        installation: { select: { id: true, userId: true, state: true } },
      },
    });

    console.log("findFirst ms:", Date.now() - t0);

    if (
      !repo ||
      !isAuthorizedInstallation(repo, repo.installation, installationId)
    ) {
      console.log("Repository not connected:", repository.full_name);

      return new Response("repo not connected", { status: 200 });
    }

    if (repo.fullName !== repository.full_name) {
      await prisma.repository.update({
        where: { id: repo.id },
        data: {
          fullName: repository.full_name,
        },
      });
    }
  } catch (error) {
    console.error("Database lookup/sync failed for repository:", error);

    return new Response("database error", { status: 500 });
  }

  // 11. Atomically enforce per-user daily cap and create/recover review record.
  let dailyReviewLimit: number;

  try {
    dailyReviewLimit = getDailyReviewLimit();
  } catch (error) {
    console.error("Invalid DAILY_REVIEW_LIMIT configuration:", error);

    return new Response("configuration error", { status: 500 });
  }

  let reviewId: string;
  let isRedeliveryOfPending = false;

  try {
    const t1 = Date.now();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const outcome = await prisma.$transaction(
      async (tx) => {
        // Serialize concurrent review creations for the same user so parallel
        // webhooks near the daily limit cannot both pass the count check.
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${repo.userId} FOR UPDATE`;

        const existing = await tx.prReview.findUnique({
          where: {
            repoId_prNumber_headSha: {
              repoId: repo.id,
              prNumber: pullRequest.number,
              headSha: pullRequest.head.sha,
            },
          },
          select: {
            id: true,
            status: true,
          },
        });

        if (existing) {
          if (existing.status === "FAILED") {
            const retry = await tx.prReview.updateMany({
              where: {
                id: existing.id,
                status: "FAILED",
                recoveryCount: { lt: MAX_FAILED_RETRIES },
              },
              data: {
                status: "PENDING",
                errorMessage: null,
                completedAt: null,
                processingToken: null,
                processingStartedAt: null,
                processingHeartbeatAt: null,
                recoveryCount: { increment: 1 },
              },
            });

            if (retry.count !== 1) {
              return { kind: "duplicate" as const, reason: "failed-limit" };
            }

            return {
              kind: "proceed" as const,
              reviewId: existing.id,
              isRedeliveryOfPending: true,
              reactivatedFailed: true,
            };
          }

          if (existing.status === "PENDING") {
            return {
              kind: "proceed" as const,
              reviewId: existing.id,
              isRedeliveryOfPending: true,
              reactivatedFailed: false,
            };
          }

          return { kind: "duplicate" as const, reason: "already-handled" };
        }

        const used = await tx.prReview.count({
          where: {
            createdAt: { gte: since },
            status: { not: "SKIPPED" },
            repo: { userId: repo.userId },
          },
        });

        if (used >= dailyReviewLimit) {
          const skipped = await tx.prReview.create({
            data: {
              repoId: repo.id,
              prNumber: pullRequest.number,
              prTitle: pullRequest.title,
              headSha: pullRequest.head.sha,
              status: "SKIPPED",
              errorMessage: "Daily review limit reached",
              completedAt: new Date(),
            },
            select: { id: true },
          });

          return { kind: "daily_limit" as const, reviewId: skipped.id };
        }

        const created = await tx.prReview.create({
          data: {
            repoId: repo.id,
            prNumber: pullRequest.number,
            prTitle: pullRequest.title,
            headSha: pullRequest.head.sha,
          },
          select: { id: true },
        });

        return {
          kind: "proceed" as const,
          reviewId: created.id,
          isRedeliveryOfPending: false,
          reactivatedFailed: false,
        };
      },
      { maxWait: 10_000, timeout: 15_000 },
    );

    if (outcome.kind === "duplicate") {
      console.log(
        outcome.reason === "failed-limit"
          ? "Failed review not reactivated (already recovered or retry limit reached)"
          : "Duplicate review, skipping",
      );

      return new Response("duplicate", { status: 200 });
    }

    if (outcome.kind === "daily_limit") {
      console.log("Daily limit reached, skipping review:", outcome.reviewId);

      return new Response("daily limit reached", { status: 200 });
    }

    reviewId = outcome.reviewId;
    isRedeliveryOfPending = outcome.isRedeliveryOfPending;

    if (!outcome.isRedeliveryOfPending) {
      console.log("create ms:", Date.now() - t1);
      console.log("Created PENDING review:", reviewId);
    } else if (outcome.reactivatedFailed) {
      console.log("Reactivated FAILED review:", reviewId);
    }
  } catch (error) {
    console.error("Failed to create or enforce quota for review:", error);

    return new Response("database error", { status: 500 });
  }

  // 12. Add review job to BullMQ (never delete the PENDING row on enqueue failure
  //     because Redis may have accepted the job despite a client timeout).
  try {
    // Recheck immediately before enqueueing: the installation may have been
    // removed, suspended, or rebound after the initial lookup.
    const currentBinding = await prisma.repository.findUnique({
      where: { id: repo.id },
      select: {
        userId: true,
        installationId: true,
        installation: { select: { id: true, userId: true, state: true } },
        reviews: {
          where: { id: reviewId },
          select: { status: true },
          take: 1,
        },
      },
    });
    if (currentBinding && currentBinding.reviews[0]?.status !== "PENDING") {
      return new Response("duplicate", { status: 200 });
    }
    const enqueued = await enqueueIfInstallationAuthorized(
      currentBinding,
      currentBinding?.installation ?? null,
      installationId,
      () => enqueueReviewJob(reviewId, installationId),
    );
    if (!enqueued) {
      await prisma.prReview.updateMany({
        where: { id: reviewId, status: "PENDING" },
        data: {
          status: "SKIPPED",
          errorMessage: "GitHub App installation changed before enqueue",
          completedAt: new Date(),
        },
      });
      return new Response("installation changed", { status: 200 });
    }

    console.log(
      isRedeliveryOfPending
        ? "Re-verified/enqueued PENDING review job:"
        : "Enqueued review job:",
      reviewId,
    );
  } catch (error) {
    console.error("Failed to enqueue review job:", reviewId, error);

    // The PENDING row exists, so the worker's recovery sweep can pick it up
    // once it is awake. Wake it even though the enqueue failed.
    after(() => wakeWorker());

    return new Response("queue unavailable", { status: 503 });
  }

  // 13. Successfully accepted webhook
  return new Response(isRedeliveryOfPending ? "duplicate" : "ok", {
    status: 200,
  });
}
