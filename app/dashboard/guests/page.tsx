import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import { requireTeam } from "@/lib/auth";
import { getRecentRedirects, getSummary, getTrends } from "@/lib/dashboard-data";
import { parseRange, pct, RANGES, titleCase } from "@/lib/dashboard-logic";
import { FEELINGS, TOPICS, type TopicKey } from "@/lib/review-topics";

export const dynamic = "force-dynamic";

const tz = process.env.TZ_DISPLAY ?? "Asia/Kolkata";
const timeFmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

// What guests chose before their draft was written. Their actual Google reviews live in Business Profile.
export default async function GuestsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireTeam();
  const range = parseRange((await searchParams).range);
  const days = Number(range);
  const [summary, trends, recent] = await Promise.all([getSummary(days), getTrends(days), getRecentRedirects(50)]);
  const maxDish = Math.max(1, ...trends.dishes.map((d) => d.n));
  const maxWho = Math.max(1, ...trends.occasions.map((o) => o.n));
  const needsWork = trends.topics
    .filter((t) => t.total >= 3)
    .map((t) => ({ ...t, share: pct(t.counts.improve, t.total) }))
    .filter((t) => t.share > 0)
    .sort((a, b) => b.share - a.share)
    .slice(0, 3);

  return (
    <DashboardShell active="guests">
      <header className="d-top">
        <div>
          <h1>What guests say</h1>
          <p className="d-subline">From the choices guests tapped. This is not their Google star rating.</p>
        </div>
        <nav className="d-range" aria-label="Date range">
          {Object.keys(RANGES).map((k) => (
            <Link key={k} className={k === range ? "on" : undefined} aria-current={k === range ? "page" : undefined} href={`?range=${k}`}>{k} days</Link>
          ))}
        </nav>
      </header>

      <section className="d-kpis" aria-label="Summary">
        <div className="d-kpi"><span>Guests who tapped choices</span><strong>{summary.drafted}</strong><small>asked for an AI draft</small></div>
        <div className="d-kpi"><span>Wrote their own</span><strong>{summary.own_words}</strong><small>skipped the draft and typed it themselves</small></div>
        <div className="d-kpi hero"><span>Sent to Google</span><strong>{summary.redirected}</strong><small>tapped Copy and open Google</small></div>
        <p className="d-kpi-note">
          {needsWork.length > 0
            ? <>Most often marked <b>Could be better</b>: {needsWork.map((t) => `${TOPICS[t.topic as TopicKey]} (${t.share}%)`).join(", ")}.</>
            : "Nothing has been marked Could be better often enough to call out yet."}
        </p>
      </section>

      <div className="d-row">
        <section className="d-card">
          <div className="d-ch">
            <h2>By topic</h2>
            <p className="d-legend"><i className="d-sw loved" />{FEELINGS.loved} <i className="d-sw okay" />{FEELINGS.okay} <i className="d-sw improve" />{FEELINGS.improve}</p>
          </div>
          {trends.topics.length === 0 ? <p className="d-muted">Nothing yet.</p> : trends.topics.map((t) => (
            <div key={t.topic} className="d-trend">
              <div className="d-th"><span>{TOPICS[t.topic as TopicKey]}</span><small>{t.total} {t.total === 1 ? "guest" : "guests"}</small></div>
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
          <h3 className="d-sub2">Who they came with</h3>
          {trends.occasions.length === 0 ? <p className="d-muted">Nothing yet.</p> : (
            <ul className="d-dishes">
              {trends.occasions.map((o) => (
                <li key={o.occasion}><span>{o.occasion}</span><i style={{ width: `${(o.n / maxWho) * 100}%` }} /><b>{o.n}</b></li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="d-ledger">
        <div className="d-ch">
          <h2>Last 50 guests sent to Google</h2>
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
    </DashboardShell>
  );
}
