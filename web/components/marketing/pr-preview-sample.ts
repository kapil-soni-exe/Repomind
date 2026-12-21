/**
 * Clearly marked preview sample data used solely for the landing page (/)
 * visual demonstration. Production dashboard pages render live PostgreSQL
 * records via Prisma.
 */

export const LANDING_HERO_DIFF = {
  repo: "acme/api",
  file: "src/auth.ts",
  prMeta: "PR #14 · +4 -0",
  summaryCounts: {
    critical: 1,
    high: 1,
  },
  footerMeta: "Status: Completed · 412 tok · 1.4s",
  line1: { num: 1, code: "export function login(user, password) {" },
  line2: {
    num: 2,
    code: '+ const query = "SELECT * FROM users WHERE name = \'" + user + "\'";',
    finding: {
      severity: "critical" as const,
      badge: "CRITICAL · security",
      title: "SQL injection in login function",
      explanation:
        "User input is concatenated into the query string. Use a parameterized query instead.",
      suggestedFix:
        'db.query("SELECT * FROM users WHERE name = $1", [user])',
    },
  },
  line3: {
    num: 3,
    code: '+ if (password === "admin123") return true;',
    finding: {
      severity: "high" as const,
      badge: "HIGH · security",
      title: "Hardcoded credential",
    },
  },
  line4: {
    num: 4,
    code: "+ return db.run(query);",
  },
  line5: { num: 5, code: "}" },
} as const;

export const LANDING_MCP_PREVIEW = {
  prompt: "Show me the critical issues from my last PRs.",
  toolCall: 'tool -> list_issues(repo: "acme/api", severity: "critical")',
  tools: [
    "list_repositories",
    "get_recent_reviews",
    "list_issues",
    "get_review",
  ],
  rows: [
    {
      severity: "critical" as const,
      location: "src/checkout-service.ts:12",
      title: "SQL Injection",
    },
    {
      severity: "high" as const,
      location: "src/checkout-service.ts:45",
      title: "Hardcoded fallback secret",
    },
    {
      severity: "critical" as const,
      location: "src/auth.ts:2",
      title: "SQL injection in login function",
    },
  ],
} as const;

export const LANDING_MARQUEE_FINDINGS = [
  {
    severity: "critical" as const,
    label: "CRITICAL",
    location: "src/auth.ts:2",
    title: "SQL injection in login function",
  },
  {
    severity: "high" as const,
    label: "HIGH",
    location: "src/auth.ts:3",
    title: "Hardcoded credential",
  },
  {
    severity: "medium" as const,
    label: "MEDIUM",
    location: "src/api/orders.ts:41",
    title: "Unbounded query without limit clause",
  },
  {
    severity: "low" as const,
    label: "LOW",
    location: "src/auth.ts:4",
    title: "Prefer explicit return type on handler",
  },
  {
    severity: "critical" as const,
    label: "CRITICAL",
    location: "src/webhooks/github.ts:29",
    title: "Missing timingSafeEqual on HMAC check",
  },
] as const;
