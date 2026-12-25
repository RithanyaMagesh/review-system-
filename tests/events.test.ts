import { describe, expect, it } from "vitest";
import { parseEvent } from "@/lib/events";

const visit = "3f2b8c1e-4a5d-4e6f-8a7b-9c0d1e2f3a4b";

describe("parseEvent", () => {
  it("accepts a valid redirect and drops unknown chips", () => {
    const e = parseEvent({
      event: "redirect", visit_id: visit, table_label: " Table 4 ", optional_name: "Priya",
      ratings: { food: "loved", hack: "x", service: "great" }, dishes: ["Biryani", 3, ""], occasion: "Family",
      draft_source: "ai", draft_char_count: 280.7,
    });
    expect(e).toMatchObject({
      event: "redirect", table_label: "Table 4", optional_name: "Priya", ratings: { food: "loved" },
      dishes: ["Biryani"], occasion: "Family", draft_source: "ai", draft_char_count: 280,
    });
  });
  it("rejects bad ids and events, and only keeps names on redirect", () => {
    expect(parseEvent({ event: "scan", visit_id: "not-a-uuid" })).toBeNull();
    expect(parseEvent({ event: "posted", visit_id: visit })).toBeNull();
    expect(parseEvent({ event: "scan", visit_id: visit, optional_name: "Priya" })!.optional_name).toBeNull();
    expect(parseEvent({ visit_id: visit }, "draft")!.event).toBe("draft");
  });
  it("cleans text Postgres would refuse and ignores inherited names", () => {
    const e = parseEvent({ event: "redirect", visit_id: visit, optional_name: "a\u0000b", table_label: "\u0000", ratings: { toString: "loved", food: "toString" }, dishes: ["Dal", "DAL"] })!;
    expect(e).toMatchObject({ optional_name: "a b", table_label: null, ratings: {}, dishes: ["Dal"] });
  });
});
