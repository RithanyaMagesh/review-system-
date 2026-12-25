import { NextResponse } from "next/server";

/** Rejects cross-site POSTs from browsers (cheap CSRF / key-abuse guard). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser or same-origin navigations without Origin
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  // Behind a proxy or local preview, the host can show up in any of these.
  const allowed = [req.headers.get("x-forwarded-host"), req.headers.get("host"), new URL(req.url).host];
  return allowed.some((h) => h && h.split(",")[0].trim() === host);
}

/** True when the browser reached us over https (directly or through Vercel's proxy). */
export function isHttps(req: Request): boolean {
  const fwd = req.headers.get("x-forwarded-proto");
  if (fwd) return fwd.split(",")[0].trim() === "https";
  return new URL(req.url).protocol === "https:";
}

/** Redirect after a form post. The path stays relative, because req.url can say localhost when the browser didn't. */
export const seeOther = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });
