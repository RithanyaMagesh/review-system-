// Turns a diner's chip choices into a full, editable first-person review draft.
// Uses Gemini over raw REST when GEMINI_API_KEY is set, otherwise (or on any
// error) a local composer with many phrasings so drafts never repeat verbatim.

import { FEELINGS, OCCASIONS, TOPICS, type Feeling, type TopicKey } from "./review-topics";
export { FEELINGS, OCCASIONS, TOPICS, type Feeling, type TopicKey };

export type DraftInput = {
  ratings: Partial<Record<TopicKey, Feeling>>;
  dishes: string[];
  occasion?: string;
  note?: string;
  restaurantName?: string;
};

const clean = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Validates untrusted request JSON. Returns null when nothing usable was chosen. */
export function parseDraftInput(body: unknown): DraftInput | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const ratings: DraftInput["ratings"] = {};
  if (b.ratings && typeof b.ratings === "object") {
    for (const [k, v] of Object.entries(b.ratings as Record<string, unknown>)) {
      if (k in TOPICS && typeof v === "string" && v in FEELINGS) ratings[k as TopicKey] = v as Feeling;
    }
  }
  const dishes = Array.isArray(b.dishes) ? b.dishes.map((d) => clean(d, 40)).filter(Boolean).slice(0, 4) : [];
  const occasion = OCCASIONS.find((o) => o === b.occasion);
  const note = clean(b.note, 280);
  if (Object.keys(ratings).length === 0 && dishes.length === 0 && !note) return null;
  return { ratings, dishes, occasion, note: note || undefined };
}

// ---------- Prompt for the hosted model ----------

// Each opening is only offered when the guest gave that fact; otherwise the model
// is pushed to invent it (e.g. "I came here with my family" with no companion picked).
const OPENINGS: { text: string; needs?: (i: DraftInput) => boolean }[] = [
  { text: "Open with the dish they ate.", needs: (i) => i.dishes.length > 0 },
  { text: "Open with who they came with.", needs: (i) => !!i.occasion },
  { text: "Open with the service.", needs: (i) => !!i.ratings.service },
  { text: "Open with their overall impression in a few plain words." },
  { text: "Open with what stood out most, good or bad." },
];
const LENGTHS = ["2 sentences", "3 sentences", "3 to 4 short sentences"];

export function buildPrompt(input: DraftInput, rand = Math.random) {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(input.ratings)) lines.push(`- ${TOPICS[k as TopicKey]}: ${FEELINGS[v as Feeling]}`);
  if (input.dishes.length) lines.push(`- Dishes they ordered: ${input.dishes.join(", ")}`);
  if (input.occasion) lines.push(`- Who they came with: ${input.occasion}`);
  if (input.note) lines.push(`- Their own words: "${input.note}"`);

  const system = [
    "You help a restaurant guest put their OWN experience into words for a Google review.",
    "Write in first person as the guest, casual and natural, like a real person typing on a phone.",
    "Use ONLY the facts provided. Never invent dishes, staff names, prices, wait times or details.",
    "If a fact is not in the list, leave it out entirely: do not mention who they came with, the occasion, specific dishes or topics they did not rate.",
    "Reflect every feeling honestly: if something 'Could be better', say so plainly and politely. Do not make it more positive than given.",
    "No star ratings, hashtags, emojis, headings, quotation marks or marketing language. Do not mention AI or that this was assisted.",
    "Return only the review text.",
  ].join(" ");

  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const openings = OPENINGS.filter((o) => !o.needs || o.needs(input)).map((o) => o.text);
  const user = `What the guest told us:\n${lines.join("\n")}\n\nWrite ${pick(LENGTHS)}. ${pick(openings)} Mention nothing that is not listed above.`;
  return { system, user };
}

