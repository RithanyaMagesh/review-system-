import { describe, expect, it } from "vitest";
import { createSession, readSession, roleForPassword } from "@/lib/session";

describe("session cookies", () => {
  it("verifies signature and expiry", () => {
    const s = createSession("manager", "secret", Date.now());
    expect(readSession(s, "secret")).toBe("manager");
    expect(readSession(s, "other")).toBeNull();
    expect(readSession(s, "secret", Date.now() + 15 * 86400_000)).toBeNull();
    const [p, sig] = s.split(".");
    const forged = Buffer.from(JSON.stringify({ role: "manager", exp: 9e9 })).toString("base64url");
    expect(readSession(`${forged}.${sig}`, "secret")).toBeNull();
    expect(readSession(p, "secret")).toBeNull();
  });
  it("maps passwords to roles", () => {
    process.env.MANAGER_PASSWORD = "m-pass";
    process.env.STAFF_PASSWORD = "s-pass";
    expect(roleForPassword("m-pass")).toBe("manager");
    expect(roleForPassword("s-pass")).toBe("staff");
    expect(roleForPassword("nope")).toBeNull();
  });
});
