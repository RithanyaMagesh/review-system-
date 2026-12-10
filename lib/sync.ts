import { db, getConnection } from "./db";
import { getAccessToken } from "./google-auth";
import { listReviews } from "./google-api";
import { useFixtures } from "./env";
import { planPage, pickQrMatch, MATCH_WINDOW_MS, type QrCandidate, type ReviewRow } from "./sync-logic";
import accounts from "@/fixtures/accounts.json";
import locations from "@/fixtures/locations.json";

const MAX_PAGES = 20; // backfill cap per run (1,000 reviews); the next run continues

async function resolveTarget() {
  const conn = await getConnection();
  if (!conn && useFixtures()) {
    // Dev mode before OAuth exists: read fixture ids.
    return {
      token: "fixture-token",
      accountId: accounts.accounts[0].name.split("/").pop()!,
      locationId: locations.locations[0].name.split("/").pop()!,
    };
  }
  const { token, conn: c } = await getAccessToken();
  return { token, accountId: c.account_id, locationId: c.location_id };
}

export async function syncReviews() {
  const sql = db();
  const { token, accountId, locationId } = await resolveTarget();

  let pageToken: string | undefined;
  let upserted = 0;
  let matched = 0;
  let pages = 0;

  do {
    const page = await listReviews(token, accountId, locationId, pageToken);
    pages++;
    const reviews = page.reviews ?? [];
    const ids = reviews.map((r) => r.reviewId);
    const knownRows = ids.length
      ? await sql<{ review_id: string; google_update_at: Date; matched_qr_id: string | null }[]>`
          SELECT review_id, google_update_at, matched_qr_id FROM google_reviews WHERE review_id IN ${sql(ids)}`
      : [];
    const known = new Map(knownRows.map((r) => [r.review_id, r.google_update_at]));
    const alreadyMatched = new Set(knownRows.filter((r) => r.matched_qr_id).map((r) => r.review_id));

    const { changed, reachedKnown } = planPage(reviews, known);
    for (const row of changed) {
      const qrId = alreadyMatched.has(row.review_id) ? null : await findQrMatch(row);
      await upsert(row, qrId);
      upserted++;
      if (qrId) matched++;
    }

    if (reachedKnown) break;
    pageToken = page.nextPageToken;
  } while (pageToken && pages < MAX_PAGES && !useFixtures());

  return { upserted, matched, pages };
}

async function findQrMatch(row: ReviewRow): Promise<string | null> {
  const sql = db();
  const from = new Date(row.google_create_at.getTime() - MATCH_WINDOW_MS);
  const candidates = await sql<QrCandidate[]>`
    SELECT q.id, q.optional_name, q.created_at FROM qr_events q
    WHERE q.created_at BETWEEN ${from} AND ${row.google_create_at}
      AND NOT EXISTS (SELECT 1 FROM google_reviews g WHERE g.matched_qr_id = q.id)`;
  return pickQrMatch(row, candidates);
}

async function upsert(row: ReviewRow, qrId: string | null) {
  await db()`
    INSERT INTO google_reviews (review_id, reviewer_name, reviewer_photo, star_rating, comment, has_owner_reply,
                                google_create_at, google_update_at, matched_qr_id, synced_at)
    VALUES (${row.review_id}, ${row.reviewer_name}, ${row.reviewer_photo}, ${row.star_rating}, ${row.comment},
            ${row.has_owner_reply}, ${row.google_create_at}, ${row.google_update_at}, ${qrId}, NOW())
    ON CONFLICT (review_id) DO UPDATE SET
      reviewer_name = EXCLUDED.reviewer_name,
      reviewer_photo = EXCLUDED.reviewer_photo,
      star_rating = EXCLUDED.star_rating,
      comment = EXCLUDED.comment,
      has_owner_reply = EXCLUDED.has_owner_reply,
      google_update_at = EXCLUDED.google_update_at,
      matched_qr_id = COALESCE(google_reviews.matched_qr_id, EXCLUDED.matched_qr_id),
      synced_at = NOW()`;
}
