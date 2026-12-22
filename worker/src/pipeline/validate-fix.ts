import type { Issue } from "@repomind/shared";

type Fix = NonNullable<Issue["fix"]>;

const MAX_FIX_LINES = 20;

// file -> (new line number -> text) for added lines only
export function parseAddedLines(diff: string): Map<string, Map<number, string>> {
  const result = new Map<string, Map<number, string>>();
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
      if (file) result.set(file, new Map());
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
      result.get(file)!.set(newLine, raw.slice(1).replace(/\r$/, ""));
      newLine++;
    } else if (raw.startsWith("-") || raw.startsWith("\\")) {
      // removed line or "\ No newline at end of file"
    } else {
      newLine++; // context line: has a new-file number but is not an added line
    }
  }
  return result;
}

// The LLM output is untrusted: return a checked and shrunk fix, or undefined to drop it.
export function validateFix(
  issue: Issue,
  added: Map<string, Map<number, string>>,
): Fix | undefined {
  const fix = issue.fix;
  if (!fix) return undefined;

  const fileLines = added.get(issue.file);
  if (!fileLines) return undefined;

  const { startLine, endLine } = fix;
  if (startLine > endLine || endLine - startLine + 1 > MAX_FIX_LINES) return undefined;

  // every line in the range must be an added line (no context, no gaps)
  const orig: string[] = [];
  for (let n = startLine; n <= endLine; n++) {
    const text = fileLines.get(n);
    if (text === undefined) return undefined;
    orig.push(text);
  }

  const rep = fix.replacement === "" ? [] : fix.replacement.split(/\r?\n/);
  if (rep.some((l) => /^\[(L\d+|--)\]/.test(l))) return undefined; // leaked diff tag
  if (rep.join("\n") === orig.join("\n")) return undefined; // no-op

  // drop the identical lines at the top and bottom, but keep at least one original line
  let p = 0;
  while (p < orig.length - 1 && p < rep.length - 1 && orig[p] === rep[p]) p++;
  let s = 0;
  while (
    s < orig.length - 1 - p &&
    s < rep.length - 1 - p &&
    orig[orig.length - 1 - s] === rep[rep.length - 1 - s]
  ) {
    s++;
  }

  return {
    startLine: startLine + p,
    endLine: endLine - s,
    replacement: rep.slice(p, rep.length - s).join("\n"),
  };
}