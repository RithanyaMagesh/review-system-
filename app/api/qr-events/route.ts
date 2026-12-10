import { NextResponse } from "next/server";
import { parseEvent, recordEvent } from "@/lib/events";
import { isSameOrigin } from "@/lib/request";

export const dynamic = "force-dynamic";

// Logs "scan" (page opened) and "redirect" (Copy & open Google). Same path for every guest.
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const e = parseEvent(await req.json().catch(() => null));
  if (!e || e.event === "draft") return NextResponse.json({ error: "invalid event" }, { status: 400 });
  await recordEvent(e);
  return new NextResponse(null, { status: 204 });
}
