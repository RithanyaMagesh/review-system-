import { describe, expect, it, vi } from "vitest";
import { buildPrompt, composeLocal, generateWithGemini, parseDraftInput } from "@/lib/review-draft";

const input = {
  ratings: { food: "loved", service: "improve", ambience: "okay" } as const,
  dishes: ["Mutton biryani"],
  occasion: "Family",
  note: "will come back",
};

describe("parseDraftInput", () => {
  it("keeps only known topics/feelings and trims inputs", () => {
    const p = parseDraftInput({ ratings: { food: "loved", hack: "loved", service: "great" }, dishes: ["  Dosa ", 5, ""], occasion: "Party", note: "<b>nice</b>" });
    expect(p).toEqual({ ratings: { food: "loved" }, dishes: ["Dosa"], occasion: undefined, note: "b nice /b" });
  });
  it("returns null when nothing was chosen", () => {
    expect(parseDraftInput({ ratings: {}, dishes: [] })).toBeNull();
    expect(parseDraftInput("x")).toBeNull();
  });
});

describe("composeLocal", () => {
  it("includes every chosen fact, keeps negatives, and varies wording", () => {
    const drafts = new Set(Array.from({ length: 40 }, () => composeLocal({ ...input, ratings: { ...input.ratings } })));
    expect(drafts.size).toBeGreaterThan(15);
    for (const d of drafts) {
      expect(d).toContain("Mutton biryani");
      expect(d.toLowerCase()).toMatch(/slow|wait|work|attentive/);
      expect(d).toMatch(/Will come back\./);
    }
  });
});

describe("buildPrompt", () => {
  it("passes all facts and forbids invention", () => {
    const { system, user } = buildPrompt({ ...input, ratings: { ...input.ratings } }, () => 0);
    expect(system).toMatch(/ONLY the facts/);
    expect(system).toMatch(/Could be better/);
    expect(user).toContain("Service: Could be better");
    expect(user).toContain("Mutton biryani");
  });
});

describe("buildPrompt openings", () => {
  it("never asks to open with a fact the guest didn't give", () => {
    const only = { ratings: { food: "loved" as const }, dishes: [] };
    for (let i = 0; i < 20; i++) {
      const { user } = buildPrompt(only, () => i / 20);
      expect(user).not.toMatch(/who they came with|dish they ate|the service/);
      expect(user).toMatch(/Mention nothing that is not listed/);
    }
  });
  it("can open with companions or dishes when they were given", () => {
    const users = Array.from({ length: 20 }, (_, i) => buildPrompt({ ...input, ratings: { ...input.ratings } }, () => i / 20).user).join(" ");
    expect(users).toMatch(/who they came with/);
    expect(users).toMatch(/dish they ate/);
  });
});

describe("generateWithGemini", () => {
  it("calls the REST endpoint with the API key header and returns text", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Great biryani, slow service." }] } }] }), { status: 200 }),
    );
    const text = await generateWithGemini({ ...input, ratings: { ...input.ratings } }, { apiKey: "k", model: "gemini-3.5-flash-lite", fetchImpl });
    expect(text).toBe("Great biryani, slow service.");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toContain("/models/gemini-3.5-flash-lite:generateContent");
    expect(init.headers["x-goog-api-key"]).toBe("k");
    expect(JSON.parse(init.body).generationConfig.temperature).toBeUndefined();
  });
  it("throws on HTTP errors so the caller can fall back", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("nope", { status: 500 }));
    await expect(generateWithGemini({ ratings: { food: "loved" }, dishes: [] }, { apiKey: "k", model: "m", fetchImpl })).rejects.toThrow();
  });
});

describe("composeLocal grammar", () => {
  it("never leaves a capital letter mid-sentence after a joiner", () => {
    for (let i = 0; i < 200; i++) {
      const d = composeLocal({ ratings: { food: "improve", service: "loved", value: "okay", speed: "improve" }, dishes: [] });
      expect(d).not.toMatch(/(,| and) (?!I\b)[A-Z]/);
      expect(d).not.toMatch(/\bi expected/);
    }
  });
});

describe("composeLocal occasions", () => {
  it("reads naturally for every occasion", () => {
    for (const o of ["Family", "Friends", "Partner", "Just me"]) {
      for (let i = 0; i < 20; i++) expect(composeLocal({ ratings: { food: "loved" }, dishes: [], occasion: o })).not.toMatch(/with just me|with family\b|with partner\b/i);
    }
  });
});

describe("composeLocal dishes", () => {
  it("uses plural verbs for more than one dish", () => {
    for (let i = 0; i < 30; i++) {
      expect(composeLocal({ ratings: { food: "loved" }, dishes: ["Mutton biryani", "Chicken 65"] })).not.toMatch(/Chicken 65 was/);
    }
  });
});
