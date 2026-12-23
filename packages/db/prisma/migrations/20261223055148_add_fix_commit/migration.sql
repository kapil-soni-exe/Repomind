-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "fixClaimedAt" TIMESTAMP(3),
ADD COLUMN     "fixCommitSha" TEXT;
