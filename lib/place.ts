/** Public "write a review" link for the restaurant. Set GOOGLE_PLACE_ID once. */
export function getPlaceId(): string | null {
  return process.env.GOOGLE_PLACE_ID || null;
}

export const writeReviewUrl = (placeId: string) =>
  `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;

export const publicReviewsUrl = (placeId: string) =>
  `https://search.google.com/local/reviews?placeid=${encodeURIComponent(placeId)}`;

/** Where "Manage Google Reviews" goes: the owner's Business Profile, where reviews are read and answered. */
export const manageReviewsUrl = () => process.env.GOOGLE_BUSINESS_PROFILE_URL || "https://business.google.com/";
