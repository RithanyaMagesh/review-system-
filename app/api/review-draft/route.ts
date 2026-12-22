import { NextResponse } from "next/server";
import { generateDraft, parseDraftInput } from "@/lib/review-draft";
import { parseEvent, recordEvent } from "@/lib/events";
import { isHttps, isSameOrigin } from "@/lib/request";
import { PHONE_COOKIE, allowAiDraft, clientIp, phoneId } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const input = parseDraftInput(body);
  if (!input) return NextResponse.json({ error: "Pick at least one thing about your visit." }, { status: 400 });

  // Phones get an anonymous cookie id; a client that drops it is still held by the IP limit.
  const phone = phoneId(req);
  const result = await generateDraft(input, {
    allowAi: () => allowAiDraft({ phone: phone.id, ip: clientIp(req) }),
  });

  // Feed the dashboard's trends. Logging must never block the guest.
  const event = parseEvent({ ...body, draft_source: result.source, draft_char_count: result.draft.length }, "draft");
  if (event) await recordEvent(event).catch((e) => console.error("draft event not logged:", e.message));

  const res = NextResponse.json(result);
  if (phone.isNew) {
    res.cookies.set(PHONE_COOKIE, phone.id, { httpOnly: true, sameSite: "lax", secure: isHttps(req), path: "/api/review-draft", maxAge: 60 * 60 * 24 * 365 });
  }
  return res;
}
