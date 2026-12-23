export const REVIEW_QUEUE_NAME = "review-pr";
export * from "./installation";


export type ReviewJobData = {
  reviewId: string;
  installationId: number;
};

export { FixSchema, IssueSchema, ReviewResultSchema } from "./review";
export type { Issue, ReviewResult } from "./review";
