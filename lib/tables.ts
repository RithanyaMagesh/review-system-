// Turns "1-12" or "1-10, F1, F2" into a clean list of table labels for QR cards.
export const MAX_TABLES = 100;

export function parseTables(input: string | undefined | null): string[] {
  const out: string[] = [];
  for (const raw of String(input ?? "").split(/[,\n]/)) {
    const part = raw.trim();
    if (!part) continue;
    const range = part.match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])].sort((x, y) => x - y);
      for (let n = a; n <= b && out.length < MAX_TABLES; n++) out.push(String(n));
    } else {
      const label = part.replace(/[^\w -]/g, "").slice(0, 10).trim();
      if (label) out.push(label);
    }
    if (out.length >= MAX_TABLES) break;
  }
  return [...new Set(out)].slice(0, MAX_TABLES);
}

/** The link printed on a table's QR code. Same page for every table; only the label differs. */
export const tableLink = (base: string, label: string) =>
  `${base.replace(/\/+$/, "")}/r/main?table=${encodeURIComponent(label)}`;
