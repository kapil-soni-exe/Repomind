"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  Plus,
  Terminal,
  Trash2,
  X,
} from "lucide-react";

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

interface ApiKeysClientProps {
  keys: ApiKeyRow[];
  generateKeyAction: (
    name: string,
  ) => Promise<{ rawKey: string; prefix: string }>;
  revokeKeyAction: (keyId: string) => Promise<void>;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ApiKeysClient({
  keys,
  generateKeyAction,
  revokeKeyAction,
}: ApiKeysClientProps) {
  const [label, setLabel] = useState("");
  const [revealedKey, setRevealedKey] = useState<{
    rawKey: string;
    prefix: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [showConfig, setShowConfig] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [isGenerating, startGenerateTransition] = useTransition();
  const [isRevoking, startRevokeTransition] = useTransition();

  const activeCount = keys.filter((k) => k.revokedAt === null).length;

  const mcpSnippet = revealedKey
    ? JSON.stringify(
        {
          mcpServers: {
            repomind: {
              command: "node",
              args: [
                "<path-to-repo>/node_modules/tsx/dist/cli.mjs",
                "<path-to-repo>/mcp-server/src/index.ts",
              ],
              env: {
                REPOMIND_API_URL: window.location.origin,
                REPOMIND_API_KEY: revealedKey.rawKey,
              },
            },
          },
        },
        null,
        2,
      )
    : "";

  const handleGenerate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    startGenerateTransition(async () => {
      try {
        const result = await generateKeyAction(label);
        setRevealedKey(result);
        setCopiedKey(false);
        setCopiedConfig(false);
        setShowConfig(true);
        setLabel("");
      } catch {
        setErrorMessage("Failed to generate API key. Please try again.");
      }
    });
  };

  const handleRevoke = (keyId: string) => {
    setErrorMessage(null);
    setRevokingId(keyId);

    startRevokeTransition(async () => {
      try {
        await revokeKeyAction(keyId);
      } catch {
        setErrorMessage("Failed to revoke API key. Please try again.");
      } finally {
        setRevokingId(null);
      }
    });
  };

  const handleCopy = async (text: string, target: "key" | "config") => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === "key") {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      } else {
        setCopiedConfig(true);
        setTimeout(() => setCopiedConfig(false), 2000);
      }
    } catch {
      setErrorMessage("Clipboard access denied. Please copy manually.");
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-[var(--ink-primary)]">
          API Keys
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Generate personal API keys to connect Cursor or Claude Desktop to your
          RepoMind MCP server.
        </p>
      </header>

      {/* Create Key Form */}
      <section
        aria-label="Create API key"
        className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
      >
        <form
          onSubmit={handleGenerate}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <KeyRound
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            />
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={64}
              placeholder="e.g., Cursor MacBook / Claude Desktop"
              aria-label="API key label"
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors duration-150 focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="cursor-pointer inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            <span>{isGenerating ? "Generating..." : "Generate New Key"}</span>
          </button>
        </form>

        {errorMessage && (
          <p
            role="alert"
            style={{ color: "var(--severity-critical)" }}
            className="mt-3 text-xs"
          >
            {errorMessage}
          </p>
        )}
      </section>

      {/* One-Time Key Reveal */}
      {revealedKey && (
        <section
          aria-label="Newly generated API key"
          style={{
            borderColor: "var(--severity-medium-border)",
            backgroundColor: "var(--severity-medium-bg)",
          }}
          className="rounded-[var(--radius-md)] border p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle
                aria-hidden="true"
                style={{ color: "var(--severity-medium)" }}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--ink-primary)]">
                  Copy this key now — for your security, it will never be shown
                  again.
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Paste it into your MCP client config or environment variables.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRevealedKey(null)}
              aria-label="Dismiss new key banner"
              className="cursor-pointer rounded-[var(--radius-sm)] p-1 text-[var(--ink-muted)] transition-colors duration-150 hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:flex-row sm:items-center sm:justify-between">
            <code className="break-all font-mono text-xs text-[var(--ink-primary)]">
              {revealedKey.rawKey}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(revealedKey.rawKey, "key")}
              className="cursor-pointer inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
            >
              {copiedKey ? (
                <>
                  <Check
                    aria-hidden="true"
                    style={{ color: "var(--status-completed)" }}
                    className="h-3.5 w-3.5"
                  />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Copy Key</span>
                </>
              )}
            </button>
          </div>

          <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2">
              <button
                type="button"
                onClick={() => setShowConfig((prev) => !prev)}
                className="cursor-pointer inline-flex items-center gap-2 font-mono text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                {showConfig ? (
                  <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <Terminal aria-hidden="true" className="h-3.5 w-3.5" />
                <span>claude_desktop_config.json / .cursor/mcp.json</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopy(mcpSnippet, "config")}
                className="cursor-pointer inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 font-mono text-[11px] text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)]"
              >
                {copiedConfig ? (
                  <>
                    <Check
                      aria-hidden="true"
                      style={{ color: "var(--status-completed)" }}
                      className="h-3 w-3"
                    />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" className="h-3 w-3" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>

            {showConfig && (
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--ink-primary)]">
                <code>{mcpSnippet}</code>
              </pre>
            )}
          </div>
        </section>
      )}

      {/* Existing Keys Ledger */}
      <section aria-label="Personal access keys" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Personal Access Keys
          </h2>
          <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
            {activeCount} active · {keys.length} total
          </span>
        </div>

        {keys.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-14 text-center">
            <KeyRound
              aria-hidden="true"
              className="mx-auto mb-3 h-5 w-5 text-[var(--ink-muted)]"
            />
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              No API keys created yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-[var(--ink-secondary)]">
              Create your first key above to connect Cursor or Claude Desktop.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] ledger-stagger">
            {keys.map((apiKey) => {
              const isRevoked = apiKey.revokedAt !== null;
              const isRowRevoking = isRevoking && revokingId === apiKey.id;

              return (
                <div
                  key={apiKey.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-[var(--bg-surface-hover)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        title={apiKey.name}
                        className={`truncate text-sm font-medium ${
                          isRevoked
                            ? "text-[var(--ink-muted)]"
                            : "text-[var(--ink-primary)]"
                        }`}
                      >
                        {apiKey.name}
                      </span>

                      <code className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-2 py-0.5 font-mono text-xs text-[var(--ink-secondary)]">
                        {apiKey.prefix}••••••••••••
                      </code>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs text-[var(--ink-muted)]">
                      <span>Created {formatDate(apiKey.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {apiKey.lastUsedAt
                          ? `Last used ${formatDate(apiKey.lastUsedAt)}`
                          : "Never used"}
                      </span>
                      {isRevoked && apiKey.revokedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Revoked {formatDate(apiKey.revokedAt)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {isRevoked ? (
                      <span
                        style={{ color: "var(--status-failed)" }}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-medium"
                      >
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: "var(--status-failed)" }}
                          className="h-2 w-2 rounded-full"
                        />
                        <span>Revoked</span>
                      </span>
                    ) : (
                      <>
                        <span
                          style={{ color: "var(--status-completed)" }}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-medium"
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              backgroundColor: "var(--status-completed)",
                            }}
                            className="h-2 w-2 rounded-full"
                          />
                          <span>Active</span>
                        </span>

                        <button
                          type="button"
                          disabled={isRowRevoking}
                          onClick={() => handleRevoke(apiKey.id)}
                          style={{
                            color: "var(--severity-critical)",
                            borderColor: "var(--severity-critical-border)",
                          }}
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors duration-150 hover:bg-[var(--severity-critical-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{isRowRevoking ? "Revoking..." : "Revoke"}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
