import { describe, expect, it } from "vitest";
import { checkPassword, createSession, isValidSession } from "@/lib/session";

describe("session cookies", () => {
  it("verifies signature and expiry", () => {
    const s = createSession("secret", Date.now());
    expect(isValidSession(s, "secret")).toBe(true);
    expect(isValidSession(s, "other")).toBe(false);
    expect(isValidSession(s, "secret", Date.now() + 15 * 86400_000)).toBe(false);
    const [, sig] = s.split(".");
    const forged = Buffer.from(JSON.stringify({ exp: 9e9 })).toString("base64url");
    expect(isValidSession(`${forged}.${sig}`, "secret")).toBe(false);
    expect(isValidSession(undefined, "secret")).toBe(false);
  });
  it("checks the team password and refuses when none is configured", () => {
    expect(checkPassword("team-pass", "team-pass")).toBe(true);
    expect(checkPassword("nope", "team-pass")).toBe(false);
    expect(checkPassword("", undefined)).toBe(false);
  });
});
