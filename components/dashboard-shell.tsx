import "@/app/dashboard/dashboard.css";
import Link from "next/link";
import { manageReviewsUrl } from "@/lib/place";

const PAGES = [
  { key: "overview", href: "/dashboard", label: "Overview", short: "Overview" },
  { key: "tables", href: "/dashboard/tables", label: "Tables and QR codes", short: "Tables" },
  { key: "guests", href: "/dashboard/guests", label: "What guests say", short: "Guests" },
] as const;

export type PageKey = (typeof PAGES)[number]["key"];

/** Wine sidebar with the logo, page links and the Manage Google Reviews button. */
export function DashboardShell({ active, children }: { active: PageKey; children: React.ReactNode }) {
  const name = process.env.RESTAURANT_NAME || "Our restaurant";
  return (
    <div className="d-shell">
      <aside className="d-side">
        <div className="d-side-in">
        <div className="d-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={48} height={48} />
          <div>
            <p className="d-bn">{name}</p>
            <p className="d-bs">Guest reviews</p>
          </div>
        </div>
        <nav className="d-nav" aria-label="Dashboard">
          {PAGES.map((p) => (
            <Link key={p.key} href={p.href} className={p.key === active ? "on" : undefined} aria-current={p.key === active ? "page" : undefined}>
              <span className="d-long">{p.label}</span>
              <span className="d-short">{p.short}</span>
            </Link>
          ))}
          <form method="post" action="/api/dashboard/logout">
            <button type="submit">Sign out</button>
          </form>
        </nav>
        <div className="d-side-foot">
          <p>Real reviews, replies and ratings live in Google Business Profile.</p>
          <a className="d-gbtn" href={manageReviewsUrl()} target="_blank" rel="noopener noreferrer">Manage Google Reviews</a>
          <span className="d-ext">Opens Google Business Profile in a new tab</span>
        </div>
        </div>
      </aside>
      <main className="d-main">{children}</main>
    </div>
  );
}
