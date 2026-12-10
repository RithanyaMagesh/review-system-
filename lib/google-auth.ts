import { db, getConnection, type GoogleConnection } from "./db";
import { decryptSecret } from "./crypto";
import { requireEnv } from "./env";
import { HttpError } from "./http";

export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/business.manage";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export class GoogleDisconnectedError extends Error {}

export function redirectUri(): string {
  return `${requireEnv("APP_BASE_URL").replace(/\/$/, "")}/api/auth/google/callback`;
}

export function buildAuthUrl(state: string): string {
  const p = new URLSearchParams({
    client_id: requireEnv("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: GOOGLE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; scope?: string };

async function postToken(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  if (!res.ok) throw new HttpError(res.status, await res.text(), TOKEN_URL);
  return res.json();
}

export function exchangeCode(code: string) {
  return postToken({
    code,
    client_id: requireEnv("GOOGLE_CLIENT_ID"),
    client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
    redirect_uri: redirectUri(),
    grant_type: "authorization_code",
  });
}

export async function markDisconnected() {
  await db()`UPDATE google_connection SET status = 'DISCONNECTED', updated_at = NOW() WHERE id = 'primary_branch'`;
}

/** True when the cached token is still good for at least 5 more minutes. */
export function isTokenFresh(conn: Pick<GoogleConnection, "access_token" | "token_expires_at">, now = Date.now()) {
  return !!conn.access_token && !!conn.token_expires_at && conn.token_expires_at.getTime() > now + REFRESH_MARGIN_MS;
}

/** Returns a valid access token, refreshing via raw fetch when needed. */
export async function getAccessToken(): Promise<{ token: string; conn: GoogleConnection }> {
  const conn = await getConnection();
  if (!conn || conn.status !== "ACTIVE") throw new GoogleDisconnectedError("Google is not connected");
  if (isTokenFresh(conn)) return { token: conn.access_token!, conn };

  // invalid_grant comes back as 400; treat 400/401/403 as a revoked connection.
  // Network errors and 5xx bubble up so the next cron run retries.
  try {
    const t = await postToken({
      client_id: requireEnv("GOOGLE_CLIENT_ID"),
      client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
      refresh_token: decryptSecret(conn.refresh_token_enc),
      grant_type: "refresh_token",
    });
    const expires = new Date(Date.now() + t.expires_in * 1000);
    await db()`UPDATE google_connection
      SET access_token = ${t.access_token}, token_expires_at = ${expires}, updated_at = NOW()
      WHERE id = 'primary_branch'`;
    return { token: t.access_token, conn: { ...conn, access_token: t.access_token, token_expires_at: expires } };
  } catch (e) {
    if (e instanceof HttpError && [400, 401, 403].includes(e.status)) {
      await markDisconnected();
      throw new GoogleDisconnectedError("Google refresh token rejected; owner must reconnect");
    }
    throw e;
  }
}
