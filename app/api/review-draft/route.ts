import { NextResponse } from "next/server";
import { generateDraft, parseDraftInput } from "@/lib/review-draft";
import { isSameOrigin } from "@/lib/request";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const input = parseDraftInput(await req.json().catch(() => null));
  if (!input) return NextResponse.json({ error: "Pick at least one thing about your visit." }, { status: 400 });
  return NextResponse.json(await generateDraft(input));
}
