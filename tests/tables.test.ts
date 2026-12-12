import { describe, expect, it } from "vitest";
import { MAX_TABLES, parseTables, tableLink } from "@/lib/tables";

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
});
