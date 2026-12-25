import { afterEach, describe, expect, it, vi } from "vitest";
import { allowAiDraft, buckets, clientIp, phoneId, readLimits, withinLimits } from "@/lib/rate-limit";
import { generateDraft } from "@/lib/review-draft";

const limits = { phonePerDay: 5, ipPerMin: 20, ipPerDay: 200 };
const now = new Date("2026-12-22T10:30:45Z");

describe("readLimits", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("defaults to 5 a day per phone and 20/min, 200/day per IP", () => {
    expect(readLimits()).toEqual(limits);
  });
  it("treats empty env vars, as in .env.example, as unset", () => {
    for (const k of ["AI_LIMIT_PHONE_PER_DAY", "AI_LIMIT_IP_PER_MIN", "AI_LIMIT_IP_PER_DAY"]) vi.stubEnv(k, "");
    expect(readLimits()).toEqual(limits);
  });
  it("can be changed with env vars and ignores junk", () => {
    vi.stubEnv("AI_LIMIT_PHONE_PER_DAY", "3");
    vi.stubEnv("AI_LIMIT_IP_PER_DAY", "abc");
    expect(readLimits()).toMatchObject({ phonePerDay: 3, ipPerDay: 200 });
  });
});

describe("buckets and withinLimits", () => {
  const bs = buckets({ phone: "p1", ip: "1.2.3.4", now, limits });
  it("uses minute and UTC-day windows and never stores the raw IP", () => {
    expect(bs.map((b) => b.windowStart.toISOString())).toEqual(["2026-12-22T10:30:00.000Z", "2026-12-22T00:00:00.000Z", "2026-12-22T00:00:00.000Z"]);
    expect(bs.some((b) => b.key.includes("1.2.3.4"))).toBe(false);
  });
  it("allows the 5th draft from a phone and blocks the 6th", () => {
    const counts = (phone: number) => new Map(bs.map((b) => [b.key, b.key.startsWith("ph:") ? phone : 1]));
    expect(withinLimits(bs, counts(5))).toBe(true);
    expect(withinLimits(bs, counts(6))).toBe(false);
  });
  it("blocks when the shared IP is over its minute cap", () => {
    expect(withinLimits(bs, new Map(bs.map((b) => [b.key, b.key.startsWith("ip:m:") ? 21 : 1])))).toBe(false);
  });
  it("blocks when a counter is missing (fails closed)", () => {
    expect(withinLimits(bs, new Map())).toBe(false);
  });
});

describe("request helpers", () => {
  it("reads the phone cookie or makes a new id", () => {
    const id = "0b3a7c4e-1d2f-4a5b-8c6d-7e8f9a0b1c2d";
    expect(phoneId(new Request("http://x", { headers: { cookie: `a=1; rv_phone=${id}` } }))).toEqual({ id, isNew: false });
    expect(phoneId(new Request("http://x", { headers: { cookie: "rv_phone=junk" } })).isNew).toBe(true);
  });
  it("takes the first x-forwarded-for address", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1" } }))).toBe("9.9.9.9");
  });
});

describe("generateDraft with a limit", () => {
  afterEach(() => vi.unstubAllEnvs());
  const input = { ratings: { food: "loved" as const }, dishes: [] };
  it("uses the built-in writer, without calling Gemini, when over the limit", async () => {
    vi.stubEnv("GEMINI_API_KEY", "k");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const r = await generateDraft(input, { allowAi: async () => false });
    expect(r.source).toBe("local");
    expect(Object.keys(r).sort()).toEqual(["draft", "source"]);
    expect(r.draft.length).toBeGreaterThan(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
  it("doesn't count against the limit when there is no Gemini key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const allowAi = vi.fn(async () => true);
    await generateDraft(input, { allowAi });
    expect(allowAi).not.toHaveBeenCalled();
  });
});

describe("allowAiDraft", () => {
  const opts = { phone: "p1", ip: "1.2.3.4", now, limits };
  const counted = async (bs: { key: string }[]) => new Map(bs.map((b) => [b.key, 1]));
  it("tries the counters again after one database error", async () => {
    const count = vi.fn(counted).mockRejectedValueOnce(new Error("connection closed"));
    expect(await allowAiDraft(opts, count)).toBe(true);
    expect(count).toHaveBeenCalledTimes(3); // failed phone count, phone count, shared counts
  });
  it("doesn't charge the shared WiFi allowance for a phone that is past its own cap", async () => {
    const count = vi.fn(async (bs: { key: string }[]) => new Map(bs.map((b) => [b.key, 6])));
    expect(await allowAiDraft(opts, count)).toBe(false);
    expect(count.mock.calls.flatMap(([bs]) => bs.map((b) => b.key))).toEqual(["ph:d:p1"]);
  });
  it("stays closed when the database is down", async () => {
    expect(await allowAiDraft(opts, async () => { throw new Error("down"); })).toBe(false);
  });
});
