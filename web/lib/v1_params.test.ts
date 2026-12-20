import { describe, expect, it } from "vitest";
import { parseLimit, parsePositiveInt, parseSince } from "./v1_params";

describe("parseSince", () => {
  it("returns undefined when the param is missing", () => {
    expect(parseSince(null)).toBeUndefined();
  });

  it("parses a valid date-only value as UTC midnight", () => {
    expect(parseSince("2026-02-28")?.toISOString()).toBe(
      "2026-02-28T00:00:00.000Z",
    );
  });

  it("accepts a leap day in a leap year", () => {
    expect(parseSince("2028-02-29")?.toISOString()).toBe(
      "2028-02-29T00:00:00.000Z",
    );
  });

  it("rejects impossible calendar dates", () => {
    expect(parseSince("2026-02-31")).toBeNull();
    expect(parseSince("2026-02-29")).toBeNull(); // 2026 is not a leap year
    expect(parseSince("2026-04-31")).toBeNull();
  });

  it("rejects garbage", () => {
    expect(parseSince("abc")).toBeNull();
    expect(parseSince("")).toBeNull();
    expect(parseSince("2026-13-01")).toBeNull();
  });

  it("accepts a datetime with a timezone offset", () => {
    expect(parseSince("2026-02-28T23:30:00-05:00")).not.toBeNull();
  });
});

describe("parseLimit", () => {
  it("uses the default when missing", () => {
    expect(parseLimit(null, 20, 100)).toBe(20);
  });

  it("clamps to the max", () => {
    expect(parseLimit("500", 20, 100)).toBe(100);
  });

  it("rejects zero, negatives, decimals and text", () => {
    for (const bad of ["0", "-5", "2.5", "abc", ""]) {
      expect(parseLimit(bad, 20, 100)).toBeNull();
    }
  });
});

describe("parsePositiveInt", () => {
  it("accepts normal ids", () => {
    expect(parsePositiveInt("8")).toBe(8);
  });

  it("rejects values above int32", () => {
    expect(parsePositiveInt("2147483648")).toBeNull();
  });

  it("rejects zero, negatives and text", () => {
    for (const bad of ["0", "-3", "1.5", "abc", ""]) {
      expect(parsePositiveInt(bad)).toBeNull();
    }
  });
});