import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });
const source = () => [...walk(path.join(root, "app")), ...walk(path.join(root, "lib"))].map((f) => readFileSync(f, "utf8")).join("\n");

describe("guardrails", () => {
  it("has no Google SDK dependencies", () => {
    const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => d === "googleapis" || d.startsWith("@google-cloud/") || d.startsWith("@google/"))).toEqual([]);
  });
  it("never reads Google reviews or calls Business Profile APIs", () => {
    expect(source()).not.toMatch(/mybusiness[a-z]*\.googleapis\.com|oauth2\.googleapis\.com|\/reviews\?pageSize/);
  });
  it("never calls a redirect a posted review on the dashboard", () => {
    const dash = readFileSync(path.join(root, "app/dashboard/page.tsx"), "utf8");
    expect(dash).not.toMatch(/reviews posted|posted reviews:|>Reviews</i);
    expect(dash).toContain("Sent to Google");
  });
  it("QR page has no star rating input (no review gating) and one fixed Google link", () => {
    const page = readFileSync(path.join(root, "app/r/[branch]/review-flow.tsx"), "utf8");
    expect(page).not.toMatch(/star_?rating|setStars|\bstars\s*[<>=]/i);
    expect(page.match(/window\.location\.href = googleUrl/g)).toHaveLength(1);
  });
});
