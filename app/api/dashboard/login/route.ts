import { NextResponse } from "next/server";
import { createSession, roleForPassword, SESSION_COOKIE, SESSION_TTL_S } from "@/lib/session";
import { isSameOrigin } from "@/lib/request";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const form = await req.formData();
  const role = roleForPassword(String(form.get("password") ?? ""));
  if (!role) return NextResponse.redirect(new URL("/dashboard/login?error=1", req.url), 303);
  const res = NextResponse.redirect(new URL("/dashboard/reviews", req.url), 303);
  res.cookies.set(SESSION_COOKIE, createSession(role), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL_S });
  return res;
}
