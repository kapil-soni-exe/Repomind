-- CreateEnum
CREATE TYPE "InstallationState" AS ENUM ('UNVERIFIED', 'ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateTable
CREATE TABLE "GithubInstallation" (
    "id" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "state" "InstallationState" NOT NULL DEFAULT 'UNVERIFIED',
    "installedByGithubId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "githubUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GithubInstallation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GithubInstallation_userId_idx" ON "GithubInstallation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GithubInstallation_id_userId_key" ON "GithubInstallation"("id", "userId");

-- AddForeignKey
ALTER TABLE "GithubInstallation" ADD CONSTRAINT "GithubInstallation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repository" ADD CONSTRAINT "Repository_installationId_userId_fkey" FOREIGN KEY ("installationId", "userId") REFERENCES "GithubInstallation"("id", "userId") ON DELETE NO ACTION ON UPDATE CASCADE;
