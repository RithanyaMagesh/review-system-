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

  return (
    <main className="wrap wide">
      <div className="topbar">
        <h1>{process.env.RESTAURANT_NAME ?? "QR reviews"}</h1>
        <div className="actions-top">
          <a className="btn-primary" href={manageReviewsUrl()} target="_blank" rel="noopener noreferrer">Manage Google Reviews ↗</a>
          <form method="post" action="/api/dashboard/logout"><button className="link" type="submit">Sign out</button></form>
        </div>
      </div>

      <nav className="filters" aria-label="Date range">
        {Object.entries(RANGES).map(([k, label]) => (
          <Link key={k} className={k === range ? "chip on" : "chip"} href={`?range=${k}`}>{label}</Link>
        ))}
      </nav>

      <section className="kpis">
        <div className="kpi"><span>QR scans</span><strong>{summary.scans}</strong><small>guests who opened the page</small></div>
        <div className="kpi"><span>Used the AI draft</span><strong>{summary.drafted}</strong><small>{pct(summary.drafted, summary.scans)}% of scans</small></div>
        <div className="kpi"><span>Sent to Google</span><strong>{summary.redirected}</strong><small>{pct(summary.redirected, summary.scans)}% of scans tapped the button</small></div>
      </section>
      <p className="banner info">
        &ldquo;Sent to Google&rdquo; means the guest tapped <em>Copy &amp; open Google</em>. We can&rsquo;t see whether they pressed Post.
        Reviews that were actually posted are only in your Google Business Profile.{" "}
        <a href={manageReviewsUrl()} target="_blank" rel="noopener noreferrer">Open it</a>
        {placeId && <> or <a href={publicReviewsUrl(placeId)} target="_blank" rel="noopener noreferrer">see the public reviews</a></>}.
      </p>

      <div className="grid">
        <section className="card">
          <h2>Scans per day</h2>
          <div className="bars" role="img" aria-label="Daily QR scans and guests sent to Google">
            {daily.map((d) => (
              <div key={d.day} className="bar" title={`${d.day}: ${d.scans} scans, ${d.redirects} sent to Google`}>
                <div className="bar-scan" style={{ height: `${(d.scans / maxDay) * 100}%` }}>
                  <div className="bar-sent" style={{ height: `${d.scans ? (d.redirects / d.scans) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="bar-axis"><span>{dayFmt.format(new Date(daily[0].day))}</span><span>{dayFmt.format(new Date(daily.at(-1)!.day))}</span></div>
          <p className="legend"><i className="sw scan" /> Scans <i className="sw sent" /> Sent to Google</p>
        </section>

        <section className="card">
          <h2>By table</h2>
          {tables.length === 0 ? <p className="muted">No scans in this period.</p> : (
            <table>
              <thead><tr><th>Table</th><th className="num">Scans</th><th className="num">Sent to Google</th><th className="num">Rate</th></tr></thead>
              <tbody>
                {tables.map((t) => (
                  <tr key={t.table_label}>
                    <td>{t.table_label}</td><td className="num">{t.scans}</td><td className="num">{t.redirected}</td>
                    <td className="num">{pct(t.redirected, t.scans)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <div className="grid">
        <section className="card">
          <h2>What guests tapped</h2>
          <p className="muted small">From the choices guests made before their review was drafted. This is not their Google star rating.</p>
          {trends.topics.length === 0 ? <p className="muted">Nothing yet.</p> : trends.topics.map((t) => (
            <div key={t.topic} className="trend">
              <div className="trend-head"><span>{TOPICS[t.topic as TopicKey]}</span><span className="muted small">{t.total} guests</span></div>
              <div className="stack" aria-label={`${t.label}: ${t.counts.loved} loved, ${t.counts.okay} okay, ${t.counts.improve} could be better`}>
                {(["loved", "okay", "improve"] as const).map((f) => t.counts[f] > 0 && (
                  <div key={f} className={`seg-${f}`} style={{ width: `${pct(t.counts[f], t.total)}%` }}>{pct(t.counts[f], t.total)}%</div>
                ))}
              </div>
            </div>
          ))}
          <p className="legend"><i className="sw loved" /> {FEELINGS.loved} <i className="sw okay" /> {FEELINGS.okay} <i className="sw improve" /> {FEELINGS.improve}</p>
        </section>

        <section className="card">
          <h2>Dishes mentioned</h2>
          {trends.dishes.length === 0 ? <p className="muted">Nothing yet.</p> : (
            <table><tbody>{trends.dishes.map((d) => <tr key={d.dish}><td>{titleCase(d.dish)}</td><td className="num">{d.n}</td></tr>)}</tbody></table>
          )}
          {trends.occasions.length > 0 && (
            <>
              <h2 className="sub">Occasions</h2>
              <table><tbody>{trends.occasions.map((o) => <tr key={o.occasion}><td>{o.occasion}</td><td className="num">{o.n}</td></tr>)}</tbody></table>
            </>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Recently sent to Google</h2>
        {recent.length === 0 ? <p className="muted">No guests yet.</p> : (
          <table>
            <thead><tr><th>When</th><th>Table</th><th>Name</th><th>What they tapped</th></tr></thead>
            <tbody>
              {recent.map((r, i) => (
                <tr key={i}>
                  <td className="nowrap">{timeFmt.format(r.created_at)}</td>
                  <td>{r.table_label ?? "–"}</td>
                  <td>{r.optional_name ?? "–"}</td>
                  <td className="small">
                    {[
                      ...Object.entries(r.ratings).map(([k, v]) => `${TOPICS[k as TopicKey] ?? k}: ${FEELINGS[v as keyof typeof FEELINGS] ?? v}`),
                      ...r.dishes,
                    ].join(" · ") || "Wrote their own"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
