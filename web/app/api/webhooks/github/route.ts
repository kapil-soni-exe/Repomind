import crypto from "node:crypto";
import { Prisma, prisma } from "@repomind/db";
import { z } from "zod";

import { getReviewQueue } from "@/lib/queue";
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
const DAILY_REVIEW_LIMIT = Number(process.env.DAILY_REVIEW_LIMIT) || 20;

function isValidSignature(
  body: string,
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

  const enqueuePromise = getReviewQueue().add(
    "review",
    { reviewId, installationId },
    { jobId: reviewId },
  );

  // Prevent unhandled rejections if the timeout wins and ioredis rejects later.
  enqueuePromise.catch(() => {});

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new Error(`Queue enqueue timed out after ${ENQUEUE_TIMEOUT_MS}ms`),
      );
    }, ENQUEUE_TIMEOUT_MS);
  });

  try {
    await Promise.race([enqueuePromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function POST(request: Request) {
  // 1. Read raw request body
  const body = await request.text();

  // 2. Verify GitHub webhook signature
  const signature = request.headers.get("x-hub-signature-256");

  if (!isValidSignature(body, signature)) {
    return new Response("invalid signature", { status: 401 });
  }

  // 3. Parse JSON safely
  let payload: unknown;

  try {
    payload = JSON.parse(body);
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
      const result = await handleInstallationEvent(event, parsedInstallation.data);
      if (result === "owner-not-linked") {
        return new Response("installation owner not linked yet; retry delivery", {
          status: 503,
        });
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
    installation: { id: number; userId: string; state: "ACTIVE" | "SUSPENDED" | "DELETED" | "UNVERIFIED" } | null;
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

  // 11. Create PENDING review record (idempotent per repo, PR number, head SHA)
  let reviewId: string;
  let isRedeliveryOfPending = false;

  try {
    const t1 = Date.now();

    const review = await prisma.prReview.create({
      data: {
        repoId: repo.id,
        prNumber: pullRequest.number,
        prTitle: pullRequest.title,
        headSha: pullRequest.head.sha,
      },
      select: {
        id: true,
      },
    });

    reviewId = review.id;
    console.log("create ms:", Date.now() - t1);
    console.log("Created PENDING review:", reviewId);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      try {
        const existing = await prisma.prReview.findUnique({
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

        if (!existing || existing.status !== "PENDING") {
          console.log("Duplicate review, skipping");

          return new Response("duplicate", { status: 200 });
        }

        // Preserve idempotency while recovering if an earlier enqueue failed
        // or timed out before Redis persisted this PENDING job.
        reviewId = existing.id;
        isRedeliveryOfPending = true;
      } catch (lookupError) {
        console.error("Failed to inspect existing review:", lookupError);

        return new Response("database error", { status: 500 });
      }
    } else {
      console.error("Failed to create review:", error);

      return new Response("database error", { status: 500 });
    }
  }

  // 11b. Per-user daily cap (only for brand-new reviews, not redeliveries)
  if (!isRedeliveryOfPending) {
    try {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const used = await prisma.prReview.count({
        where: {
          createdAt: { gte: since },
          status: { not: "SKIPPED" },
          repo: { userId: repo.userId },
        },
      });

      if (used > DAILY_REVIEW_LIMIT) {
        await prisma.prReview.update({
          where: { id: reviewId },
          data: {
            status: "SKIPPED",
            errorMessage: "Daily review limit reached",
            completedAt: new Date(),
          },
        });

        console.log("Daily limit reached, skipping review:", reviewId);

        return new Response("daily limit reached", { status: 200 });
      }
    } catch (error) {
      console.error("Daily limit check failed:", error);

      return new Response("database error", { status: 500 });
    }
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
      },
    });
    const enqueued = await enqueueIfInstallationAuthorized(
      currentBinding,
      currentBinding?.installation ?? null,
      installationId,
      () => enqueueReviewJob(reviewId, installationId),
    );
    if (!enqueued) {
      await prisma.prReview.update({
        where: { id: reviewId },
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

    return new Response("queue unavailable", { status: 503 });
  }

  // 13. Successfully accepted webhook
  return new Response(isRedeliveryOfPending ? "duplicate" : "ok", {
    status: 200,
  });
}
