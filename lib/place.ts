import { getConnection } from "./db";

export async function getPlaceId(): Promise<string | null> {
  try {
    const conn = await getConnection();
    if (conn?.place_id) return conn.place_id;
  } catch (e) {
    console.error("Could not read google_connection:", (e as Error).message);
  }
  return process.env.GOOGLE_PLACE_ID || null;
}

export const writeReviewUrl = (placeId: string) =>
  `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
