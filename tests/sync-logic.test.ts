import { describe, expect, it } from "vitest";
import fixture from "@/fixtures/reviews.json";
import { pickQrMatch, planPage, toRow } from "@/lib/sync-logic";
import type { GbpReview } from "@/lib/google-api";

const reviews = fixture.reviews as GbpReview[];

describe("planPage (incremental, updateTime desc)", () => {
  it("takes everything on first sync", () => {
    const { changed, reachedKnown } = planPage(reviews, new Map());
    expect(changed.map((r) => r.review_id)).toEqual(["rev_005", "rev_004", "rev_003", "rev_002", "rev_001"]);
    expect(reachedKnown).toBe(false);
  });
  it("stops early at the first unchanged known review", () => {
    const known = new Map([
      ["rev_004", new Date("2026-12-09T08:00:00Z")],
      ["rev_003", new Date("2026-12-06T20:15:00Z")],
    ]);
    const { changed, reachedKnown } = planPage(reviews, known);
    expect(changed.map((r) => r.review_id)).toEqual(["rev_005"]);
    expect(reachedKnown).toBe(true);
  });
  it("re-syncs an edited review whose updateTime moved", () => {
    const known = new Map([
      ["rev_005", new Date("2026-12-09T19:42:10Z")],
      ["rev_004", new Date("2026-12-08T13:05:00Z")], // older than Google's updateTime → edited
    ]);
    const { changed } = planPage([reviews[1], reviews[0]], known);
    expect(changed.map((r) => r.review_id)).toEqual(["rev_004"]);
  });
});

describe("toRow", () => {
  it("maps star enums, anonymous reviewers, replies and empty comments", () => {
    expect(toRow(reviews[0])!.star_rating).toBe(5);
    expect(toRow(reviews[1])!.has_owner_reply).toBe(true);
    const anon = toRow(reviews[2])!;
    expect(anon.reviewer_name).toBe("A Google user");
    expect(anon.comment).toBeNull();
    expect(toRow({ ...reviews[0], starRating: "STAR_RATING_UNSPECIFIED" })).toBeNull();
  });
});

describe("pickQrMatch", () => {
  const at = (iso: string) => new Date(iso);
  const review = { reviewer_name: "Priya S", google_create_at: at("2026-12-09T19:42:10Z") };
  it("prefers a matching first name in the 30-minute window", () => {
    const id = pickQrMatch(review, [
      { id: "a", optional_name: null, created_at: at("2026-12-09T19:40:00Z") },
      { id: "b", optional_name: "priya", created_at: at("2026-12-09T19:20:00Z") },
    ]);
    expect(id).toBe("b");
  });
  it("falls back to the closest earlier scan and ignores scans outside the window or after the review", () => {
    expect(
      pickQrMatch(review, [
        { id: "old", optional_name: null, created_at: at("2026-12-09T19:00:00Z") },
        { id: "near", optional_name: "Ravi", created_at: at("2026-12-09T19:35:00Z") },
        { id: "after", optional_name: null, created_at: at("2026-12-09T19:45:00Z") },
      ]),
    ).toBe("near");
    expect(pickQrMatch(review, [{ id: "old", optional_name: null, created_at: at("2026-12-09T18:00:00Z") }])).toBeNull();
  });
});
