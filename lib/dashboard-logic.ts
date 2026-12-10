// Pure shaping helpers for the dashboard (unit-tested).
import { FEELINGS, TOPICS, type Feeling, type TopicKey } from "./review-topics";

export const RANGES = { "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days" } as const;
export type RangeKey = keyof typeof RANGES;
export const parseRange = (v: unknown): RangeKey => (typeof v === "string" && v in RANGES ? (v as RangeKey) : "30");

export const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

export type TopicTrend = { topic: TopicKey; label: string; total: number; counts: Record<Feeling, number> };

/** Turns (topic, feeling, n) rows into one row per topic, most-mentioned first. */
export function buildTrends(rows: { topic: string; feeling: string; n: number }[]): TopicTrend[] {
  const map = new Map<TopicKey, TopicTrend>();
  for (const r of rows) {
    if (!(r.topic in TOPICS) || !(r.feeling in FEELINGS)) continue;
    const k = r.topic as TopicKey;
    const t = map.get(k) ?? { topic: k, label: TOPICS[k], total: 0, counts: { loved: 0, okay: 0, improve: 0 } };
    t.counts[r.feeling as Feeling] += r.n;
    t.total += r.n;
    map.set(k, t);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Fills missing days with zeros so the chart has no gaps. Dates are YYYY-MM-DD. */
export function fillDays(rows: { day: string; scans: number; redirects: number }[], days: number, today: string) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const out: { day: string; scans: number; redirects: number }[] = [];
  const end = new Date(`${today}T00:00:00Z`);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 86400_000).toISOString().slice(0, 10);
    out.push(byDay.get(d) ?? { day: d, scans: 0, redirects: 0 });
  }
  return out;
}

export const titleCase = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
