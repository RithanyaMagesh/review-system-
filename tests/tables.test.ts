import { describe, expect, it } from "vitest";
import { MAX_TABLES, parseTables, tableFromQuery, tableLink } from "@/lib/tables";

describe("parseTables", () => {
  it("expands ranges and keeps names", () => {
    expect(parseTables("1-3, F1, Family hall")).toEqual(["1", "2", "3", "F1", "Family hal"]);
  });
  it("handles reversed ranges, duplicates and junk", () => {
    expect(parseTables("3-1,2,<b>,,")).toEqual(["1", "2", "3", "b"]);
  });
  it("caps the number of tables", () => {
    expect(parseTables("1-999")).toHaveLength(MAX_TABLES);
  });
  it("is empty for nothing", () => {
    expect(parseTables(undefined)).toEqual([]);
  });
});

describe("tableLink", () => {
  it("builds the guest link", () => {
    expect(tableLink("https://x.vercel.app/", "F1")).toBe("https://x.vercel.app/r/main?table=F1");
  });
  it("adds https when the address was saved without it", () => {
    expect(tableLink("x.vercel.app", "1")).toBe("https://x.vercel.app/r/main?table=1");
  });
});

describe("tableFromQuery", () => {
  it("cleans the label and is null when nothing usable is left", () => {
    expect(tableFromQuery("4")).toBe("Table 4");
    expect(tableFromQuery(["4", "5"])).toBe("Table 4");
    expect(tableFromQuery("!!!")).toBeNull();
    expect(tableFromQuery(undefined)).toBeNull();
  });
});
