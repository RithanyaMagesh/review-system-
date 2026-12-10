import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getConnectionStatus, getFeed, getKpis, getTableStats } from "@/lib/dashboard-data";
import { useFixtures } from "@/lib/env";

export const dynamic = "force-dynamic";

// Strictly read-only: no reply, edit or delete actions exist anywhere in the app.

const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: process.env.TZ_DISPLAY ?? "Asia/Kolkata" });
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

const GOOGLE_MESSAGES: Record<string, string> = {
  connected: "Google Business Profile connected. Reviews will appear after the next sync (within 20 minutes).",
  denied: "Google connection was cancelled.",
  bad_state: "That sign-in link expired. Please try connecting again.",
  no_refresh_token: "Google didn't return offline access. Remove the app from your Google account permissions and connect again.",
  no_account: "No Business Profile account was found for that Google login.",
  no_location: "No verified location with a Place ID was found on that account.",
  error: "Something went wrong while connecting Google. Please try again.",
};

export default async function ReviewsDashboard({
  searchParams,
}: {
  searchParams: Promise<{ stars?: string; page?: string; google?: string }>;
}) {
  const role = await requireRole("staff");
  const sp = await searchParams;
  const starFilter = Number(sp.stars) >= 1 && Number(sp.stars) <= 5 ? Number(sp.stars) : undefined;
  const page = Math.max(1, Math.floor(Number(sp.page) || 1));

  const [kpis, feed, tables, status] = await Promise.all([getKpis(), getFeed({ stars: starFilter, page }), getTableStats(), getConnectionStatus()]);
  const placeId = status.connection?.place_id ?? process.env.GOOGLE_PLACE_ID;
  const googleReviewsUrl = placeId ? `https://search.google.com/local/reviews?placeid=${encodeURIComponent(placeId)}` : null;
  const qs = (p: Record<string, string | number | undefined>) =>
    "?" + new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();

  return (
    <main className="wrap wide">
      <div className="topbar">
        <h1>Google reviews</h1>
        <form method="post" action="/api/dashboard/logout">
          <span className="muted small">Signed in as {role}</span> <button className="link" type="submit">Sign out</button>
        </form>
      </div>

      {sp.google && GOOGLE_MESSAGES[sp.google] && <p className="banner info">{GOOGLE_MESSAGES[sp.google]}</p>}
      {useFixtures() && <p className="banner info">Demo mode: reviews come from sample data until Google API access is approved.</p>}
      {!useFixtures() && (!status.connection || status.connection.status === "DISCONNECTED") && (
        <p className="banner warn">
          {status.connection ? "Google connection lost. Reviews have stopped syncing." : "Google Business Profile is not connected yet."}{" "}
          {role === "manager" ? <a href="/api/auth/google/start">Connect Google</a> : "Please ask the manager to reconnect."}
        </p>
      )}

      <section className="kpis">
        <div className="kpi"><span>Average rating</span><strong>{kpis.avg_rating?.toFixed(1) ?? "–"}</strong></div>
        <div className="kpi"><span>Total reviews</span><strong>{kpis.total_reviews}</strong></div>
        <div className="kpi"><span>New this week</span><strong>{kpis.reviews_week}</strong></div>
        <div className="kpi"><span>New this month</span><strong>{kpis.reviews_month}</strong></div>
        <div className="kpi"><span>QR → Google this week</span><strong>{kpis.qr_redirects_week}</strong></div>
        <div className="kpi"><span>QR → Google this month</span><strong>{kpis.qr_redirects_month}</strong></div>
      </section>

      <div className="grid">
        <section>
          <div className="filters">
            <Link className={!starFilter ? "chip on" : "chip"} href={qs({})}>All</Link>
            {[5, 4, 3, 2, 1].map((n) => (
              <Link key={n} className={starFilter === n ? "chip on" : "chip"} href={qs({ stars: n })}>{n}★</Link>
            ))}
          </div>

          {feed.rows.length === 0 && <p className="muted">No reviews yet.</p>}
          <ul className="feed">
            {feed.rows.map((r) => (
              <li key={r.review_id} className="card review">
                <div className="review-head">
                  {r.reviewer_photo ? <img src={r.reviewer_photo} alt="" width={36} height={36} referrerPolicy="no-referrer" /> : <div className="avatar">{r.reviewer_name[0]}</div>}
                  <div>
                    <strong>{r.reviewer_name}</strong>
                    <div className={`stars s${r.star_rating}`} aria-label={`${r.star_rating} stars`}>{stars(r.star_rating)}</div>
                  </div>
                  <div className="meta">
                    <time>{fmt.format(r.google_create_at)}</time>
                    {r.google_update_at.getTime() !== r.google_create_at.getTime() && <span className="badge">Edited</span>}
                    {r.table_label && <span className="badge table" title="Probable match from a QR scan">{r.table_label}?</span>}
                    {r.has_owner_reply && <span className="badge">Replied</span>}
                  </div>
                </div>
                {r.comment ? <p>{r.comment}</p> : <p className="muted">Rating only, no text.</p>}
                {googleReviewsUrl && <a className="small" href={googleReviewsUrl} target="_blank" rel="noopener noreferrer">View on Google ↗</a>}
              </li>
            ))}
          </ul>

          <div className="pager">
            {page > 1 && <Link href={qs({ stars: starFilter, page: page - 1 })}>← Newer</Link>}
            {feed.hasMore && <Link href={qs({ stars: starFilter, page: page + 1 })}>Older →</Link>}
          </div>
        </section>

        <aside>
          <section className="card">
            <h2>QR redirects by table (this month)</h2>
            {tables.length === 0 ? <p className="muted">No scans yet.</p> : (
              <table>
                <tbody>
                  {tables.map((t) => (
                    <tr key={t.table_label}><td>{t.table_label}</td><td className="num">{t.redirects}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="muted small">
              {kpis.matched_reviews} of {kpis.total_reviews} reviews matched to a QR scan (best guess, within 30 minutes).
            </p>
          </section>
          <section className="card small muted">
            Last sync: {status.lastSync ? fmt.format(status.lastSync) : "never"}. Reviews refresh every 20 minutes.
            Replies are managed in Google Business Profile, not here.
          </section>
        </aside>
      </div>
    </main>
  );
}
