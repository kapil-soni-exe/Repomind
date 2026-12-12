import { Prisma, prisma } from "@repomind/db";
import {
  canBindRepositoryToOwner,
  shouldApplyInstallationEvent,
} from "@repomind/shared";

type GhRepo = { id: number; full_name: string };

export interface InstallationPayload {
  action?: string;
  installation?: { id?: number; updated_at?: string };
  sender?: { id?: number };
  repositories?: GhRepo[];
  repositories_added?: GhRepo[];
  repositories_removed?: GhRepo[];
}
type InstallationState = "UNVERIFIED" | "ACTIVE" | "SUSPENDED" | "DELETED";

type InstallationRow = {
  id: number;
  userId: string;
  state: InstallationState;
  githubUpdatedAt: Date | null;
  verifiedAt: Date | null;
};

type AdvanceResult = {
  installation: InstallationRow;
  applied: boolean;
};

const MAX_CAS_ATTEMPTS = 4;

function eventTime(payload: InstallationPayload): Date | null {
  const value = payload.installation?.updated_at;
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function ensureCreatedInstallation(
  installationId: number,
  senderGithubId: string,
  updatedAt: Date,
): Promise<InstallationRow | null | "owner-not-linked"> {
  const user = await prisma.user.findUnique({
    where: { githubId: senderGithubId },
    select: { id: true },
  });

  if (!user) {
    console.warn(
      "installation owner has no RepoMind account; requesting redelivery",
    );
    return "owner-not-linked";
  }

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt += 1) {
    const current = await prisma.githubInstallation.findUnique({
      where: { id: installationId },
    });

    if (!current) {
      try {
        return await prisma.githubInstallation.create({
          data: {
            id: installationId,
            userId: user.id,
            state: "ACTIVE",
            installedByGithubId: senderGithubId,
            verifiedAt: new Date(),
            githubUpdatedAt: updatedAt,
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          continue;
        }
        throw error;
      }
    }

    if (current.userId !== user.id) {
      console.error(
        "Installation ownership conflict; preserving existing owner:",
        installationId,
      );
      return null;
    }

    if (current.state === "DELETED") {
      console.warn(
        "Ignoring redelivery for deleted installation:",
        installationId,
      );
      return null;
    }

    if (!shouldApplyInstallationEvent(current, updatedAt)) {
      console.warn(
        "Ignoring stale installation-created delivery:",
        installationId,
      );
      return null;
    }

    // Legacy row: it becomes ACTIVE only because this signed event's sender
    // maps to the SAME RepoMind user who already owns the row.
    if (current.state === "UNVERIFIED") {
      const verifiedAt = new Date();
      const promoted = await prisma.githubInstallation.updateMany({
        where: {
          id: installationId,
          userId: user.id,
          state: "UNVERIFIED",
          githubUpdatedAt: current.githubUpdatedAt,
        },
        data: {
          state: "ACTIVE",
          installedByGithubId: senderGithubId,
          verifiedAt,
          githubUpdatedAt: updatedAt,
        },
      });
      if (promoted.count === 1) {
        return {
          ...current,
          state: "ACTIVE",
          verifiedAt,
          githubUpdatedAt: updatedAt,
        };
      }
      continue;
    }

    if (current.githubUpdatedAt?.getTime() === updatedAt.getTime()) {
      return current;
    }

    const result = await prisma.githubInstallation.updateMany({
      where: {
        id: installationId,
        userId: user.id,
        state: { not: "DELETED" },
        githubUpdatedAt: current.githubUpdatedAt,
      },
      data: { githubUpdatedAt: updatedAt },
    });

    if (result.count === 1) {
      return { ...current, githubUpdatedAt: updatedAt };
    }
  }

  throw new Error(
    `Could not safely update installation ${installationId} after concurrent changes`,
  );
}

async function advanceInstallation(
  installationId: number,
  updatedAt: Date,
  nextState?: "ACTIVE" | "SUSPENDED" | "DELETED",
): Promise<AdvanceResult | null> {
  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt += 1) {
    const current = await prisma.githubInstallation.findUnique({
      where: { id: installationId },
    });
    if (!current) return null;

    if (current.state === "DELETED") {
      return nextState === "DELETED"
        ? { installation: current, applied: false }
        : null;
    }

    // Unsuspend must never turn an unverified installation into ACTIVE.
    const target: InstallationState | undefined =
      nextState === "ACTIVE" && current.verifiedAt === null
        ? "UNVERIFIED"
        : nextState;

    if (!shouldApplyInstallationEvent(current, updatedAt, target)) {
      return null;
    }

    const sameTimestamp =
      current.githubUpdatedAt?.getTime() === updatedAt.getTime();
    const sameState = !target || target === current.state;
    if (sameTimestamp && sameState) {
      return { installation: current, applied: false };
    }

    const result = await prisma.githubInstallation.updateMany({
      where: {
        id: installationId,
        userId: current.userId,
        state: current.state,
        githubUpdatedAt: current.githubUpdatedAt,
      },
      data: {
        githubUpdatedAt: updatedAt,
        ...(target ? { state: target } : {}),
      },
    });

    if (result.count === 1) {
      return {
        installation: {
          ...current,
          githubUpdatedAt: updatedAt,
          state: target ?? current.state,
        },
        applied: true,
      };
    }
  }

  throw new Error(
    `Could not safely update installation ${installationId} after concurrent changes`,
  );
}

async function addRepos(installation: InstallationRow, repos: GhRepo[]) {
  if (installation.state !== "ACTIVE") return;

  for (const repo of repos) {
    const githubRepoId = String(repo.id);

    // Adopt only a legacy record already owned by this installation's user.
    const legacy = await prisma.repository.findFirst({
      where: {
        userId: installation.userId,
        fullName: repo.full_name,
        githubRepoId: null,
      },
      select: { id: true },
    });

    if (legacy) {
      await prisma.repository.updateMany({
        where: {
          id: legacy.id,
          userId: installation.userId,
          githubRepoId: null,
        },
        data: { githubRepoId },
      });
    }

    const existing = await prisma.repository.findUnique({
      where: { githubRepoId },
      select: { id: true, userId: true },
    });

    if (existing) {
      if (!canBindRepositoryToOwner(existing.userId, installation.userId)) {
        console.error(
          "Repository ownership conflict; preserving existing owner:",
          githubRepoId,
          existing.userId,
          installation.userId,
        );
        continue;
      }

      await prisma.repository.updateMany({
        where: { id: existing.id, userId: installation.userId },
        data: { fullName: repo.full_name, installationId: installation.id },
      });
      continue;
    }

    try {
      await prisma.repository.create({
        data: {
          githubRepoId,
          fullName: repo.full_name,
          installationId: installation.id,
          userId: installation.userId,
          enabled: true,
        },
      });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2002"
      ) {
        throw error;
      }

      // Re-read after a concurrent insert. Never adopt its userId.
      const raced = await prisma.repository.findUnique({
        where: { githubRepoId },
        select: { id: true, userId: true },
      });
      if (!raced || raced.userId !== installation.userId) {
        console.error(
          "Concurrent repository ownership conflict:",
          githubRepoId,
        );
        continue;
      }
      await prisma.repository.updateMany({
        where: { id: raced.id, userId: installation.userId },
        data: { fullName: repo.full_name, installationId: installation.id },
      });
    }
  }
}

