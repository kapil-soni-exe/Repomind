import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { apiGet } from "./api-client";

const server = new McpServer({
  name: "repomind",
  version: "1.0.0",
});

// Every tool goes through this helper:
// - compact JSON (no indent) so we do not waste the assistant's context
// - an API failure becomes a clear tool error instead of a crash
async function run(fn: () => Promise<unknown>) {
  try {
    const data = await fn();
    return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: "text" as const, text: `RepoMind API error: ${message}` }],
    };
  }
}

// Tool 1: list_repositories
server.tool(
  "list_repositories",
  "List all repositories enabled for RepoMind code reviews",
  {},
  async () => run(() => apiGet("/api/v1/repos")),
);

// Tool 2: get_recent_reviews
server.tool(
  "get_recent_reviews",
  "Get recent pull request reviews for a repository",
  {
    repo: z.string().describe("Repository ID or full name (e.g. owner/repo)"),
    limit: z.number().int().min(1).max(20).optional().default(5),
  },
  async ({ repo, limit }) =>
    run(() =>
      apiGet(`/api/v1/repos/${encodeURIComponent(repo)}/reviews?limit=${limit}`),
    ),
);

// Tool 3: list_issues
server.tool(
  "list_issues",
  "List code review issues for a repository. Returns open issues by default. Issues with tracked=false may already be fixed. A fixCommitSha means a fix was already committed.",
  {
    repo: z.string().describe("Repository ID or full name (e.g. owner/repo)"),
    severity: z.enum(["critical", "high", "medium", "low"]).optional(),
    status: z.enum(["open", "resolved", "all"]).optional().default("open"),
    since: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Only issues from this date on, as YYYY-MM-DD"),
    limit: z.number().int().min(1).max(50).optional().default(20),
  },
  async ({ repo, severity, status, since, limit }) => {
    const params = new URLSearchParams();
    if (severity) params.set("severity", severity);
    if (since) params.set("since", since);
    params.set("status", status);
    params.set("limit", String(limit));

    return run(() =>
      apiGet(`/api/v1/repos/${encodeURIComponent(repo)}/issues?${params.toString()}`),
    );
  },
);

// Tool 4: get_review
server.tool(
  "get_review",
  "Get the latest review of a PR. review.issues holds its findings and openFromEarlierReviews holds still-open issues from earlier reviews of the same PR. Check both, and each issue's status.",
  {
    repo: z.string().describe("Repository ID or full name (e.g. owner/repo)"),
    prNumber: z.number().int().positive(),
  },
  async ({ repo, prNumber }) =>
    run(() =>
      apiGet(`/api/v1/repos/${encodeURIComponent(repo)}/reviews/${prNumber}`),
    ),
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdout belongs to the protocol, so log to stderr only
  console.error("RepoMind MCP server running on stdio");
}

main().catch((err) => {
  console.error("MCP server fatal error:", err);
  process.exit(1);
});