import type { getRecentRedirects } from "@/lib/dashboard-data";
import { displayTz } from "@/lib/dashboard-logic";
import { FEELINGS, TOPICS, type Feeling, type TopicKey } from "@/lib/review-topics";

type Row = Awaited<ReturnType<typeof getRecentRedirects>>[number];

const tz = displayTz();
const timeFmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

/** Guests sent to Google: a table on wide screens, one stacked entry per guest on phones. */
export function GuestLedger({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="d-ledger">
      <div className="d-ch">
        <h2>{title}</h2>
        <p className="d-muted">Names only when the guest typed one</p>
      </div>
      {rows.length === 0 ? <p className="d-muted">No guests yet.</p> : (
        <table className="d-tbl">
          <thead><tr><th>When</th><th>Table</th><th>Name</th><th>What they tapped</th></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const taps = [
                ...Object.entries(r.ratings).map(([k, v]) => `${TOPICS[k as TopicKey] ?? k}: ${FEELINGS[v as Feeling] ?? v}`),
                r.dishes.join(", "),
              ].filter(Boolean);
              return (
                <tr key={i}>
                  <td className="t">{timeFmt.format(r.created_at)}</td>
                  <td className="tb">{r.table_label ?? "No table"}</td>
                  <td className={r.optional_name ? "nm" : "nm none d-muted"}>{r.optional_name ?? "Not given"}</td>
                  <td className="tp">{taps.length ? taps.map((x) => <span key={x} className="d-tap">{x}</span>) : "Wrote their own review"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
