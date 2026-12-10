import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { syncReviews } from "@/lib/sync";
import { GoogleDisconnectedError } from "@/lib/google-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  return !!secret && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await syncReviews();
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    if (e instanceof GoogleDisconnectedError) return NextResponse.json({ ok: false, disconnected: true }, { status: 200 });
    console.error("Review sync failed:", e);
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
