import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { buildAuthUrl } from "@/lib/google-auth";
import { currentRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Manager-only: kicks off the one-time owner OAuth connection.
export async function GET(req: Request) {
  if ((await currentRole()) !== "manager") {
    return NextResponse.redirect(new URL("/dashboard/login", req.url));
  }
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(buildAuthUrl(state));
  res.cookies.set("g_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/auth/google", maxAge: 600 });
  return res;
}
