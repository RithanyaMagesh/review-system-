import { createHmac, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./env";

// One shared team password (DASHBOARD_PASSWORD). The dashboard only shows our own
// QR data, so there is a single role.
export const SESSION_COOKIE = "rs_session";
export const SESSION_TTL_S = 60 * 60 * 24 * 14;

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

// The password is part of the key, so changing DASHBOARD_PASSWORD signs every device out.
const sessionKey = () => `${requireEnv("SESSION_SECRET")}\n${requireEnv("DASHBOARD_PASSWORD").trim()}`;
const configured = () => !!process.env.SESSION_SECRET?.trim() && !!process.env.DASHBOARD_PASSWORD?.trim();

export function createSession(secret = sessionKey(), now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(now / 1000) + SESSION_TTL_S })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function isValidSession(value: string | undefined, secret = configured() ? sessionKey() : null, now = Date.now()): boolean {
  if (!value || !secret) return false;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return false;
  const expected = Buffer.from(sign(payload, secret));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof exp === "number" && exp * 1000 >= now;
  } catch {
    return false;
  }
}

/** Constant-time comparison against DASHBOARD_PASSWORD. */
export function checkPassword(pw: string, expected = process.env.DASHBOARD_PASSWORD): boolean {
  expected = expected?.trim();
  if (!expected) return false;
  const h = (s: string) => createHmac("sha256", "pw").update(s).digest();
  return timingSafeEqual(h(pw), h(expected));
}
