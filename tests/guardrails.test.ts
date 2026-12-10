import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { isTokenFresh } from "@/lib/google-auth";

const root = path.resolve(__dirname, "..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });

describe("guardrails", () => {
  it("has no Google SDK dependencies", () => {
    const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => d === "googleapis" || d.startsWith("@google-cloud/") || d.startsWith("@google/"))).toEqual([]);
  });
  it("never calls a review reply/delete endpoint or exposes mutation routes for reviews", () => {
    const src = [...walk(path.join(root, "app")), ...walk(path.join(root, "lib"))].map((f) => readFileSync(f, "utf8")).join("\n");
    expect(src).not.toMatch(/\/reply\b|updateReply|deleteReply|DELETE FROM google_reviews/);
    expect(src).not.toMatch(/method:\s*["'](PUT|PATCH|DELETE)["']/);
  });
  it("QR page has no star rating input (no review gating)", () => {
    const page = readFileSync(path.join(root, "app/r/[branch]/review-flow.tsx"), "utf8");
    expect(page).not.toMatch(/star_?rating|setStars|\bstars\s*[<>=]/i);
    // The Google URL is fixed for everyone: no branching on any rating.
    expect(page.match(/googleUrl/g)!.length).toBeGreaterThan(0);
  });
});

describe("isTokenFresh", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  it("requires at least 5 minutes of validity", () => {
    expect(isTokenFresh({ access_token: "t", token_expires_at: new Date(now + 6 * 60_000) }, now)).toBe(true);
    expect(isTokenFresh({ access_token: "t", token_expires_at: new Date(now + 4 * 60_000) }, now)).toBe(false);
    expect(isTokenFresh({ access_token: null, token_expires_at: new Date(now + 60 * 60_000) }, now)).toBe(false);
  });
});
