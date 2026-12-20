// Maps any thrown value to a short, user-safe message.
// Full details stay in server logs only; this text is stored in the DB
// and shown on the dashboard.
export function toSafeErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: unknown } | null)?.status;
  const code = (err as { code?: unknown } | null)?.code;

  // Lease/heartbeat problems (our own error messages).
  if (/claim|heartbeat/i.test(message)) {
    return "Review was interrupted because the worker lost its lease.";
  }

  if (name === "AbortError" || name === "TimeoutError") {
    return "A request timed out.";
  }

  // Octokit request errors carry a numeric HTTP status.
  if ((name === "HttpError" || name === "RequestError") && typeof status === "number") {
    return `GitHub API error (HTTP ${status}).`;
  }

  // Prisma errors: class name or a P-code such as P2002.
  if (
    name.startsWith("PrismaClient") ||
    (typeof code === "string" && /^P\d{4}$/.test(code))
  ) {
    return "Database error.";
  }

  // Vercel AI SDK errors (names are prefixed with "AI_" or end with "Error" of known types).
  if (
    name.startsWith("AI_") ||
    name === "APICallError" ||
    name === "NoObjectGeneratedError"
  ) {
    return "The AI model failed to produce a valid review.";
  }

  return "Unexpected error while reviewing this pull request.";
}