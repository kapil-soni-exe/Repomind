import ts from "typescript";
import type { Issue } from "@repomind/shared";

const normalize = (code: string) =>
  code
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");

// The code an issue points at: the fix range if there is one, otherwise the issue line.
export function takeSnippet(issue: Issue, added: Map<string, Map<number, string>>) {
  const lines = added.get(issue.file);
  const start = issue.fix?.startLine ?? issue.line;
  const end = issue.fix?.endLine ?? issue.line;
  const picked: string[] = [];
  for (let n = start; n <= end; n++) picked.push(lines?.get(n) ?? "");
  return normalize(picked.join("\n")) || null;
}

// One key per code line, built from tokens only: comments, spacing and blank lines vanish.
// A real tokenizer knows that "//" inside a string is not a comment.
function tokenLines(code: string) {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false);
  scanner.setText(code);

  const lines: string[] = [];
  let current: string[] = [];
  const braces: ("block" | "template")[] = [];
  const flush = () => {
    if (current.length) lines.push(current.join("\u0001"));
    current = [];
  };

  let kind = scanner.scan();
  while (kind !== ts.SyntaxKind.EndOfFileToken) {
    // the "}" that closes ${...} continues the template string
    if (kind === ts.SyntaxKind.CloseBraceToken && braces.pop() === "template") {
      kind = scanner.reScanTemplateToken(false);
    }
    if (kind === ts.SyntaxKind.OpenBraceToken) braces.push("block");
    if (kind === ts.SyntaxKind.TemplateHead || kind === ts.SyntaxKind.TemplateMiddle) {
      braces.push("template");
    }

    const text = scanner.getTokenText();
    if (kind === ts.SyntaxKind.NewLineTrivia) {
      flush();
    } else if (kind === ts.SyntaxKind.MultiLineCommentTrivia) {
      if (text.includes("\n")) flush();
    } else if (
      kind !== ts.SyntaxKind.WhitespaceTrivia &&
      kind !== ts.SyntaxKind.SingleLineCommentTrivia
    ) {
      current.push(text);
    }
    kind = scanner.scan();
  }
  flush();
  return lines;
}

// Whole-line match, so a snippet never matches part of a longer line.
const hasBlock = (haystack: string, block: string) =>
  `\n${haystack}\n`.includes(`\n${block}\n`);

export function stillPresent(snippet: string, fileContent: string) {
  // 1. plain text match
  if (hasBlock(normalize(fileContent), snippet)) return true;

  // 2. same code, only comments or spacing changed
  const wanted = tokenLines(snippet).join("\n");
  // a snippet that is only a comment has no tokens, so it must not match everything
  return wanted !== "" && hasBlock(tokenLines(fileContent).join("\n"), wanted);
}

// The untouched lines that the fix replaces, used for the diff view.
export function takeOriginal(issue: Issue, added: Map<string, Map<number, string>>) {
  if (!issue.fix) return null;
  const lines = added.get(issue.file);
  const picked: string[] = [];
  for (let n = issue.fix.startLine; n <= issue.fix.endLine; n++) picked.push(lines?.get(n) ?? "");
  return picked.join("\n");
}