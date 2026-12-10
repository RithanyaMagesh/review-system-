import { NextResponse } from "next/server";
import { generateDraft, parseDraftInput } from "@/lib/review-draft";
import { parseEvent, recordEvent } from "@/lib/events";
import { isSameOrigin } from "@/lib/request";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const input = parseDraftInput(body);
  if (!input) return NextResponse.json({ error: "Pick at least one thing about your visit." }, { status: 400 });

  const result = await generateDraft(input);

  // Feed the dashboard's trends. Logging must never block the guest.
  const event = parseEvent({ ...body, draft_source: result.source, draft_char_count: result.draft.length }, "draft");
  if (event) await recordEvent(event).catch((e) => console.error("draft event not logged:", e.message));

  return NextResponse.json(result);
}
