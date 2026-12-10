import postgres from "postgres";
import { requireEnv } from "./env";

// One small pool per serverless instance. Use the provider's pooled URL
// (Neon "-pooler" host or Supabase transaction pooler on port 6543).
declare global {
  // eslint-disable-next-line no-var
  var __sql: ReturnType<typeof postgres> | undefined;
}

export function db() {
  if (!globalThis.__sql) {
    globalThis.__sql = postgres(requireEnv("DATABASE_URL"), {
      max: 1,
      prepare: false, // required for transaction-mode poolers
      idle_timeout: 20,
    });
  }
  return globalThis.__sql;
}

export type GoogleConnection = {
  id: string;
  account_id: string;
  location_id: string;
  place_id: string;
  refresh_token_enc: string;
  access_token: string | null;
  token_expires_at: Date | null;
  status: "ACTIVE" | "DISCONNECTED";
  updated_at: Date;
};

export async function getConnection(): Promise<GoogleConnection | null> {
  const rows = await db()<GoogleConnection[]>`
    SELECT * FROM google_connection WHERE id = 'primary_branch'`;
  return rows[0] ?? null;
}
