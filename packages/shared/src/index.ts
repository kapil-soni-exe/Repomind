export const REVIEW_QUEUE_NAME = "review-pr";

export type ReviewJobData = {
  reviewId: string;
  installationId: number;
};

export { IssueSchema, ReviewResultSchema } from "./review";
export type { Issue, ReviewResult } from "./review";