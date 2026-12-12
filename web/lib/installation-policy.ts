export type InstallationState = "ACTIVE" | "SUSPENDED" | "DELETED";

export interface InstallationBinding {
  id: number;
  userId: string;
  state: InstallationState;
}

export interface RepositoryBinding {
  userId: string;
  installationId: number | null;
}

export function canBindRepositoryToOwner(
  currentUserId: string | null,
  incomingUserId: string,
): boolean {
  return currentUserId === null || currentUserId === incomingUserId;
}

export function isAuthorizedInstallation(
  repository: RepositoryBinding | null,
  installation: InstallationBinding | null,
  expectedInstallationId: number,
): boolean {
  return Boolean(
    repository &&
      installation &&
      repository.installationId === expectedInstallationId &&
      installation.id === expectedInstallationId &&
      repository.userId === installation.userId &&
      installation.state === "ACTIVE",
  );
}

export function shouldApplyInstallationEvent(
  current: { state: InstallationState; githubUpdatedAt: Date | null },
  incomingUpdatedAt: Date,
  nextState?: InstallationState,
): boolean {
  if (current.state === "DELETED") return false;

  const currentTime = current.githubUpdatedAt?.getTime();
  const incomingTime = incomingUpdatedAt.getTime();
  if (!Number.isFinite(incomingTime)) return false;
  if (currentTime === undefined) return true;
  if (incomingTime > currentTime) return true;

  // Equal-time redeliveries are safe only when they repeat the same state.
  return incomingTime === currentTime && (!nextState || nextState === current.state);
}

export async function enqueueIfInstallationAuthorized(
  repository: RepositoryBinding | null,
  installation: InstallationBinding | null,
  expectedInstallationId: number,
  enqueue: () => Promise<void>,
): Promise<boolean> {
  if (!isAuthorizedInstallation(repository, installation, expectedInstallationId)) {
    return false;
  }

  await enqueue();
  return true;
}
