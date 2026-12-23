import { describe, expect, it } from "vitest";
import type { Issue } from "@repomind/shared";
import { validateFix } from "./validate-fix";

const issue = (startLine: number, endLine: number, replacement: string): Issue => ({
  file: "a.ts",
  line: startLine,
  severity: "medium",
  category: "bug",
  title: "t",
  explanation: "e",
  fix: { startLine, endLine, replacement },
});

// lines first..first+n-1 of a.ts are added lines
const added = (first: number, ...text: string[]) =>
  new Map([["a.ts", new Map(text.map((t, i) => [first + i, t] as const))]]);

describe("validateFix", () => {
  const fn = added(3, "function f() {", "  const u = get();", "  return u.name;", "}");

  it("shrinks the range to the lines that actually change", () => {
    const rep = "function f() {\n  const u = get();\n  return u?.name;\n}";
    expect(validateFix(issue(3, 6, rep), fn)).toEqual({
      startLine: 5,
      endLine: 5,
      replacement: "  return u?.name;",
    });
  });

  it("drops a range that includes a line which was not added", () => {
    expect(validateFix(issue(2, 4, "x"), fn)).toBeUndefined();
  });

  it("drops a fix that changes nothing", () => {
    expect(validateFix(issue(5, 5, "  return u.name;"), fn)).toBeUndefined();
  });

  it("drops a replacement with a leaked diff tag", () => {
    expect(validateFix(issue(5, 5, "[L5]  return u?.name;"), fn)).toBeUndefined();
  });

  it("drops a range longer than 20 lines", () => {
    const big = added(1, ...Array.from({ length: 21 }, (_, i) => `line ${i}`));
    expect(validateFix(issue(1, 21, "x"), big)).toBeUndefined();
  });
});