export async function generateWithGemini(input: DraftInput, opts: { apiKey: string; model: string; fetchImpl?: typeof fetch; timeoutMs?: number }) {
  const { system, user } = buildPrompt(input);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.model)}:generateContent`;
  const res = await (opts.fetchImpl ?? fetch)(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": opts.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: 300, thinkingConfig: { thinkingLevel: "minimal" } },
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) throw new Error("Gemini returned no text");
  return text.replace(/^["']|["']$/g, "").slice(0, 1200);
}

// ---------- Local fallback composer ----------

const PHRASES: Record<TopicKey, Record<Feeling, string[]>> = {
  food: {
    loved: ["The food was really good", "Everything we ordered tasted great", "Loved the food here", "The flavours were spot on"],
    okay: ["The food was decent", "Food was fine overall", "The food was alright, nothing special"],
    improve: ["The food could have been better", "The food didn't quite hit the mark for me", "I expected a bit more from the food"],
  },
  service: {
    loved: ["the staff were friendly and attentive", "service was warm and quick to help", "the team looked after us really well"],
    okay: ["service was okay", "the staff were fine", "service was reasonable"],
    improve: ["service felt a bit slow and could be more attentive", "we had to wait a while to get the staff's attention", "service needs some work"],
  },
  ambience: {
    loved: ["the place has a lovely vibe", "the ambience was comfortable and pleasant", "it's a nice spot to sit and relax"],
    okay: ["the ambience was okay", "the setting was fine", "the place was comfortable enough"],
    improve: ["it was quite noisy inside", "the ambience could be more comfortable", "the seating area could be improved"],
  },
  value: {
    loved: ["good value for what you get", "prices felt fair for the portions", "worth the money"],
    okay: ["prices were about what you'd expect", "value was fair", "pricing was okay"],
    improve: ["it felt a little pricey for the portions", "value for money could be better", "a bit expensive for what we got"],
  },
  cleanliness: {
    loved: ["everything was clean and tidy", "the place was spotless", "tables and cutlery were very clean"],
    okay: ["it was clean enough", "cleanliness was fine", "the place was reasonably clean"],
    improve: ["the tables could have been cleaner", "cleanliness needs more attention", "it wasn't as clean as I'd like"],
  },
  speed: {
    loved: ["our order came out fast", "we didn't have to wait long at all", "food arrived quickly"],
    okay: ["the wait was reasonable", "food took a normal amount of time", "the wait time was fine"],
    improve: ["the wait for food was long", "it took quite a while for our order to arrive", "the food took longer than expected"],
  },
};

const DISH_LINES = {
  loved: ["The {d} was a highlight.", "Really enjoyed the {d}.", "Try the {d}, it was great."],
  lovedMany: ["The {d} were the highlights.", "Really enjoyed the {d}.", "Try the {d}, all great."],
  neutral: ["We had the {d}.", "I ordered the {d}.", "We tried the {d}."],
};
const OCCASION_LINES = ["Came here with {o}.", "Went with {o}.", "Had dinner here with {o}."];
const SOLO_LINES = ["Came by on my own.", "Ate here on my own.", "Stopped in by myself."];
const OCCASION_PHRASE: Record<string, string> = {
  Family: "the family",
  Friends: "friends",
  Partner: "my partner",
};

export function composeLocal(input: DraftInput, rand = Math.random): string {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const shuffle = <T,>(a: T[]) => a.map((v) => [rand(), v] as const).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const parts: string[] = [];
  if (input.occasion && rand() < 0.7) {
    parts.push(input.occasion === "Just me" ? pick(SOLO_LINES) : pick(OCCASION_LINES).replace("{o}", OCCASION_PHRASE[input.occasion] ?? input.occasion.toLowerCase()));
  }

  const clauses = shuffle(Object.entries(input.ratings).map(([k, v]) => pick(PHRASES[k as TopicKey][v as Feeling])));
  for (let i = 0; i < clauses.length; i += 2) {
    const [a, b] = clauses.slice(i, i + 2);
    const low = (s: string) => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
    parts.push(cap(b ? `${a}${pick([" and ", ", and ", ". Also, "])}${low(b)}` : a) + ".");
  }

  if (input.dishes.length) {
    const lovedFood = input.ratings.food === "loved";
    const d = input.dishes.length === 1 ? input.dishes[0] : `${input.dishes.slice(0, -1).join(", ")} and ${input.dishes.at(-1)}`;
    parts.splice(rand() < 0.5 ? 0 : parts.length, 0, pick(lovedFood ? (input.dishes.length > 1 ? DISH_LINES.lovedMany : DISH_LINES.loved) : DISH_LINES.neutral).replace("{d}", d));
  }
  if (input.note) parts.push(/[.!?]$/.test(input.note) ? cap(input.note) : cap(input.note) + ".");
  return parts.join(" ").replace(/\.\s*\./g, ".").replace(/\s+/g, " ").trim();
}

export async function generateDraft(input: DraftInput, opts: { allowAi?: () => Promise<boolean> } = {}): Promise<{ draft: string; source: "ai" | "local" }> {
  const apiKey = process.env.GEMINI_API_KEY;
  // The rate limit is only checked (and counted) when a Gemini call would actually happen.
  if (apiKey && (!opts.allowAi || (await opts.allowAi()))) {
    try {
      const draft = await generateWithGemini(input, { apiKey, model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" });
      return { draft, source: "ai" };
    } catch (e) {
      console.warn("Gemini draft failed, using local composer:", (e as Error).message);
    }
  }
  return { draft: composeLocal(input), source: "local" };
}
