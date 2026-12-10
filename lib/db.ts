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
    globalThis.__sql = postgres(requireEnv("DATABASE_URL"), { max: 1, prepare: false, idle_timeout: 20 });
  }
  return globalThis.__sql;
}
