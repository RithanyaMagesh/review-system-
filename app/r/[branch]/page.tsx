import { getPlaceId, writeReviewUrl } from "@/lib/place";
import { tableFromQuery } from "@/lib/tables";
import { ReviewFlow } from "./review-flow";
import "./guest.css";

export const dynamic = "force-dynamic";

// Every diner who scans gets this exact page and path. No star gating.
export default async function QrLanding({
  searchParams,
}: {
  params: Promise<{ branch: string }>;
  searchParams: Promise<{ table?: string | string[] }>;
}) {
  const { table } = await searchParams;
  const placeId = getPlaceId();
  const tableLabel = tableFromQuery(table);
  const name = process.env.RESTAURANT_NAME || "us";

  if (!placeId) {
    return (
      <main className="g-screen g-plain">
        <h1>Thanks for visiting</h1>
        <p>Reviews aren&apos;t set up yet. Please let our staff know.</p>
      </main>
    );
  }
  return <ReviewFlow restaurantName={name} googleUrl={writeReviewUrl(placeId)} tableLabel={tableLabel} />;
}
