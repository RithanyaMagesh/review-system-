// Decides whether a QR page open is a new visit or the same guest coming back.
export const VISIT_TTL_MS = 3 * 60 * 60 * 1000;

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
