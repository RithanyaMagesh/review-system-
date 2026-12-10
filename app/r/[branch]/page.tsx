import { getPlaceId, writeReviewUrl } from "@/lib/place";
import { ReviewFlow } from "./review-flow";

export const dynamic = "force-dynamic";

// Every diner who scans gets this exact page and path. No star gating.
export default async function QrLanding({
  searchParams,
}: {
  params: Promise<{ branch: string }>;
  searchParams: Promise<{ table?: string }>;
}) {
  const { table } = await searchParams;
  const placeId = await getPlaceId();
  const tableLabel = table ? `Table ${String(table).replace(/[^\w -]/g, "").slice(0, 10)}` : null;
  const name = process.env.RESTAURANT_NAME ?? "us";

  if (!placeId) {
    return (
      <main className="wrap">
        <h1>Thanks for visiting!</h1>
        <p className="muted">Reviews aren't set up yet. Please let our staff know.</p>
      </main>
    );
  }
  return <ReviewFlow restaurantName={name} googleUrl={writeReviewUrl(placeId)} tableLabel={tableLabel} />;
}
