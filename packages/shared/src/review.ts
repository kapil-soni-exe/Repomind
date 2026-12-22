import { z } from "zod";


export const FixSchema = z.object({
  startLine: z.int().positive(),
  endLine: z.int().positive(),
  replacement: z.string(),
});

export const IssueSchema = z.object({
  file: z.string().min(1),
  line: z.int().positive(),
  severity: z.enum(["critical", "high", "medium", "low"]),
  category: z.enum(["security", "bug", "performance", "style"]),
  title: z.string().min(1),
  explanation: z.string().min(1),
  suggestedFix: z.string().optional(),
  fix: FixSchema.optional(),
});

export const ReviewResultSchema = z.object({
  summary: z.string(),
  issues: z.array(IssueSchema),
});

export type Issue = z.infer<typeof IssueSchema>;
export type ReviewResult = z.infer<typeof ReviewResultSchema>;