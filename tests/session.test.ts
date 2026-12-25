import { describe, expect, it, vi } from "vitest";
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
  it("signs everyone out when the password changes, and never throws when not set up", () => {
    vi.stubEnv("SESSION_SECRET", "s");
    vi.stubEnv("DASHBOARD_PASSWORD", "old");
    const s = createSession();
    expect(isValidSession(s)).toBe(true);
    vi.stubEnv("DASHBOARD_PASSWORD", "new");
    expect(isValidSession(s)).toBe(false);
    vi.stubEnv("SESSION_SECRET", "");
    expect(isValidSession(s)).toBe(false);
    vi.unstubAllEnvs();
  });
  it("checks the team password and refuses when none is configured", () => {
    expect(checkPassword("team-pass", "team-pass")).toBe(true);
    expect(checkPassword("nope", "team-pass")).toBe(false);
    expect(checkPassword("", undefined)).toBe(false);
  });
});
