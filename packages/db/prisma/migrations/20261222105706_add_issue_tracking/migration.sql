-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "resolvedSha" TEXT,
ADD COLUMN     "snippet" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'OPEN';
