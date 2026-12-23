import { describe, expect, it } from "vitest";
import { stillPresent } from "./track-issues";

const snippet = "const user = getUser(id);";

describe("stillPresent", () => {
  it("finds the line even if indentation changed", () => {
    expect(stillPresent(snippet, "  {\r\n      const user = getUser(id);\r\n  }")).toBe(true);
  });

  it("treats the fixed line as gone", () => {
    expect(stillPresent(snippet, "  const user = await getUser(id);")).toBe(false);
  });

  it("ignores an added comment", () => {
    expect(stillPresent(snippet, `${snippet} // checked`)).toBe(true);
  });

  it("does not match part of a longer line", () => {
    expect(stillPresent(snippet, "const user = getUser(id).then(x);")).toBe(false);
  });

  it("sees a change after // inside a string", () => {
    expect(stillPresent('const u = "http://a.com";', 'const u = "http://b.com";')).toBe(false);
  });

  it("sees a change after // inside a template string", () => {
    expect(stillPresent("const u = `${base}//a`;", "const u = `${base}//b`;")).toBe(false);
  });
});