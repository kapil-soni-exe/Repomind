import net from "node:net";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Node's default 250ms Happy Eyeballs per-address timeout causes false ETIMEDOUT
// on Neon Postgres cold starts or high-latency IPv4/IPv6 dual-stack networks.
if (
  typeof net.setDefaultAutoSelectFamilyAttemptTimeout === "function" &&
  typeof net.getDefaultAutoSelectFamilyAttemptTimeout === "function" &&
  net.getDefaultAutoSelectFamilyAttemptTimeout() < 5000
) {
  net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
}

function normalizeConnectionString(rawUrl?: string): string | undefined {
  if (!rawUrl) return rawUrl;
  try {
    const url = new URL(rawUrl);
    const sslMode = url.searchParams.get("sslmode");
    const useLibpqCompat = url.searchParams.get("uselibpqcompat") === "true";

    // pg-connection-string treats prefer/require/verify-ca as verify-full and emits a
    // security warning unless verify-full (or uselibpqcompat=true) is set explicitly.
    if (
      !useLibpqCompat &&
      (sslMode === "prefer" || sslMode === "require" || sslMode === "verify-ca")
    ) {
      url.searchParams.set("sslmode", "verify-full");
      return url.toString();
    }
  } catch {
    return rawUrl;
  }
  return rawUrl;
}

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: normalizeConnectionString(process.env.DATABASE_URL),
    connectionTimeoutMillis: 15_000,
  });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
