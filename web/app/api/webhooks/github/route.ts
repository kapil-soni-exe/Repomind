import crypto from "node:crypto";
import { prisma, Prisma } from "@repomind/db";
import { reviewQueue } from "@/lib/queue";

function isValidSignature(
  body: string,
  signatureHeader: string | null,
): boolean {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;

  const expected =
    "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

const REVIEW_ACTIONS = ["opened", "reopened", "synchronize"];

export async function POST(request: Request) {
  const body = await request.text();

  if (!isValidSignature(body, request.headers.get("x-hub-signature-256"))) {
    return new Response("invalid signature", { status: 401 });
  }

  const event = request.headers.get("x-github-event");
  const payload = JSON.parse(body);

  const installationId = payload.installation?.id;
  if (!installationId) {
    console.log("no installation id, skipping");
    return new Response("no installation", { status: 200 });
  }

  if (event !== "pull_request" || !REVIEW_ACTIONS.includes(payload.action)) {
    console.log("ignored:", event, payload.action);
    return new Response("ignored", { status: 200 });
  }
  const t0 = Date.now();
  const repo = await prisma.repository.findFirst({
    where: { fullName: payload.repository.full_name, enabled: true },
  });

  console.log("findFirst ms:", Date.now() - t0);

  if (!repo) {
    console.log("repo not connected:", payload.repository.full_name);
    return new Response("repo not connected", { status: 200 });
  }

  try {
    const t1 = Date.now();
    const review = await prisma.prReview.create({
      data: {
        repoId: repo.id,
        prNumber: payload.pull_request.number,
        prTitle: payload.pull_request.title,
        headSha: payload.pull_request.head.sha,
      },
    });
    console.log("create ms:", Date.now() - t1);
    console.log("created PENDING review:", review.id);

    await reviewQueue.add(
      "review",
      { reviewId: review.id, installationId },
      { jobId: review.id },
    );
    console.log("enqueued job:", review.id);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      console.log("duplicate review, skipping");
      return new Response("duplicate", { status: 200 });
    }
    throw error;
  }

  return new Response("ok", { status: 200 });
}
