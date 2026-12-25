import { headers } from "next/headers";
import QRCode from "qrcode";
import { DashboardShell } from "@/components/dashboard-shell";
import { requireTeam } from "@/lib/auth";
import { getTables } from "@/lib/dashboard-data";
import { pct } from "@/lib/dashboard-logic";
import { parseTables, tableLink } from "@/lib/tables";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";

// The base address printed on the codes. Set PUBLIC_BASE_URL to the final domain before printing.
async function baseUrl() {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function TablesPage({ searchParams }: { searchParams: Promise<{ tables?: string }> }) {
  await requireTeam();
  const { tables: asked } = await searchParams;
  const spec = asked ?? (process.env.TABLES?.trim() || "1-12");
  const labels = parseTables(spec);
  const base = await baseUrl();
  const name = process.env.RESTAURANT_NAME || "Our restaurant";
  const usingFallbackBase = !process.env.PUBLIC_BASE_URL;

  const [stats, codes] = await Promise.all([
    getTables(30, 1000),
    Promise.all(
      labels.map(async (label) => {
        const url = tableLink(base, label);
        const svg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#2a1712", light: "#00000000" } });
        return { label, url, svg };
      }),
    ),
  ]);
  const byTable = new Map(stats.map((t) => [t.table_label, t]));

  return (
    <DashboardShell active="tables">
      <header className="d-top no-print">
        <div>
          <h1>Tables and QR codes</h1>
          <p className="d-subline">One code per table. Every table opens the same page; the code only tells us which table it was.</p>
        </div>
        <PrintButton />
      </header>

      <form className="d-card d-tables-form no-print" method="get">
        <label htmlFor="tables">Tables</label>
        <input id="tables" name="tables" defaultValue={spec} placeholder="1-12, F1, F2" />
        <button type="submit" className="d-btn">Make codes</button>
        <p className="d-muted">Use a range like 1-20, or names like F1, Terrace 2, separated by commas. Names are cut at 10 characters.</p>
        {usingFallbackBase && (
          <p className="d-warn">
            These codes point to <b>{base}</b>. Before printing, set PUBLIC_BASE_URL in Vercel to the final address so the codes never need reprinting.
          </p>
        )}
      </form>

      <section className="d-qr-grid" aria-label="QR cards">
        {codes.map((c) => {
          const s = byTable.get(`Table ${c.label}`);
          return (
            <article key={c.label} className="d-qr-card">
              <div className="d-qr-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="d-qr-logo" src="/logo.png" alt="" width={44} height={44} />
                <p className="d-qr-name">{name}</p>
                <p className="d-qr-ask">Enjoyed your meal? Scan to leave us a Google review</p>
                <div className="d-qr-code" dangerouslySetInnerHTML={{ __html: c.svg }} />
                <p className="d-qr-table">Table {c.label}</p>
                <p className="d-qr-stat no-print">
                  {s ? `${s.scans} ${s.scans === 1 ? "scan" : "scans"}, ${s.redirected} sent to Google (${pct(s.redirected, s.scans)}%) in 30 days` : "No scans yet"}
                </p>
                <a className="d-qr-link no-print" href={c.url} target="_blank" rel="noopener noreferrer">Test this code</a>
              </div>
            </article>
          );
        })}
      </section>
    </DashboardShell>
  );
}
