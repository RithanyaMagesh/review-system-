import { describe, expect, it, vi } from "vitest";
import { buildPrompt, composeLocal, draftWithRetry, focusTopics, generateWithGemini, parseDraftInput, strongWords } from "@/lib/review-draft";

const input = {
  ratings: { food: "loved", service: "improve", ambience: "okay" } as const,
  dishes: ["Mutton biryani"],
  occasion: "Family",
  note: "will come back",
};

describe("parseDraftInput", () => {
  it("keeps only known topics/feelings and trims inputs", () => {
    const p = parseDraftInput({ ratings: { food: "loved", hack: "loved", service: "great" }, dishes: ["  Dosa ", 5, ""], occasion: "Party", note: "loved it <3" });
    expect(p).toEqual({ ratings: { food: "loved" }, dishes: ["Dosa"], occasion: undefined, note: "loved it <3" });
  });
  it("ignores names every object has, like toString, and repeated dishes", () => {
    expect(parseDraftInput({ ratings: { toString: "loved", food: "constructor" } })).toBeNull();
    expect(parseDraftInput({ dishes: ["Dal", "dal"] })!.dishes).toEqual(["Dal"]);
  });
  it("doesn't write 'the the' when the dish name starts with The", () => {
    for (let i = 0; i < 50; i++) expect(composeLocal({ ratings: { food: "loved" }, dishes: ["The Biryani"] })).not.toMatch(/the the/i);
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
      expect(d.toLowerCase()).toContain("service");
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

const allLoved = { food: "loved", service: "loved", ambience: "loved", value: "loved", cleanliness: "loved", speed: "loved" } as const;

describe("focusTopics", () => {
  it("writes about two or three topics when a guest loved all six", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const { ratings, leftOut } = focusTopics({ ratings: allLoved, dishes: [] });
      const keys = Object.keys(ratings);
      expect([2, 3]).toContain(keys.length);
      expect(leftOut).toBe(6 - keys.length);
      seen.add(keys.sort().join());
    }
    expect(seen.size).toBeGreaterThan(10);
  });
  it("never drops a 'Could be better', and keeps an 'okay' so the review isn't rosier than the guest", () => {
    for (let i = 0; i < 100; i++) {
      const { ratings } = focusTopics({ ratings: { ...allLoved, service: "improve", speed: "improve", value: "improve", cleanliness: "improve", ambience: "okay" }, dishes: [] });
      expect(ratings).toMatchObject({ service: "improve", speed: "improve", value: "improve", cleanliness: "improve", ambience: "okay" });
    }
  });
  it("always keeps something the guest loved, so complaints don't turn it into an all-bad review", () => {
    for (let i = 0; i < 100; i++) {
      const { ratings } = focusTopics({ ratings: { ...allLoved, service: "improve", speed: "improve", ambience: "okay" }, dishes: [] });
      expect(Object.values(ratings)).toContain("loved");
    }
  });
  it("keeps the food rating when a dish was named", () => {
    for (let i = 0; i < 50; i++) expect(focusTopics({ ratings: allLoved, dishes: ["Dosa"] }).ratings.food).toBe("loved");
  });
});

describe("buildPrompt variety", () => {
  it("doesn't let the model say everything was good when topics were left out", () => {
    expect(buildPrompt({ ratings: allLoved, dishes: [] }).user).toMatch(/do not claim that everything/);
    expect(buildPrompt({ ratings: { food: "loved" }, dishes: [] }).user).not.toMatch(/rated other things/);
  });
  it("rarely sends the same request twice", () => {
    const users = new Set(Array.from({ length: 50 }, () => buildPrompt({ ratings: allLoved, dishes: ["Dosa"] }).user));
    expect(users.size).toBeGreaterThan(40);
  });
});

describe("composeLocal variety", () => {
  it("gives different reviews for the same choices, without naming all six topics", () => {
    const drafts = Array.from({ length: 50 }, () => composeLocal({ ratings: allLoved, dishes: ["Dosa"] }));
    expect(new Set(drafts).size).toBeGreaterThan(40);
    for (const d of drafts) expect(d.split(/[.!?]\s/).length).toBeLessThanOrEqual(3);
  });
  it("never says 'we' or 'us' unless the guest said they had company", () => {
    for (const occasion of ["Just me", undefined]) {
      for (let i = 0; i < 200; i++) expect(composeLocal({ ratings: allLoved, dishes: [], occasion })).not.toMatch(/\b(we|us)\b/i);
    }
  });
});

describe("strongWords", () => {
  const loved = { ratings: { food: "loved" as const }, dishes: [] };
  it("flags wording stronger than the guest's choice", () => {
    expect(strongWords("The service totally blew me away.", loved)).toEqual(["totally", "blew me away"]);
    expect(strongWords("Really good food, loved it.", loved)).toEqual([]);
  });
  it("allows a strong word the guest typed", () => {
    expect(strongWords("The food was amazing.", { ...loved, note: "Amazing food" })).toEqual([]);
  });
});

describe("draftWithRetry", () => {
  const loved = { ratings: { food: "loved" as const }, dishes: [] };
  const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
  const run = (...replies: (Response | Error)[]) => {
    const fetchImpl = vi.fn();
    for (const r of replies) r instanceof Error ? fetchImpl.mockRejectedValueOnce(r) : fetchImpl.mockResolvedValueOnce(r);
    return { fetchImpl, result: draftWithRetry(loved, { apiKey: "k", model: "m", fetchImpl, pauseMs: 0 }) };
  };
  it("tries again when Google is busy, the network drops or the reply is empty", async () => {
    for (const bad of [new Response("", { status: 503 }), new Response("", { status: 429 }), new Error("socket"), ok("")]) {
      const { fetchImpl, result } = run(bad, ok("Good food."));
      expect(await result).toBe("Good food.");
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    }
  });
  it("doesn't retry a bad key, and stops after three failures", async () => {
    const bad = run(new Response("", { status: 403 }));
    await expect(bad.result).rejects.toThrow("gemini-403");
    expect(bad.fetchImpl).toHaveBeenCalledTimes(1);
    const busy = run(...[1, 2, 3].map(() => new Response("", { status: 503 })));
    await expect(busy.result).rejects.toThrow("gemini-503");
    expect(busy.fetchImpl).toHaveBeenCalledTimes(3);
  });
  it("rewrites a gushing draft and names the words to avoid", async () => {
    const { fetchImpl, result } = run(ok("Amazing food."), ok("Really good food."));
    expect(await result).toBe("Really good food.");
    expect(fetchImpl.mock.calls[1][1].body).toContain("too strong: amazing");
  });
  it("keeps the mildest AI draft rather than dropping to the fallback", async () => {
    const { result } = run(ok("Totally amazing food."), ok("Amazing food."), new Response("", { status: 503 }));
    expect(await result).toBe("Amazing food.");
  });
});
