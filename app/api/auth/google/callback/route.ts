import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode } from "@/lib/google-auth";
import { idFromName, listAccounts, listLocations } from "@/lib/google-api";
import { encryptSecret } from "@/lib/crypto";
import { currentRole } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

function back(req: NextRequest, status: string) {
  const res = NextResponse.redirect(new URL(`/dashboard/reviews?google=${status}`, req.url));
  res.cookies.delete({ name: "g_oauth_state", path: "/api/auth/google" });
  return res;
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  if ((await currentRole()) !== "manager") return NextResponse.redirect(new URL("/dashboard/login", req.url));
  if (url.searchParams.get("error")) return back(req, "denied");

  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (!state || !code || state !== req.cookies.get("g_oauth_state")?.value) return back(req, "bad_state");

  try {
    const tokens = await exchangeCode(code);
    if (!tokens.refresh_token) return back(req, "no_refresh_token");

    const accounts = (await listAccounts(tokens.access_token)).accounts ?? [];
    if (!accounts.length) return back(req, "no_account");

    // Single branch: use GOOGLE_LOCATION_ID if set, else the first location with a Place ID.
    let chosen: { accountId: string; locationId: string; placeId: string } | null = null;
    for (const a of accounts) {
      const accountId = idFromName(a.name);
      const locs = (await listLocations(tokens.access_token, accountId)).locations ?? [];
      const loc = locs.find((l) => idFromName(l.name) === process.env.GOOGLE_LOCATION_ID) ?? locs.find((l) => l.metadata?.placeId);
      if (loc?.metadata?.placeId) {
        chosen = { accountId, locationId: idFromName(loc.name), placeId: loc.metadata.placeId };
        break;
      }
    }
    if (!chosen) return back(req, "no_location");

    const expires = new Date(Date.now() + tokens.expires_in * 1000);
    await db()`
      INSERT INTO google_connection (id, account_id, location_id, place_id, refresh_token_enc, access_token, token_expires_at, status, updated_at)
      VALUES ('primary_branch', ${chosen.accountId}, ${chosen.locationId}, ${chosen.placeId},
              ${encryptSecret(tokens.refresh_token)}, ${tokens.access_token}, ${expires}, 'ACTIVE', NOW())
      ON CONFLICT (id) DO UPDATE SET
        account_id = EXCLUDED.account_id, location_id = EXCLUDED.location_id, place_id = EXCLUDED.place_id,
        refresh_token_enc = EXCLUDED.refresh_token_enc, access_token = EXCLUDED.access_token,
        token_expires_at = EXCLUDED.token_expires_at, status = 'ACTIVE', updated_at = NOW()`;
    return back(req, "connected");
  } catch (e) {
    console.error("Google OAuth callback failed:", (e as Error).message);
    return back(req, "error");
  }
}
