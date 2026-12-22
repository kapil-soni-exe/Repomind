import type { Issue } from "@repomind/shared";

const normalize = (code: string) =>
  code.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join("\n");

// The code an issue points at: the fix range if there is one, otherwise the issue line.
export function takeSnippet(issue: Issue, added: Map<string, Map<number, string>>) {
  const lines = added.get(issue.file);
  const start = issue.fix?.startLine ?? issue.line;
  const end = issue.fix?.endLine ?? issue.line;
  const picked: string[] = [];
  for (let n = start; n <= end; n++) picked.push(lines?.get(n) ?? "");
  return normalize(picked.join("\n")) || null;
}

// Compares whole lines, so "getUser(id)" and "await getUser(id)" are different.
export function stillPresent(snippet: string, fileContent: string) {
  return `\n${normalize(fileContent)}\n`.includes(`\n${snippet}\n`);
}