import { prisma } from "@repomind/db";
import { NextResponse } from "next/server";
import { authenticateApiKey } from "./api-key";
import { rateLimit } from "./rate-limit";

const IP_LIMIT_PER_MIN = 120;
const USER_LIMIT_PER_MIN = 60;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || "unknown";
}

function tooManyRequests(retryAfter: number) {
  return NextResponse.json(
    { error: "Too many requests" },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

export async function requireApiUser(request: Request) {
  // 1. Limit by IP before authenticating, so clients guessing keys
  //    cannot hammer the database.
  const ipResult = await rateLimit(`ip:${getClientIp(request)}`, IP_LIMIT_PER_MIN);
  if (!ipResult.ok) {
    return { error: tooManyRequests(ipResult.retryAfter) };
  }

  const userId = await authenticateApiKey(request.headers.get("authorization"));
  if (!userId) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  // 2. Limit by user after authenticating, so several people behind one
  //    shared IP do not block each other.
  const userResult = await rateLimit(`user:${userId}`, USER_LIMIT_PER_MIN);
  if (!userResult.ok) {
    return { error: tooManyRequests(userResult.retryAfter) };
  }

  return { userId };
}

// Security N5: ensure the repo belongs to this user (accepts both repo.id and "owner/repo").
export async function findOwnedRepo(userId: string, repoParam: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(repoParam);
  } catch {
    return null;
  }

  return prisma.repository.findFirst({
    where: { userId, OR: [{ id: decoded }, { fullName: decoded }] },
  });
}