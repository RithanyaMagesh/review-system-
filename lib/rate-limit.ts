// Caps how often one phone and one IP can ask Gemini for a draft.
// Over a limit the guest still gets a draft from the built-in writer, never an error.
// Counters live in Postgres (ai_rate_limits), so they hold across serverless instances.
import { createHash, randomUUID } from "node:crypto";
import { db } from "./db";

export type Limits = { phonePerDay: number; ipPerMin: number; ipPerDay: number };

const num = (name: string, fallback: number) => {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback; // Number("") is 0, which would switch the AI off
  const v = Number(raw);
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
};

/** Starting numbers. Override any of them with env vars, no code change needed. */
export function readLimits(): Limits {
  return {
    // One review plus a few rewrites.
    phonePerDay: num("AI_LIMIT_PHONE_PER_DAY", 5),
    // Looser, because guests on the restaurant WiFi or a mobile carrier can share one IP.
    ipPerMin: num("AI_LIMIT_IP_PER_MIN", 20),
    ipPerDay: num("AI_LIMIT_IP_PER_DAY", 200),
  };
}

export const PHONE_COOKIE = "rv_phone";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The anonymous per-phone id from the cookie, or a new one to set. */
export function phoneId(req: Request): { id: string; isNew: boolean } {
  const raw = req.headers.get("cookie") ?? "";
  const m = raw.match(new RegExp(`(?:^|;\\s*)${PHONE_COOKIE}=([^;]+)`));
  if (m && UUID.test(m[1])) return { id: m[1].toLowerCase(), isNew: false };
  return { id: randomUUID(), isNew: true };
}

/** Client IP as Vercel reports it (first x-forwarded-for entry). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

// IPs are stored hashed, never in the clear.
const hashIp = (ip: string) => createHash("sha256").update(`rv-ip:${ip}`).digest("hex").slice(0, 32);

export type Bucket = { key: string; windowStart: Date; limit: number };

/** The counters a request touches. A phone that sent no cookie is only limited by IP. */
export function buckets(opts: { phone: string | null; ip: string; now: Date; limits: Limits }): Bucket[] {
  const { now, limits } = opts;
  const minute = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const ip = hashIp(opts.ip);
  const out: Bucket[] = [
    { key: `ip:m:${ip}`, windowStart: minute, limit: limits.ipPerMin },
    { key: `ip:d:${ip}`, windowStart: day, limit: limits.ipPerDay },
  ];
  if (opts.phone) {
    out.push({ key: `ph:d:${opts.phone}`, windowStart: day, limit: limits.phonePerDay });
  }
  return out;
}

/** True when every counter, after counting this request, is still within its limit. */
export function withinLimits(bs: Bucket[], counts: Map<string, number>): boolean {
  return bs.every((b) => (counts.get(b.key) ?? Infinity) <= b.limit);
}

/**
 * Counts a sign-in attempt and says whether it may go ahead: 10 wrong passwords per IP in 15 minutes.
 * If the database can't be reached it says yes, so an outage never locks the team out.
 */
export async function allowSignIn(ip: string): Promise<boolean> {
  try {
    const b = signInBucket(ip);
    return withinLimits([b], await countRequest([b]));
  } catch {
    return true;
  }
}

/** A correct password clears the count, so staff sharing one WiFi don't use it up. */
export async function clearSignIns(ip: string) {
  await db()`DELETE FROM ai_rate_limits WHERE key = ${signInBucket(ip).key}`.catch(() => {});
}

const SIGN_IN_WINDOW_MS = 15 * 60_000;
const signInBucket = (ip: string): Bucket => ({
  key: `login:${hashIp(ip)}`,
  windowStart: new Date(Math.floor(Date.now() / SIGN_IN_WINDOW_MS) * SIGN_IN_WINDOW_MS),
  limit: 10,
});

/**
 * Counts this request and says whether it may use Gemini.
 * If the database can't be reached, even on a second try, it says no, so the key is never used unguarded.
 */
export async function allowAiDraft(opts: { phone: string | null; ip: string; now?: Date; limits?: Limits }, count = countRequest): Promise<boolean> {
  const bs = buckets({ phone: opts.phone, ip: opts.ip, now: opts.now ?? new Date(), limits: opts.limits ?? readLimits() });
  let phoneOk = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // The phone's own cap first: a phone that is past it must not use up the WiFi's shared allowance.
      const own = bs.filter((b) => b.key.startsWith("ph:"));
      if (!phoneOk && own.length > 0 && !withinLimits(own, await count(own))) return false;
      phoneOk = true;
      const shared = bs.filter((b) => !own.includes(b));
      return withinLimits(shared, await count(shared));
    } catch {
      // Try once more, then say no.
    }
  }
  return false;
}

async function countRequest(bs: Bucket[]): Promise<Map<string, number>> {
  const sql = db();
  const rows = await sql<{ key: string; count: number }[]>`
    INSERT INTO ai_rate_limits ${sql(bs.map((b) => ({ key: b.key, window_start: b.windowStart })), "key", "window_start")}
    ON CONFLICT (key, window_start) DO UPDATE SET count = ai_rate_limits.count + 1
    RETURNING key, count`;
  // Old windows are useless; clear them now and then.
  if (Math.random() < 0.02) {
    await sql`DELETE FROM ai_rate_limits WHERE window_start < NOW() - INTERVAL '2 days'`.catch(() => {});
  }
  return new Map(rows.map((r) => [r.key, Number(r.count)]));
}
