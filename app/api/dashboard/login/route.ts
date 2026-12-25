import { NextResponse } from "next/server";
import { checkPassword, createSession, SESSION_COOKIE, SESSION_TTL_S } from "@/lib/session";
import { isHttps, isSameOrigin, seeOther } from "@/lib/request";
import { allowSignIn, clearSignIns, clientIp } from "@/lib/rate-limit";

const back = (error: string) => seeOther(`/dashboard/login?error=${error}`);

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  // Say plainly when the app isn't set up, instead of "wrong password".
  if (!process.env.DASHBOARD_PASSWORD?.trim() || !process.env.SESSION_SECRET?.trim()) return back("setup");

  const form = await req.formData().catch(() => null);
  if (!form) return back("1");
  const ip = clientIp(req);
  if (!(await allowSignIn(ip))) return back("wait");
  if (!checkPassword(String(form.get("password") ?? "").trim())) return back("1");
  await clearSignIns(ip);

  const res = seeOther("/dashboard");
  // "Keep me signed in" keeps the cookie for 14 days; otherwise it ends when the browser closes.
  const keep = form.get("keep") === "on";
  res.cookies.set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    // Secure cookies are dropped on http://localhost by some browsers (Safari), so only set it on https.
    secure: isHttps(req),
    sameSite: "lax",
    path: "/",
    ...(keep ? { maxAge: SESSION_TTL_S } : {}),
  });
  return res;
}
