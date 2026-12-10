// Read-only queries for the team dashboard. Nothing here writes.
import { db } from "./db";

export type Kpis = {
  avg_rating: number | null;
  total_reviews: number;
  reviews_week: number;
  reviews_month: number;
  qr_redirects_week: number;
  qr_redirects_month: number;
  qr_redirects_total: number;
  matched_reviews: number;
};

export async function getKpis(): Promise<Kpis> {
  const [r] = await db()<Kpis[]>`
    SELECT
      (SELECT ROUND(AVG(star_rating)::numeric, 2)::float FROM google_reviews) AS avg_rating,
      (SELECT COUNT(*)::int FROM google_reviews) AS total_reviews,
      (SELECT COUNT(*)::int FROM google_reviews WHERE google_create_at >= NOW() - INTERVAL '7 days') AS reviews_week,
      (SELECT COUNT(*)::int FROM google_reviews WHERE google_create_at >= date_trunc('month', NOW())) AS reviews_month,
      (SELECT COUNT(*)::int FROM qr_events WHERE created_at >= NOW() - INTERVAL '7 days') AS qr_redirects_week,
      (SELECT COUNT(*)::int FROM qr_events WHERE created_at >= date_trunc('month', NOW())) AS qr_redirects_month,
      (SELECT COUNT(*)::int FROM qr_events) AS qr_redirects_total,
      (SELECT COUNT(*)::int FROM google_reviews WHERE matched_qr_id IS NOT NULL) AS matched_reviews`;
  return r;
}

export type FeedRow = {
  review_id: string;
  reviewer_name: string;
  reviewer_photo: string | null;
  star_rating: number;
  comment: string | null;
  has_owner_reply: boolean;
  google_create_at: Date;
  google_update_at: Date;
  table_label: string | null;
};

export const PAGE_SIZE = 25;

export async function getFeed(opts: { stars?: number; page: number }): Promise<{ rows: FeedRow[]; hasMore: boolean }> {
  const sql = db();
  const starFilter = opts.stars ? sql`WHERE g.star_rating = ${opts.stars}` : sql``;
  const rows = await sql<FeedRow[]>`
    SELECT g.review_id, g.reviewer_name, g.reviewer_photo, g.star_rating, g.comment, g.has_owner_reply,
           g.google_create_at, g.google_update_at, q.table_label
    FROM google_reviews g LEFT JOIN qr_events q ON q.id = g.matched_qr_id
    ${starFilter}
    ORDER BY g.google_create_at DESC
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(opts.page - 1) * PAGE_SIZE}`;
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

export async function getTableStats() {
  return db()<{ table_label: string; redirects: number }[]>`
    SELECT COALESCE(table_label, 'No table') AS table_label, COUNT(*)::int AS redirects
    FROM qr_events WHERE created_at >= date_trunc('month', NOW())
    GROUP BY 1 ORDER BY 2 DESC LIMIT 20`;
}

export async function getConnectionStatus() {
  const [row] = await db()<{ status: string; place_id: string; updated_at: Date }[]>`
    SELECT status, place_id, updated_at FROM google_connection WHERE id = 'primary_branch'`;
  const [last] = await db()<{ synced_at: Date | null }[]>`SELECT MAX(synced_at) AS synced_at FROM google_reviews`;
  return { connection: row ?? null, lastSync: last?.synced_at ?? null };
}
