import { describe, expect, it } from "vitest";
import { toSafeErrorMessage } from "./safe-error";

function namedError(name: string, message: string, extra: object = {}) {
  const e = new Error(message);
  e.name = name;
  return Object.assign(e, extra);
}

describe("toSafeErrorMessage", () => {
  it("maps lease errors", () => {
    expect(toSafeErrorMessage(new Error("Review claim lost: abc123"))).toMatch(/lease/);
  });

  it("maps timeouts", () => {
    expect(toSafeErrorMessage(namedError("AbortError", "aborted"))).toMatch(/timed out/);
  });

  it("maps GitHub errors and keeps only the status code", () => {
    const err = namedError("HttpError", "secret detail https://api.github.com/x", { status: 422 });
    const out = toSafeErrorMessage(err);
    expect(out).toBe("GitHub API error (HTTP 422).");
    expect(out).not.toContain("secret");
  });

  it("maps Prisma errors without leaking the message", () => {
    const err = namedError("PrismaClientKnownRequestError", "connect ECONNREFUSED 10.0.0.5:5432", { code: "P1001" });
    const out = toSafeErrorMessage(err);
    expect(out).toBe("Database error.");
    expect(out).not.toContain("10.0.0.5");
  });

  it("maps AI SDK errors", () => {
    expect(toSafeErrorMessage(namedError("AI_APICallError", "429 key=abc"))).toMatch(/AI model/);
  });

  it("never echoes unknown errors", () => {
    const out = toSafeErrorMessage(new Error("password=hunter2 at /srv/app/index.ts"));
    expect(out).not.toContain("hunter2");
    expect(out).not.toContain("/srv");
  });

  it("handles non-Error values", () => {
    expect(toSafeErrorMessage("boom")).toMatch(/Unexpected/);
    expect(toSafeErrorMessage(undefined)).toMatch(/Unexpected/);
  });
});