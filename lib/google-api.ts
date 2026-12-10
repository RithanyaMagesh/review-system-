// Raw-fetch wrappers for the Google Business Profile APIs. No Google SDKs.
import accountsFixture from "@/fixtures/accounts.json";
import locationsFixture from "@/fixtures/locations.json";
import reviewsFixture from "@/fixtures/reviews.json";
import { fetchWithBackoff } from "./http";
import { useFixtures } from "./env";

const ACCOUNTS_API = "https://mybusinessaccountmanagement.googleapis.com/v1";
const BUSINESS_INFO_API = "https://mybusinessbusinessinformation.googleapis.com/v1";
const REVIEWS_API = "https://mybusiness.googleapis.com/v4";

export type GbpReview = {
  name: string;
  reviewId: string;
  reviewer: { displayName?: string; profilePhotoUrl?: string; isAnonymous?: boolean };
  starRating: "STAR_RATING_UNSPECIFIED" | "ONE" | "TWO" | "THREE" | "FOUR" | "FIVE";
  comment?: string;
  createTime: string;
  updateTime: string;
  reviewReply?: { comment: string; updateTime: string };
};

export type ReviewsPage = {
  reviews?: GbpReview[];
  averageRating?: number;
  totalReviewCount?: number;
  nextPageToken?: string;
};

async function getJson<T>(url: string, token: string): Promise<T> {
  const res = await fetchWithBackoff(url, { headers: { Authorization: `Bearer ${token}` } });
  return res.json() as Promise<T>;
}

/** Strip "accounts/" / "locations/" prefixes. */
export const idFromName = (name: string) => name.split("/").pop()!;

export async function listAccounts(token: string) {
  if (useFixtures()) return accountsFixture;
  return getJson<{ accounts?: { name: string; accountName?: string }[] }>(`${ACCOUNTS_API}/accounts`, token);
}

export async function listLocations(token: string, accountId: string) {
  if (useFixtures()) return locationsFixture;
  const url = `${BUSINESS_INFO_API}/accounts/${accountId}/locations?readMask=name,title,metadata&pageSize=100`;
  return getJson<{ locations?: { name: string; title?: string; metadata?: { placeId?: string; mapsUri?: string } }[] }>(url, token);
}

export async function listReviews(token: string, accountId: string, locationId: string, pageToken?: string): Promise<ReviewsPage> {
  if (useFixtures()) return reviewsFixture as ReviewsPage;
  const p = new URLSearchParams({ pageSize: "50", orderBy: "updateTime desc" });
  if (pageToken) p.set("pageToken", pageToken);
  return getJson<ReviewsPage>(`${REVIEWS_API}/accounts/${accountId}/locations/${locationId}/reviews?${p}`, token);
}

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
export const starsToInt = (s: GbpReview["starRating"]) => STARS[s] ?? 0;
