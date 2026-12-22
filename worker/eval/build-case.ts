import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";

// Usage: npx tsx eval/build-case.ts 005-orders-api
// eval/src-cases/<id>/files = existing repo files (context for the reviewer)
// eval/src-cases/<id>/added = new files, they become the PR diff
// A line ending in "//@bug <category> [| <fix regex>]" marks a planted bug.
// The marker is removed before the diff is built, so the reviewer never sees it.

const id = process.argv[2];
if (!id)
  throw new Error("usage: npx tsx eval/build-case.ts <case-folder-name>");

const root = join(process.cwd(), "eval/src-cases", id);
const MARKER = /\s*\/\/@bug\s+(\w+)(?:\s*\|\s*(.+?))?\s*$/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const toPath = (base: string, p: string) =>
  relative(base, p).split("\\").join("/");

function splitLines(text: string) {
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

const files: Record<string, string> = {};
const filesDir = join(root, "files");
if (existsSync(filesDir)) {
  for (const p of walk(filesDir))
    files[toPath(filesDir, p)] = readFileSync(p, "utf8");
}

const addedDir = join(root, "added");
const diffParts: string[] = [];
const expected: object[] = [];

for (const p of walk(addedDir).sort()) {
  const path = toPath(addedDir, p);
  const lines = splitLines(readFileSync(p, "utf8")).map((raw, i) => {
    const m = raw.match(MARKER);
    if (!m) return raw;
    const n = i + 1;
    expected.push({
      file: path,
      lines: Array.from({ length: 5 }, (_, k) => n - 2 + k).filter(
        (x) => x >= 1,
      ), // the model may report a neighbouring line, // the model may report a neighbouring line
      category: m[1],
      ...(m[2] ? { fix: { mustMatch: m[2] } } : {}),
    });
    return raw.replace(MARKER, "");
  });
  files[path] = lines.join("\n") + "\n"; // the PR's own files also exist at headSha, so the context builder can read them

  diffParts.push(
    `diff --git a/${path} b/${path}\nnew file mode 100644\n--- /dev/null\n+++ b/${path}\n` +
      `@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => "+" + l).join("\n")}\n`,
  );
}

mkdirSync(join(process.cwd(), "eval/cases"), { recursive: true });
writeFileSync(
  join(process.cwd(), "eval/cases", `${id}.json`),
  JSON.stringify({ id, files, diff: diffParts.join(""), expected }, null, 2) +
    "\n",
);
console.log(
  `${id}: ${diffParts.length} added files, ${expected.length} planted bugs`,
);
