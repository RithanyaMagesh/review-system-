// Read-only queries over our own QR funnel data. Google reviews are not read or stored.
import { db } from "./db";
import { buildTrends, fillDays } from "./dashboard-logic";

const TZ = () => process.env.TZ_DISPLAY || "Asia/Kolkata";

export async function getSummary(days: number) {
  const [r] = await db()<{ scans: number; drafted: number; redirected: number; ai_drafts: number; own_words: number }[]>`
    SELECT
      COUNT(DISTINCT visit_id) FILTER (WHERE event = 'scan')::int AS scans,
      COUNT(DISTINCT visit_id) FILTER (WHERE event = 'draft')::int AS drafted,
      COUNT(DISTINCT visit_id) FILTER (WHERE event = 'redirect')::int AS redirected,
      COUNT(DISTINCT visit_id) FILTER (WHERE event = 'redirect' AND draft_source IN ('ai', 'local'))::int AS ai_drafts,
      COUNT(DISTINCT visit_id) FILTER (WHERE event = 'redirect' AND draft_source = 'manual')::int AS own_words
    FROM qr_events WHERE created_at >= NOW() - make_interval(days => ${days})`;
  return r;
}

export async function getTables(days: number) {
  return db()<{ table_label: string; scans: number; redirected: number; last_seen: Date }[]>`
    SELECT COALESCE(table_label, 'No table') AS table_label,
           COUNT(DISTINCT visit_id) FILTER (WHERE event = 'scan')::int AS scans,
           COUNT(DISTINCT visit_id) FILTER (WHERE event = 'redirect')::int AS redirected,
           MAX(created_at) AS last_seen
    FROM qr_events WHERE created_at >= NOW() - make_interval(days => ${days})
    GROUP BY 1 ORDER BY scans DESC, table_label LIMIT 50`;
}

export async function getDaily(days: number) {
  const span = Math.min(days, 30);
  const tz = TZ();
  const rows = await db()<{ day: string; scans: number; redirects: number }[]>`
    SELECT to_char((created_at AT TIME ZONE ${tz})::date, 'YYYY-MM-DD') AS day,
           COUNT(DISTINCT visit_id) FILTER (WHERE event = 'scan')::int AS scans,
           COUNT(DISTINCT visit_id) FILTER (WHERE event = 'redirect')::int AS redirects
    FROM qr_events
    WHERE created_at >= ((NOW() AT TIME ZONE ${tz})::date - ${span - 1}::int) AT TIME ZONE ${tz}
    GROUP BY 1`;
  const [{ today }] = await db()<{ today: string }[]>`SELECT to_char((NOW() AT TIME ZONE ${tz})::date, 'YYYY-MM-DD') AS today`;
  return fillDays(rows, span, today);
}

// Uses each visit's latest choices, so a guest who regenerates a draft is counted once.
const latestChoices = (days: number) => db()`
  SELECT DISTINCT ON (visit_id) visit_id, ratings, dishes, occasion
  FROM qr_events
  WHERE event IN ('draft', 'redirect') AND created_at >= NOW() - make_interval(days => ${days})
    AND (ratings <> '{}'::jsonb OR cardinality(dishes) > 0 OR occasion IS NOT NULL)
  ORDER BY visit_id, created_at DESC`;

export async function getTrends(days: number) {
  const sql = db();
  const [topics, dishes, occasions] = await Promise.all([
    sql<{ topic: string; feeling: string; n: number }[]>`
      WITH latest AS (${latestChoices(days)})
      SELECT r.key AS topic, r.value AS feeling, COUNT(*)::int AS n
      FROM latest, jsonb_each_text(latest.ratings) r GROUP BY 1, 2`,
    sql<{ dish: string; n: number }[]>`
      WITH latest AS (${latestChoices(days)})
      SELECT lower(trim(d)) AS dish, COUNT(*)::int AS n
      FROM latest, unnest(latest.dishes) d GROUP BY 1 ORDER BY n DESC, dish LIMIT 10`,
    sql<{ occasion: string; n: number }[]>`
      WITH latest AS (${latestChoices(days)})
      SELECT occasion, COUNT(*)::int AS n FROM latest WHERE occasion IS NOT NULL GROUP BY 1 ORDER BY n DESC`,
  ]);
  return { topics: buildTrends(topics), dishes, occasions };
}

export async function getRecentRedirects(limit = 15) {
  return db()<{ created_at: Date; table_label: string | null; optional_name: string | null; ratings: Record<string, string>; dishes: string[] }[]>`
    SELECT created_at, table_label, optional_name, ratings, dishes
    FROM qr_events WHERE event = 'redirect' ORDER BY created_at DESC LIMIT ${limit}`;
}
