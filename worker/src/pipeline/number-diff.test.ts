import { describe, expect, it } from "vitest";
import { numberDiffLines } from "./number-diff";

const lines = (...l: string[]) => l.join("\n");

describe("numberDiffLines", () => {
  it("numbers context and added lines, leaves headers alone", () => {
    const diff = lines(
      "diff --git a/a.js b/a.js",
      "--- a/a.js",
      "+++ b/a.js",
      "@@ -10,3 +10,4 @@",
      " const a = 1;",
      "+const b = 2;",
      " const c = 3;",
      " const d = 4;",
    );

    expect(numberDiffLines(diff)).toBe(
      lines(
        "diff --git a/a.js b/a.js",
        "--- a/a.js",
        "+++ b/a.js",
        "@@ -10,3 +10,4 @@",
        "[L10]  const a = 1;",
        "[L11] +const b = 2;",
        "[L12]  const c = 3;",
        "[L13]  const d = 4;",
      ),
    );
  });

  it("marks removed lines with [--] and does not advance the new-file counter", () => {
    const diff = lines("@@ -1,3 +1,2 @@", " keep", "-gone", " tail");

    expect(numberDiffLines(diff)).toBe(
      lines("@@ -1,3 +1,2 @@", "[L1]  keep", "[--] -gone", "[L2]  tail"),
    );
  });

  it("restarts numbering at each hunk header", () => {
    const diff = lines(
      "@@ -1,2 +1,2 @@",
      "-old",
      "+new",
      " same",
      "@@ -20,1 +20,2 @@",
      " ctx",
      "+added",
    );

    expect(numberDiffLines(diff)).toBe(
      lines(
        "@@ -1,2 +1,2 @@",
        "[--] -old",
        "[L1] +new",
        "[L2]  same",
        "@@ -20,1 +20,2 @@",
        "[L20]  ctx",
        "[L21] +added",
      ),
    );
  });

  it("handles a brand new file (@@ -0,0 +1,2 @@)", () => {
    const diff = lines("@@ -0,0 +1,2 @@", "+x", "+y");

    expect(numberDiffLines(diff)).toBe(
      lines("@@ -0,0 +1,2 @@", "[L1] +x", "[L2] +y"),
    );
  });

  it("handles headers without a count (@@ -1 +1 @@)", () => {
    const diff = lines("@@ -1 +1 @@", "-a", "+b");

    expect(numberDiffLines(diff)).toBe(
      lines("@@ -1 +1 @@", "[--] -a", "[L1] +b"),
    );
  });

  it("passes the 'No newline at end of file' marker through unnumbered", () => {
    const diff = lines(
      "@@ -1 +1 @@",
      "-a",
      "\\ No newline at end of file",
      "+b",
      "\\ No newline at end of file",
    );

    expect(numberDiffLines(diff)).toBe(
      lines(
        "@@ -1 +1 @@",
        "[--] -a",
        "\\ No newline at end of file",
        "[L1] +b",
        "\\ No newline at end of file",
      ),
    );
  });

   it("does not leak hunk state into the next file", () => {
    const diff = lines(
      "diff --git a/one.js b/one.js",
      "@@ -0,0 +1 @@",
      "+a",
      "diff --git a/two.js b/two.js",
      "+++ b/two.js",
      "@@ -5 +7 @@",
      "-x",
      "+b",
    );

    expect(numberDiffLines(diff)).toBe(
      lines(
        "diff --git a/one.js b/one.js",
        "@@ -0,0 +1 @@",
        "[L1] +a",
        "diff --git a/two.js b/two.js",
        "+++ b/two.js",
        "@@ -5 +7 @@",
        "[--] -x",
        "[L7] +b",
      ),
    );
  });

  it("keeps the line count and a trailing newline unchanged", () => {
    const diff = lines("@@ -1,2 +1,2 @@", " a", "+b", "") + "\n";
    const out = numberDiffLines(diff);

    expect(out.split("\n").length).toBe(diff.split("\n").length);
    expect(out.endsWith("\n")).toBe(true);
  });
});