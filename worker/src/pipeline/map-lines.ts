import type { Issue } from "@repomind/shared";

export function parseValidLines(diff: string): Map<string, Set<number>> {
  const result = new Map<string, Set<number>>();
  const lines = diff.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();

  let file: string | null = null;
  let inHunk = false;
  let newLine = 0;

  for (const raw of lines) {
    if (raw.startsWith("diff --git ")) {
      file = null;
      inHunk = false;
      continue;
    }

    if (!inHunk && raw.startsWith("+++ ")) {
      const path = raw.slice(4);
      file = path === "/dev/null" ? null : path.replace(/^b\//, "");
      if (file) result.set(file, new Set());
      continue;
    }

    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      newLine = Number(hunk[1]);
      inHunk = true;
      continue;
    }

    if (!file || !inHunk) continue;

    if (raw.startsWith("+")) {
      result.get(file)!.add(newLine);
      newLine++;
    } else if (raw.startsWith("-") || raw.startsWith("\\")) {
      // removed line, or "\ No newline at end of file": not in the new file
    } else {
      result.get(file)!.add(newLine);
      newLine++;
    }
  }

  return result;
}
export function splitIssues(issues: Issue[], valid: Map<string, Set<number>>) {
  const inline: Issue[] = [];
  const outside: Issue[] = [];

  for (const issue of issues) {
    if (valid.get(issue.file)?.has(issue.line)) inline.push(issue);
    else outside.push(issue);
  }

  return { inline, outside };
}