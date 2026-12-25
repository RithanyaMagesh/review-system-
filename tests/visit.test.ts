import { describe, expect, it, vi } from "vitest";
import { VISIT_TTL_MS, newUuid, pickVisitId } from "@/lib/visit";

const globalCrypto = crypto;
const t0 = 1_766_400_000_000;
let n = 0;
const newId = () => `id-${++n}`;

describe("newUuid", () => {
  it("works on phones without crypto.randomUUID", () => {
    vi.stubGlobal("crypto", { getRandomValues: (a: Uint8Array) => globalCrypto.getRandomValues(a) });
    const a = newUuid();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newUuid()).not.toBe(a);
    vi.unstubAllGlobals();
  });
});

describe("pickVisitId", () => {
  it("starts a visit when nothing is saved", () => {
    expect(pickVisitId(null, "Table 6", t0, newId).id).toMatch(/^id-/);
  });
  it("reuses the visit when the same table's QR is scanned again soon after", () => {
    const first = pickVisitId(null, "Table 6", t0, newId);
    const again = pickVisitId(first.save, "Table 6", t0 + 20 * 60_000, newId);
    expect(again.id).toBe(first.id);
  });
  it("keeps the visit alive while the guest stays active", () => {
    const a = pickVisitId(null, "Table 6", t0, newId);
    const b = pickVisitId(a.save, "Table 6", t0 + VISIT_TTL_MS - 1000, newId);
    const c = pickVisitId(b.save, "Table 6", t0 + 2 * VISIT_TTL_MS - 2000, newId);
    expect(c.id).toBe(a.id);
  });
  it("starts a new visit after the time window or at a different table", () => {
    const a = pickVisitId(null, "Table 6", t0, newId);
    expect(pickVisitId(a.save, "Table 6", t0 + VISIT_TTL_MS + 1, newId).id).not.toBe(a.id);
    expect(pickVisitId(a.save, "Table 7", t0 + 1000, newId).id).not.toBe(a.id);
  });
  it("ignores junk in storage", () => {
    expect(pickVisitId("{not json", "Table 6", t0, newId).id).toMatch(/^id-/);
    expect(pickVisitId('{"id":5}', "Table 6", t0, newId).id).toMatch(/^id-/);
  });
});
