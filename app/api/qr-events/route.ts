import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isSameOrigin } from "@/lib/request";

export const dynamic = "force-dynamic";

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// Logged when the diner taps "Copy & open Google". Same for every diner.
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const tags = Array.isArray(body.selected_tags)
    ? body.selected_tags.filter((t): t is string => typeof t === "string").map((t) => t.slice(0, 40)).slice(0, 12)
    : [];
  const chars = Number.isFinite(body.draft_char_count) ? Math.max(0, Math.min(5000, Math.floor(body.draft_char_count as number))) : 0;
  const source = body.draft_source === "ai" || body.draft_source === "local" ? body.draft_source : "manual";

  const [row] = await db()<{ id: string }[]>`
    INSERT INTO qr_events (table_label, optional_name, selected_tags, draft_char_count, draft_source)
    VALUES (${str(body.table_label, 40)}, ${str(body.optional_name, 60)}, ${tags}, ${chars}, ${source})
    RETURNING id`;
  return NextResponse.json({ id: row.id }, { status: 201 });
}
