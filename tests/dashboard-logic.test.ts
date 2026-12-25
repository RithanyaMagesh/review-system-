import { describe, expect, it, vi } from "vitest";
import { buildTrends, displayTz, fillDays, parseRange, pct, titleCase } from "@/lib/dashboard-logic";

describe("dashboard helpers", () => {
  it("groups feelings per topic, most mentioned first", () => {
    const t = buildTrends([
      { topic: "service", feeling: "improve", n: 2 },
      { topic: "food", feeling: "loved", n: 5 },
      { topic: "food", feeling: "okay", n: 1 },
      { topic: "bogus", feeling: "loved", n: 9 },
    ]);
    expect(t.map((x) => x.topic)).toEqual(["food", "service"]);
    expect(t[0]).toMatchObject({ total: 6, counts: { loved: 5, okay: 1, improve: 0 } });
  });
  it("fills missing days with zeros", () => {
    const d = fillDays([{ day: "2026-12-09", scans: 3, redirects: 1 }], 3, "2026-12-10");
    expect(d).toEqual([
      { day: "2026-12-08", scans: 0, redirects: 0 },
      { day: "2026-12-09", scans: 3, redirects: 1 },
      { day: "2026-12-10", scans: 0, redirects: 0 },
    ]);
  });
  it("uses the default time zone when the env var is empty", () => {
    vi.stubEnv("TZ_DISPLAY", "");
    expect(displayTz()).toBe("Asia/Kolkata");
    vi.unstubAllEnvs();
  });
  it("small helpers", () => {
    expect(pct(1, 3)).toBe(33);
    expect(pct(1, 0)).toBe(0);
    expect(parseRange("7")).toBe("7");
    expect(parseRange("999")).toBe("30");
    expect(titleCase("chicken 65 biryani")).toBe("Chicken 65 Biryani");
    expect(titleCase("crème brûlée")).toBe("Crème Brûlée");
    expect(titleCase("chef's jalapeño")).toBe("Chef's Jalapeño");
    expect(parseRange("toString")).toBe("30");
    expect(pct(3, 2)).toBe(100);
  });
});
