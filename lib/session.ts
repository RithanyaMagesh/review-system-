import { createHmac, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./env";

export type Role = "staff" | "manager";
export const SESSION_COOKIE = "rs_session";
export const SESSION_TTL_S = 60 * 60 * 24 * 14;

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

export function createSession(role: Role, secret = requireEnv("SESSION_SECRET"), now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ role, exp: Math.floor(now / 1000) + SESSION_TTL_S })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function readSession(value: string | undefined, secret = requireEnv("SESSION_SECRET"), now = Date.now()): Role | null {
  if (!value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload, secret));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  try {
    const { role, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof exp !== "number" || exp * 1000 < now) return null;
    return role === "manager" || role === "staff" ? role : null;
  } catch {
    return null;
  }
}

/** Constant-time password check against STAFF_PASSWORD / MANAGER_PASSWORD. */
export function roleForPassword(pw: string): Role | null {
  const eq = (a: string, b: string | undefined) => {
    if (!b) return false;
    const x = createHmac("sha256", "pw").update(a).digest();
    const y = createHmac("sha256", "pw").update(b).digest();
    return timingSafeEqual(x, y);
  };
  if (eq(pw, process.env.MANAGER_PASSWORD)) return "manager";
  if (eq(pw, process.env.STAFF_PASSWORD)) return "staff";
  return null;
}
