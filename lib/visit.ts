// Decides whether a QR page open is a new visit or the same guest coming back.
export const VISIT_TTL_MS = 3 * 60 * 60 * 1000;

/** crypto.randomUUID is missing on older phones (iOS before 15.4) and on plain http. */
export function newUuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function pickVisitId(saved: string | null, table: string | null, now: number, newId: () => string): { id: string; save: string } {
  try {
    const v = saved ? (JSON.parse(saved) as { id?: unknown; table?: unknown; at?: unknown }) : null;
    if (v && typeof v.id === "string" && v.table === (table ?? "") && typeof v.at === "number" && now - v.at < VISIT_TTL_MS) {
      return { id: v.id, save: JSON.stringify({ id: v.id, table: table ?? "", at: now }) };
    }
  } catch {}
  const id = newId();
  return { id, save: JSON.stringify({ id, table: table ?? "", at: now }) };
}
