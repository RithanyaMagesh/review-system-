// Turns "1-12" or "1-10, F1, F2" into a clean list of table labels for QR cards.
export const MAX_TABLES = 100;

const cleanLabel = (s: string) => s.replace(/[^\w -]/g, "").slice(0, 10).trim();

/** "Table 4" from ?table=4, or null when the link has no usable table. */
export function tableFromQuery(v: string | string[] | undefined): string | null {
  const label = cleanLabel(String((Array.isArray(v) ? v[0] : v) ?? ""));
  return label ? `Table ${label}` : null;
}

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
      const label = cleanLabel(part);
      if (label) out.push(label);
    }
    if (out.length >= MAX_TABLES) break;
  }
  return [...new Set(out)].slice(0, MAX_TABLES);
}

// Without https:// a phone camera treats the code as plain text, not a link.
const withScheme = (base: string) => (/^https?:\/\//i.test(base) ? base : `https://${base}`);

/** The link printed on a table's QR code. Same page for every table; only the label differs. */
export const tableLink = (base: string, label: string) =>
  `${withScheme(base.trim()).replace(/\/+$/, "")}/r/main?table=${encodeURIComponent(label)}`;
