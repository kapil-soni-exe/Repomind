import crypto from "node:crypto";
import { prisma } from "@repomind/db";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export async function createApiKeyForUser(userId: string, name = "MCP Key") {
  const randomPart = crypto.randomBytes(24).toString("hex");
  const rawKey = `rm_${randomPart}`;
  const keyHash = hashApiKey(rawKey);
  const prefix = rawKey.slice(0, 8); //"rm_a1b2c"

  const record = await prisma.apiKey.create({
    data: {
      userId,
      name,
      keyHash,
      prefix,
    },
  });
  return { id: record.id, prefix: record.prefix, rawKey };
}

export async function authenticateApiKey(
  authHeader: string | null,
): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const rawKey = authHeader.slice("Bearer ".length).trim();
  if (!rawKey.startsWith("rm_")) {
    return null;
  }

  const keyHash = hashApiKey(rawKey);
  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    select: { id: true, userId: true, revokedAt: true, lastUsedAt: true },
  });
  if (!apiKey || apiKey.revokedAt) {
    return null;
  }

  const now = Date.now();
  if (!apiKey.lastUsedAt || now - apiKey.lastUsedAt.getTime() > 60_000) {
    await prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date(now) },
    });
  }

  return apiKey.userId;
}
