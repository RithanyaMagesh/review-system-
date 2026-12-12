import { NextResponse } from "next/server";
import { checkPassword, createSession, SESSION_COOKIE, SESSION_TTL_S } from "@/lib/session";
import { isSameOrigin } from "@/lib/request";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const form = await req.formData();
  if (!checkPassword(String(form.get("password") ?? ""))) {
    return NextResponse.redirect(new URL("/dashboard/login?error=1", req.url), 303);
  }
  const res = NextResponse.redirect(new URL("/dashboard", req.url), 303);
  // "Keep me signed in" keeps the cookie for 14 days; otherwise it ends when the browser closes.
  const keep = form.get("keep") === "on";
  res.cookies.set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    ...(keep ? { maxAge: SESSION_TTL_S } : {}),
  });
  return res;
}
