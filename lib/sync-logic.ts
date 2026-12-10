// Pure helpers for the incremental review sync (unit-tested, no I/O).
import { starsToInt, type GbpReview } from "./google-api";

export type ReviewRow = {
  review_id: string;
  reviewer_name: string;
  reviewer_photo: string | null;
  star_rating: number;
  comment: string | null;
  has_owner_reply: boolean;
  google_create_at: Date;
  google_update_at: Date;
};

export function toRow(r: GbpReview): ReviewRow | null {
  const stars = starsToInt(r.starRating);
  if (stars < 1) return null;
  return {
    review_id: r.reviewId,
    reviewer_name: r.reviewer?.isAnonymous ? "A Google user" : r.reviewer?.displayName || "A Google user",
    reviewer_photo: r.reviewer?.profilePhotoUrl ?? null,
    star_rating: stars,
    comment: r.comment?.trim() || null,
    has_owner_reply: !!r.reviewReply,
    google_create_at: new Date(r.createTime),
    google_update_at: new Date(r.updateTime),
  };
}

/**
 * Walks reviews (newest updateTime first) and returns the ones that are new or
 * edited. Stops at the first review we already have with the same updateTime:
 * everything after it in updateTime-desc order is unchanged too.
 */
export function planPage(reviews: GbpReview[], known: Map<string, Date>): { changed: ReviewRow[]; reachedKnown: boolean } {
  const changed: ReviewRow[] = [];
  for (const r of reviews) {
    const prev = known.get(r.reviewId);
    if (prev && prev.getTime() === new Date(r.updateTime).getTime()) return { changed, reachedKnown: true };
    const row = toRow(r);
    if (row) changed.push(row);
  }
  return { changed, reachedKnown: false };
}

export type QrCandidate = { id: string; optional_name: string | null; created_at: Date };
export const MATCH_WINDOW_MS = 30 * 60 * 1000;

const firstToken = (s: string) => s.trim().toLowerCase().split(/\s+/)[0] ?? "";

/**
 * Heuristic: link a review to a QR redirect logged in the 30 minutes before it
 * was posted. Prefers a self-tagged name that matches the reviewer's first
 * name, otherwise the closest earlier scan. Returns null when nothing fits.
 */
export function pickQrMatch(review: Pick<ReviewRow, "reviewer_name" | "google_create_at">, candidates: QrCandidate[]): string | null {
  const t = review.google_create_at.getTime();
  const inWindow = candidates
    .filter((c) => c.created_at.getTime() <= t && t - c.created_at.getTime() <= MATCH_WINDOW_MS)
    .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
  if (inWindow.length === 0) return null;
  const name = firstToken(review.reviewer_name);
  const byName = name ? inWindow.find((c) => c.optional_name && firstToken(c.optional_name) === name) : undefined;
  return (byName ?? inWindow[0]).id;
}
