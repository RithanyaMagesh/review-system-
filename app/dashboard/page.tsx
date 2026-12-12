import Link from "next/link";
import { requireTeam } from "@/lib/auth";
import { getDaily, getRecentRedirects, getSummary, getTables, getTrends } from "@/lib/dashboard-data";
import { parseRange, pct, RANGES, titleCase } from "@/lib/dashboard-logic";
import { getPlaceId, manageReviewsUrl, publicReviewsUrl } from "@/lib/place";
import { FEELINGS, TOPICS, type TopicKey } from "@/lib/review-topics";

export const dynamic = "force-dynamic";

// Shows only our own QR data. We can't see whether a guest pressed Post on Google,
// so the last step is always called "Sent to Google", never "reviews".

const tz = process.env.TZ_DISPLAY ?? "Asia/Kolkata";
const timeFmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: tz });
const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireTeam();
  const range = parseRange((await searchParams).range);
  const days = Number(range);

  const [summary, tables, daily, trends, recent] = await Promise.all([
    getSummary(days), getTables(days), getDaily(days), getTrends(days), getRecentRedirects(),
  ]);
  const placeId = getPlaceId();
  const maxDay = Math.max(1, ...daily.map((d) => d.scans));

  const maxDish = Math.max(1, ...trends.dishes.map((d) => d.n));
  const name = process.env.RESTAURANT_NAME ?? "Our restaurant";
  const from = new Date(Date.now() - (days - 1) * 86400_000);
  const spanFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: tz });

  return (
    <div className="d-shell">
      <aside className="d-side pattern gold">
        <div className="d-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={48} height={48} />
          <div>
            <p className="d-bn">{name}</p>
            <p className="d-bs">Guest reviews</p>
          </div>
        </div>
        <nav className="d-nav" aria-label="Dashboard">
          <a className="on" href="/dashboard" aria-current="page">Overview</a>
          <form method="post" action="/api/dashboard/logout">
            <button type="submit">Sign out</button>
          </form>
        </nav>
        <div className="d-side-foot">
          <p>Real reviews, replies and ratings live in Google Business Profile.</p>
          <a className="d-gbtn" href={manageReviewsUrl()} target="_blank" rel="noopener noreferrer">Manage Google Reviews</a>
          <span className="d-ext">Opens Google Business Profile in a new tab</span>
        </div>
      </aside>

      <main className="d-main pattern">
        <header className="d-top">
          <div>
            <h1>{RANGES[range]}</h1>
            <p className="d-subline">{spanFmt.format(from)} to {spanFmt.format(new Date())}</p>
          </div>
          <nav className="d-range" aria-label="Date range">
            {Object.keys(RANGES).map((k) => (
              <Link key={k} className={k === range ? "on" : undefined} aria-current={k === range ? "page" : undefined} href={`?range=${k}`}>{k} days</Link>
            ))}
          </nav>
        </header>

        <section className="d-kpis" aria-label="Summary">
          <div className="d-kpi"><span>QR scans</span><strong>{summary.scans}</strong><small>guests opened the review page</small></div>
          <div className="d-kpi"><span>Used the AI draft</span><strong>{summary.drafted}</strong><small>{pct(summary.drafted, summary.scans)}% of scans</small></div>
          <div className="d-kpi hero"><span>Sent to Google</span><strong>{summary.redirected}</strong><small>{pct(summary.redirected, summary.scans)}% of scans tapped Copy and open Google</small></div>
          <p className="d-kpi-note">
            Sent to Google counts taps, not posted reviews. Guests post from their own account, so the real count is in{" "}
            <a href={manageReviewsUrl()} target="_blank" rel="noopener noreferrer">Google Business Profile</a>
            {placeId && <>. You can also <a href={publicReviewsUrl(placeId)} target="_blank" rel="noopener noreferrer">see the public reviews</a></>}.
          </p>
        </section>

        <div className="d-row">
          <section className="d-card">
            <div className="d-ch">
              <h2>Scans by day</h2>
              <p className="d-legend"><i className="d-sw scan" />Scans <i className="d-sw sent" />Sent to Google</p>
            </div>
            <div className="d-bars" role="img" aria-label="Daily QR scans and guests sent to Google">
              {daily.map((d) => (
                <div key={d.day} className="d-bar" title={`${d.day}: ${d.scans} scans, ${d.redirects} sent to Google`}>
                  <div className="d-b-scan" style={{ height: `${(d.scans / maxDay) * 100}%` }}>
                    <div className="d-b-sent" style={{ height: `${d.scans ? (d.redirects / d.scans) * 100 : 0}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="d-axis"><span>{dayFmt.format(new Date(daily[0].day))}</span><span>{dayFmt.format(new Date(daily.at(-1)!.day))}</span></div>
          </section>

          <section className="d-card">
            <div className="d-ch"><h2>By table</h2></div>
            {tables.length === 0 ? <p className="d-muted">No scans in this period.</p> : (
              <table className="d-tbl">
                <thead><tr><th>Table</th><th className="num">Scans</th><th className="num">Sent</th><th>Rate</th></tr></thead>
                <tbody>
                  {tables.map((t) => (
                    <tr key={t.table_label}>
                      <td>{t.table_label}</td>
                      <td className="num">{t.scans}</td>
                      <td className="num">{t.redirected}</td>
                      <td><div className="d-rate"><span className="d-track"><span style={{ width: `${pct(t.redirected, t.scans)}%` }} /></span><b>{pct(t.redirected, t.scans)}%</b></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <div className="d-row">
          <section className="d-card">
            <div className="d-ch">
              <h2>What guests tapped</h2>
              <p className="d-legend"><i className="d-sw loved" />{FEELINGS.loved} <i className="d-sw okay" />{FEELINGS.okay} <i className="d-sw improve" />{FEELINGS.improve}</p>
            </div>
            <p className="d-aside">From the choices guests made before their draft was written. Not their Google star rating.</p>
            {trends.topics.length === 0 ? <p className="d-muted">Nothing yet.</p> : trends.topics.map((t) => (
              <div key={t.topic} className="d-trend">
                <div className="d-th"><span>{TOPICS[t.topic as TopicKey]}</span><small>{t.total} guests</small></div>
                <div className="d-stack" aria-label={`${t.label}: ${t.counts.loved} loved, ${t.counts.okay} okay, ${t.counts.improve} could be better`}>
                  {(["loved", "okay", "improve"] as const).map((f) => t.counts[f] > 0 && (
                    <span key={f} className={f} style={{ width: `${(t.counts[f] / t.total) * 100}%` }}>{pct(t.counts[f], t.total)}%</span>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section className="d-card">
            <div className="d-ch"><h2>Dishes mentioned</h2></div>
            {trends.dishes.length === 0 ? <p className="d-muted">Nothing yet.</p> : (
              <ul className="d-dishes">
                {trends.dishes.map((d) => (
                  <li key={d.dish}><span>{titleCase(d.dish)}</span><i style={{ width: `${(d.n / maxDish) * 100}%` }} /><b>{d.n}</b></li>
                ))}
              </ul>
            )}
            {trends.occasions.length > 0 && (
              <>
                <h3 className="d-sub2">Who they came with</h3>
                <table className="d-tbl"><tbody>{trends.occasions.map((o) => <tr key={o.occasion}><td>{o.occasion}</td><td className="num">{o.n}</td></tr>)}</tbody></table>
              </>
            )}
          </section>
        </div>

        <section className="d-ledger">
          <div className="d-ch">
            <h2>Recently sent to Google</h2>
            <p className="d-muted">Names only when the guest typed one</p>
          </div>
          {recent.length === 0 ? <p className="d-muted">No guests yet.</p> : (
            <table className="d-tbl">
              <thead><tr><th>When</th><th>Table</th><th>Name</th><th>What they tapped</th></tr></thead>
              <tbody>
                {recent.map((r, i) => {
                  const taps = [
                    ...Object.entries(r.ratings).map(([k, v]) => `${TOPICS[k as TopicKey] ?? k}: ${FEELINGS[v as keyof typeof FEELINGS] ?? v}`),
                    r.dishes.join(", "),
                  ].filter(Boolean);
                  return (
                    <tr key={i}>
                      <td className="t">{timeFmt.format(r.created_at)}</td>
                      <td>{r.table_label ?? "No table"}</td>
                      <td className={r.optional_name ? undefined : "d-muted"}>{r.optional_name ?? "Not given"}</td>
                      <td>{taps.length ? taps.map((x) => <span key={x} className="d-tap">{x}</span>) : "Wrote their own review"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}
