// Validation + insert for guest funnel events. Append-only; nothing is ever updated.
import { db } from "./db";
import { OCCASIONS, isFeeling, isTopic, uniqueDishes } from "./review-topics";

export type FunnelEvent = "scan" | "draft" | "redirect";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Postgres text can't hold a NUL character, so control characters go too.
const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\s]+/g, " ").trim().slice(0, max) || null : null;

export type EventRow = {
  visit_id: string;
  event: FunnelEvent;
  table_label: string | null;
  optional_name: string | null;
  ratings: Record<string, string>;
  dishes: string[];
  occasion: string | null;
  draft_source: string | null;
  draft_char_count: number | null;
};

export function parseEvent(body: unknown, forced?: FunnelEvent): EventRow | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const event = forced ?? (["scan", "draft", "redirect"].includes(b.event as string) ? (b.event as FunnelEvent) : null);
  if (!event || typeof b.visit_id !== "string" || !UUID.test(b.visit_id)) return null;

  const ratings: Record<string, string> = {};
  if (b.ratings && typeof b.ratings === "object") {
    for (const [k, v] of Object.entries(b.ratings as Record<string, unknown>)) {
      if (isTopic(k) && isFeeling(v)) ratings[k] = v;
    }
  }
  const dishes = Array.isArray(b.dishes) ? uniqueDishes(b.dishes.map((d) => str(d, 40)).filter((d): d is string => !!d)).slice(0, 4) : [];
  const chars = typeof b.draft_char_count === "number" && Number.isFinite(b.draft_char_count) ? Math.max(0, Math.min(5000, Math.floor(b.draft_char_count))) : null;
  const source = ["ai", "local", "manual"].includes(b.draft_source as string) ? (b.draft_source as string) : null;

  return {
    visit_id: b.visit_id.toLowerCase(),
    event,
    table_label: str(b.table_label, 40),
    optional_name: event === "redirect" ? str(b.optional_name, 60) : null,
    ratings,
    dishes,
    occasion: OCCASIONS.find((o) => o === b.occasion) ?? null,
    draft_source: source,
    draft_char_count: chars,
  };
}

export async function recordEvent(e: EventRow) {
  const sql = db();
  await sql`
    INSERT INTO qr_events (visit_id, event, table_label, optional_name, ratings, dishes, occasion, draft_source, draft_char_count)
    VALUES (${e.visit_id}, ${e.event}, ${e.table_label}, ${e.optional_name}, ${sql.json(e.ratings)}, ${e.dishes},
            ${e.occasion}, ${e.draft_source}, ${e.draft_char_count})
    ON CONFLICT DO NOTHING`;
}
