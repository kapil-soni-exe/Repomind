import { Suspense } from "react";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@repomind/db";
import { createApiKeyForUser } from "@/lib/api-key";
import { auth } from "@/lib/auth";
import {
  ApiKeysClient,
  type ApiKeyRow,
} from "@/components/settings/ApiKeysClient";

async function generateKeyAction(name: string) {
  "use server";

  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  const trimmedName = name.trim();
  const { rawKey, prefix } = await createApiKeyForUser(
    session.user.id,
    trimmedName.length > 0 ? trimmedName : "MCP Key",
  );

  revalidatePath("/settings/api-keys");
  return { rawKey, prefix };
}

async function revokeKeyAction(keyId: string) {
  "use server";

  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  if (typeof keyId !== "string" || keyId.length === 0) {
    return;
  }

  await prisma.apiKey.updateMany({
    where: {
      id: keyId,
      userId: session.user.id,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  revalidatePath("/settings/api-keys");
}

function ApiKeysSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-2">
        <div className="h-7 w-32 rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded-[var(--radius-sm)] bg-[var(--bg-recessed)] animate-pulse" />
      </div>
      <div className="h-20 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
      <div className="h-56 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
    </div>
  );
}

async function ApiKeysContent() {
  await connection();
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  const keys = await prisma.apiKey.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      prefix: true,
      createdAt: true,
      lastUsedAt: true,
      revokedAt: true,
    },
  });

  const rows: ApiKeyRow[] = keys.map((k) => ({
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    createdAt: k.createdAt.toISOString(),
    lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
    revokedAt: k.revokedAt ? k.revokedAt.toISOString() : null,
  }));

  return (
    <ApiKeysClient
      keys={rows}
      generateKeyAction={generateKeyAction}
      revokeKeyAction={revokeKeyAction}
    />
  );
}

export default function ApiKeysPage() {
  return (
    <Suspense fallback={<ApiKeysSkeleton />}>
      <ApiKeysContent />
    </Suspense>
  );
}
