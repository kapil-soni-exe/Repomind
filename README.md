# RepoMind

AI pull-request reviewer for GitHub with a review dashboard, usage analytics, and a read-only MCP server.

[![CI](https://github.com/kapil-soni-exe/Repomind/actions/workflows/ci.yml/badge.svg)](https://github.com/kapil-soni-exe/Repomind/actions/workflows/ci.yml)

- Live app: https://repomind-olive.vercel.app
- Demo video: <!-- TODO: add demo video link -->

## Screenshots

<!-- TODO: add screenshots of the repository ledger, review detail findings, usage page, and GitHub inline PR comments -->

## Features

- GitHub OAuth sign-in (`read:user`, `user:email`) and GitHub App installation tracking per repository.
- Automatic PR reviews on `opened`, `reopened`, `synchronize`, and `ready_for_review` events (skips draft and bot PRs).
- Inline GitHub PR review comments on added diff lines, with summary-only fallback if GitHub rejects line positions with HTTP 422.
- Dashboard showing connected repositories, per-repo review history, severity-grouped findings, suggested fixes, and manual retry for `FAILED` reviews.
- Automatic 5-second dashboard polling (`AutoRefresh`) while a review is `PENDING` or `PROCESSING`, paused when the tab is hidden and capped at 10 minutes.
- Token, latency, and estimated INR cost tracking per review, repository, and day.
- Read-only API keys (stored as SHA-256 hashes, shown once on creation) powering `/api/v1/*` and a stdio MCP server.

## Architecture

```mermaid
flowchart LR
  GH["GitHub (PR Webhook & App Events)"] -->|"POST /api/webhooks/github"| Web["Web App (Next.js on Vercel)"]
  Web -->|"Atomic PENDING row & quota check"| DB["PostgreSQL (Neon / Prisma 7)"]
  Web -->|"Enqueue review job"| Redis["Redis (Redis Cloud / BullMQ)"]
  Web -.->|"after(): wake ping"| Worker["Worker (Node.js on Render)"]
  Redis -->|"Consume job & claim lease"| Worker
  Worker -->|"Fetch diff & post review"| GH
  Worker -->|"Structured output (Zod)"| LLM["Gemini (@ai-sdk/google)"]
  Worker -->|"Save issues, tokens, cost & status"| DB
  Client["IDE / Assistant (Claude Desktop, Cursor)"] -->|"stdio"| MCP["MCP Server (mcp-server)"]
  MCP -->|"GET /api/v1/* (Bearer rm_...)"| Web
  Web -->|"Rate limit"| Redis
```

### Request lifecycle

1. **Webhook ingestion (`web/app/api/webhooks/github/route.ts`):** GitHub sends `pull_request` or `installation` events. The route checks `Content-Length` (`<= 1,000,000` bytes), verifies the HMAC SHA-256 `x-hub-signature-256` header with `crypto.timingSafeEqual`, and validates the JSON payload with Zod.
2. **Authorization & database record:** Draft/bot PRs are skipped. Inside a single Prisma transaction, the handler locks the owner `User` row (`SELECT ... FOR UPDATE`), handles duplicate `(repoId, prNumber, headSha)` deliveries or `FAILED` reactivations, enforces the 24-hour per-user `DAILY_REVIEW_LIMIT`, and writes a `PENDING` `PrReview` row.
3. **Queue & worker wake-up (`web/lib/queue.ts`, `web/lib/wake-worker.ts`):** After re-checking that the installation is still active and the review is still `PENDING`, the handler enqueues `{ reviewId, installationId }` in BullMQ (`jobId: reviewId`, 3 attempts, exponential backoff) and triggers `after(() => wakeWorker())`.
4. **Lease claim & heartbeat (`worker/src/lib/review-claim.ts`, `worker/src/jobs/review-pr.ts`):** The worker atomically transitions `PENDING | FAILED` to `PROCESSING` with a unique `processingToken`, updates `processingHeartbeatAt` every 30 seconds, and wires an `AbortController` to cancel outbound HTTP/LLM calls if the lease is lost or expires (`5` minutes).
5. **Diff filtering & line numbering (`worker/src/pipeline/`):** The worker fetches the PR diff via Octokit, drops lockfiles, minified/generated directories, assets, and binary patches (`filterDiff`), skips diffs larger than `40,000` characters, and tags lines with `[L{n}]` or `[--]` (`numberDiffLines`).
6. **LLM review & Zod validation (`worker/src/pipeline/call-llm.ts`):** Gemini generates structured JSON validated against `ReviewResultSchema` (retrying once on `NoObjectGeneratedError`), then saves `rawOutput`, `summary`, token counts, latency, `costUsd`, and `Issue` rows in a transaction checked against `processingToken`.
7. **GitHub posting & completion (`worker/src/pipeline/post-review.ts`):** Issues on valid added diff lines are posted inline; any remaining issues go into the review body with a `<!-- repomind-review-id:{id} -->` marker, falling back to a summary-only review on GitHub HTTP 422 before marking the row `COMPLETED`.

## Tech Stack

| Layer | Technology |
|---|---|
| Web & Dashboard | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS v4, NextAuth v5, Lucide icons |
| Worker & AI Pipeline | Node.js, BullMQ, ioredis, Octokit, Vercel AI SDK (`ai`, `@ai-sdk/google`), Zod |
| Database | PostgreSQL (Neon), Prisma 7 (`@prisma/adapter-pg`, `pg`) |
| MCP Server | `@modelcontextprotocol/sdk` over `StdioServerTransport` |
| Testing & CI | Vitest, ESLint, TypeScript (`tsc --noEmit`), GitHub Actions |

## Engineering Decisions

- **Idempotent webhooks on `(repoId, prNumber, headSha)`:** A unique constraint plus an inside-transaction lookup prevents duplicate commits or webhook redeliveries from creating multiple review rows.
- **Row-locked per-user daily quota:** The webhook acquires `SELECT "id" FROM "User" WHERE "id" = ... FOR UPDATE` before counting trailing 24-hour non-`SKIPPED` reviews, preventing concurrent webhooks for the same user from racing past `DAILY_REVIEW_LIMIT` (default `20`, supports `0`).
- **Lease + heartbeat claiming with stale-lease recovery:** Workers must hold a `processingToken` renewed every 30 seconds. A background scheduler (`recovery-scheduler.ts`) reclaims `PROCESSING` rows with heartbeats older than 5 minutes (up to 3 recoveries) and sweeps stuck `PENDING` rows aged `5` minutes to `24` hours.
- **Reuse of persisted AI results on retry:** `review-pr.ts` saves the LLM response and `Issue` rows before calling GitHub. If `postReview` fails or an earlier comment lacks the marker, the retry reuses the saved database result and skips calling Gemini again.
- **Safe user-facing errors (`worker/src/lib/safe-error.ts`):** Full errors stay in server logs; `toSafeErrorMessage()` maps Prisma, Octokit, AI SDK, timeout, and lease errors to short messages before saving `errorMessage` for the dashboard.
- **Manual retry for `FAILED` reviews:** `retryReview` resets a `FAILED` row back to `PENDING` via an atomic `updateMany`, cleans up finished BullMQ jobs with the same ID, rate-limits retries to `5` per hour per user, and does not consume daily quota again.
- **Webhook body-size guard & Redis rate limiting on `/api/v1/*`:** Webhooks reject `Content-Length > 1,000,000` bytes before buffering. `/api/v1/*` enforces fixed-window Redis limits of `120` requests/min by IP before API key lookup and `60` requests/min by `userId` afterward, failing open if Redis is unavailable.

## API and MCP Server

All `/api/v1/*` endpoints require `Authorization: Bearer rm_...` and scope results to repositories owned by the key's user.

| Method & Route | Description |
|---|---|
| `GET /api/v1/repos` | List enabled repositories for the authenticated user |
| `GET /api/v1/repos/[repo]/reviews` | List recent PR reviews for a repo (`limit` 1..20, default 5) |
| `GET /api/v1/repos/[repo]/reviews/[pr]` | Get full details and issues for a specific PR number |
| `GET /api/v1/repos/[repo]/issues` | List issues for a repo (`severity`, `since` `YYYY-MM-DD`, `limit` 1..100, default 50) |

The stdio MCP server (`mcp-server/src/index.ts`) exposes four tools over those endpoints:
- `list_repositories`
- `get_recent_reviews`
- `list_issues`
- `get_review`

The MCP server reads `REPOMIND_API_KEY` and `REPOMIND_API_URL` from its environment. `REPOMIND_API_URL` defaults to `http://localhost:3000`, so point it at your deployed app to query a hosted instance.

### Claude Desktop

Create an API key in the dashboard (Settings, API keys), then add this to
`claude_desktop_config.json` and restart Claude Desktop:

```json
{
  "mcpServers": {
    "repomind": {
      "command": "node",
      "args": [
        "<path-to-repo>/node_modules/tsx/dist/cli.mjs",
        "<path-to-repo>/mcp-server/src/index.ts"
      ],
      "env": {
        "REPOMIND_API_URL": "https://repomind-olive.vercel.app",
        "REPOMIND_API_KEY": "rm_your_key_here"
      }
    }
  }
}
```

Verified with Claude Desktop on Windows. Cursor has not been tested.

## Running Locally

### Prerequisites

- Node.js 24 (per `.github/workflows/ci.yml`)
- PostgreSQL (e.g. Neon) and Redis (local or Redis Cloud)
- A GitHub OAuth App and a GitHub App

### Install & database setup

```bash
npm install
cd packages/db
npx prisma migrate deploy
cd ../..
```

`npm install` also runs `prisma generate` for `packages/db` through its `postinstall` script.

### Environment variables (names only)

- **`packages/db`:** `DATABASE_URL`
- **`web`:** `DATABASE_URL`, `REDIS_URL`, `AUTH_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_WEBHOOK_SECRET`, `NEXT_PUBLIC_GITHUB_APP_INSTALL_URL`, `DAILY_REVIEW_LIMIT` (optional, default `20`), `WORKER_URL` (optional)
- **`worker`:** `DATABASE_URL`, `REDIS_URL`, `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` or `GITHUB_APP_PRIVATE_KEY_PATH`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, `PORT` (optional, default `3001`)
- **`mcp-server`:** `REPOMIND_API_KEY`, `REPOMIND_API_URL` (defaults to `http://localhost:3000`)

### Run locally

```bash
# Terminal 1: Next.js web app
npm --prefix web run dev

# Terminal 2: BullMQ worker & recovery scheduler
npm --prefix worker run dev
```

### Run checks & tests

```bash
npm --prefix web test
npm --prefix worker test
npm --prefix web run lint
npx tsc -p web/tsconfig.json --noEmit
npm --prefix worker run typecheck
npx tsc -p mcp-server/tsconfig.json --noEmit
```

### GitHub App & local webhook forwarding

1. Create a GitHub OAuth App with callback URL `http://localhost:3000/api/auth/callback/github`.
2. Create a GitHub App with `Pull requests` (Read and write) permissions, subscribe to `pull_request`, `installation`, and `installation_repositories` events, generate a private key, and set a webhook secret.
3. Forward webhooks from a `https://smee.io` channel to `http://localhost:3000/api/webhooks/github` during local development:

```bash
npx smee -u https://smee.io/YOUR_CHANNEL_ID -t http://localhost:3000/api/webhooks/github
```

## Deployment Notes

- **Web (`web/`):** Deployed on Vercel (`https://repomind-olive.vercel.app`) with Next.js Cache Components (`cacheComponents: true`) and dynamic dashboard rendering via `connection()`.
- **Worker (`worker/`):** Deployed on Render as a free web service exposing a minimal HTTP `200 ok` endpoint on `PORT` (default `3001`). Because the free instance sleeps when idle, the webhook and manual retry actions ping `WORKER_URL` inside `after()` to wake it up.
- **Database & Queue:** PostgreSQL hosted on Neon (with a 5s Happy Eyeballs timeout workaround in `packages/db/src/client.ts` for cold starts) and BullMQ backed by Redis Cloud.

## Testing

Automated test coverage consists of **3 Vitest files (27 unit tests total)** run in GitHub Actions alongside lint, typecheck, and `next build`:
- `web/lib/v1_params.test.ts` (`12` tests): validates `parseSince`, `parseLimit`, and `parsePositiveInt`.
- `worker/src/pipeline/number-diff.test.ts` (`8` tests): validates `[L{n}]` / `[--]` line numbering across hunks, new files, and file boundaries.
- `worker/src/lib/safe-error.test.ts` (`7` tests): verifies `toSafeErrorMessage` strips internal details across error types.

No automated integration or end-to-end tests exist yet; webhook delivery, GitHub PR commenting, OAuth, and queue recovery were verified manually.

## Known Limitations

- **Free-tier worker cold start:** When Render puts the worker to sleep after inactivity, the wake ping introduces roughly a 1-minute delay before jobs begin processing.
- **Diff size cap:** Reviewable diffs exceeding `40,000` characters (after lock/generated/binary filtering) are skipped with a PR comment.
- **Small automated test coverage:** Only 27 unit tests cover helper modules; no automated integration or UI tests exist.
- **Model-dependent output:** Finding quality, false positives, and severity labels depend on the configured Gemini model (`GEMINI_MODEL`).
- **Single-owner GitHub App installation model:** Installations bind to the GitHub user who triggered the install event (`sender.id`); multi-admin organizations cannot share repositories across RepoMind accounts, and installing before signing into RepoMind returns HTTP 503.
- **Partial model pricing table:** `calculateCostUsd()` only prices `gemini-3.5-flash-lite`; unknown models store `costUsd: null` and fall back to hardcoded Flash-Lite estimates (`USD_TO_INR = 85`) in the usage dashboard.
- **Quoted Git paths & non-atomic GitHub marker check:** `filterDiff` and `parseValidLines` assume unquoted `a/...` / `b/...` headers, and GitHub's review API lacks idempotency keys, so a slow request after lease expiry can still race before `postReview` posts.
- **No rate limit on `/api/webhooks/github`:** Only `/api/v1/*` and manual `retryReview` actions are rate-limited.
- **Webhook body cap relies on the `Content-Length` header:** a client that omits or falsifies it is not stopped by the size check (the HMAC signature check still rejects unsigned requests).

## Roadmap

- Add integration tests for the webhook, BullMQ worker, lease recovery, and REST API routes.
- Chunk large diffs file-by-file instead of skipping PRs over `40,000` characters.
- Move usage aggregations and repo review lists to paginated SQL queries and support pricing for additional models.
- Add post-OAuth installation sync and organization/team repository visibility.
- Test and document live MCP server setup with Claude Desktop and Cursor.