async function unlinkRepositories(installationId: number, repos: GhRepo[]) {
  const ids = repos.map((repo) => String(repo.id));
  if (ids.length === 0) return;

  // Scope removals to the installation that emitted them. A delayed removal
  // from an old installation must not unlink a newer binding.
  await prisma.repository.updateMany({
    where: { githubRepoId: { in: ids }, installationId },
    data: { installationId: null },
  });
}

export async function handleInstallationEvent(
  event: string,
  payload: InstallationPayload,
): Promise<"ok" | "owner-not-linked"> {
  const installationId = payload.installation?.id;
  const updatedAt = eventTime(payload);
  if (!installationId || !updatedAt) {
    console.warn("installation event missing ID or updated_at; ignoring");
    return "ok";
  }

  if (event === "installation") {
    if (payload.action === "created") {
      const senderId = payload.sender?.id;
      if (!senderId) return "ok";

      const installation = await ensureCreatedInstallation(
        installationId,
        String(senderId),
        updatedAt,
      );
      if (installation === "owner-not-linked") return installation;
      if (installation)
        await addRepos(installation, payload.repositories ?? []);
      return "ok";
    }

    if (payload.action === "deleted") {
      const result = await advanceInstallation(
        installationId,
        updatedAt,
        "DELETED",
      );
      if (result) {
        await prisma.repository.updateMany({
          where: { installationId },
          data: { installationId: null },
        });
      }
      return "ok";
    }

    if (payload.action === "suspend" || payload.action === "unsuspend") {
      await advanceInstallation(
        installationId,
        updatedAt,
        payload.action === "suspend" ? "SUSPENDED" : "ACTIVE",
      );
      return "ok";
    }

    return "ok";
  }

  if (event !== "installation_repositories") return "ok";

  const result = await advanceInstallation(installationId, updatedAt);
  if (!result) {
    const current = await prisma.githubInstallation.findUnique({
      where: { id: installationId },
      select: { id: true },
    });
    return current ? "ok" : "owner-not-linked";
  }

  if (result.installation.state !== "ACTIVE") return "ok";

  if (payload.action === "added") {
    await addRepos(result.installation, payload.repositories_added ?? []);
  } else if (payload.action === "removed") {
    await unlinkRepositories(
      installationId,
      payload.repositories_removed ?? [],
    );
  }

  return "ok";
}
