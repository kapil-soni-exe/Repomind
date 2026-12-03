export const REVIEW_QUEUE_NAME = "review-pr";
export*from "./review"

export type ReviewJobData = {
  reviewId: string;
  installationId: number;
};