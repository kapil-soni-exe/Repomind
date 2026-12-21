import { prisma } from "@repomind/db";

export function findBaseReview(review: {
  id: string;
  repoId: string;
  prNumber: number;
  createdAt: Date;
}) {
  return prisma.prReview.findFirst({
    where: {
      repoId: review.repoId,
      prNumber: review.prNumber,
      status: "COMPLETED",
      id: { not: review.id },
      createdAt: { lt: review.createdAt },
    },
    orderBy: { createdAt: "desc" },
    select: { headSha: true },
  });
}