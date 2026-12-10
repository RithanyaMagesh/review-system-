import { describe, expect, it, vi } from "vitest";
import { fetchWithBackoff, HttpError } from "@/lib/http";

const resp = (status: number, headers: Record<string, string> = {}) => new Response(status === 200 ? "{}" : "err", { status, headers });

describe("fetchWithBackoff", () => {
  it("retries 429 with exponential delays then succeeds", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(resp(429)).mockResolvedValueOnce(resp(429)).mockResolvedValueOnce(resp(200));
    const sleeps: number[] = [];
    const res = await fetchWithBackoff("https://x.test", {}, { fetchImpl, baseMs: 100, sleep: async (ms) => void sleeps.push(ms) });
    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleeps[0]).toBeGreaterThanOrEqual(100);
    expect(sleeps[1]).toBeGreaterThanOrEqual(200);
  });
  it("honors Retry-After", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(resp(429, { "retry-after": "3" })).mockResolvedValueOnce(resp(200));
    const sleeps: number[] = [];
    await fetchWithBackoff("https://x.test", {}, { fetchImpl, sleep: async (ms) => void sleeps.push(ms) });
    expect(sleeps).toEqual([3000]);
  });
  it("gives up after the retry budget and does not retry 401/403", async () => {
    const always429 = vi.fn().mockImplementation(async () => resp(429));
    await expect(fetchWithBackoff("https://x.test", {}, { fetchImpl: always429, retries: 2, sleep: async () => {} })).rejects.toBeInstanceOf(HttpError);
    expect(always429).toHaveBeenCalledTimes(3);
    const f403 = vi.fn().mockResolvedValue(resp(403));
    await expect(fetchWithBackoff("https://x.test", {}, { fetchImpl: f403, sleep: async () => {} })).rejects.toMatchObject({ status: 403 });
    expect(f403).toHaveBeenCalledTimes(1);
  });
});
