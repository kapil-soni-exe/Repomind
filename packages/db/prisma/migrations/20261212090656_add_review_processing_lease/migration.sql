-- AlterEnum
ALTER TYPE "ReviewStatus" ADD VALUE 'PROCESSING';

-- AlterTable
ALTER TABLE "PrReview" ADD COLUMN     "processingHeartbeatAt" TIMESTAMP(3),
ADD COLUMN     "processingStartedAt" TIMESTAMP(3),
ADD COLUMN     "processingToken" TEXT;
