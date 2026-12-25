// Turns a diner's chip choices into a full, editable first-person review draft.
// Uses Gemini over raw REST when GEMINI_API_KEY is set, otherwise (or on any
// error) a local composer. Both write about a few of the chosen topics, not all of
// them, so reviews from different guests don't read like the same list.

import type { Allowance } from "./rate-limit";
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

// ---------- What to write about ----------

const pickWith = (rand: () => number) => <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const shuffleWith = (rand: () => number) => <T,>(a: readonly T[]) => a.map((v) => [rand(), v] as const).sort((x, y) => x[0] - y[0]).map(([, v]) => v);

/**
 * Chooses the two or three topics a draft talks about.
 * Every "Could be better" always stays, and so does one "It was okay" and one "Loved it"
 * when there are any, so leaving topics out never makes a review happier or harsher than the guest was.
 * Food stays when a dish was named, because the dish line depends on it.
 */
export function focusTopics(input: DraftInput, rand = Math.random): { ratings: DraftInput["ratings"]; leftOut: number } {
  const all = shuffleWith(rand)(Object.entries(input.ratings) as [TopicKey, Feeling][]);
  const firstOkay = all.find(([, f]) => f === "okay");
  const foodNamed = input.dishes.length > 0;
  const firstLoved = all.find(([k, f]) => f === "loved" && foodNamed && k === "food") ?? all.find(([, f]) => f === "loved");
  const must = all.filter((e) => e[1] === "improve" || e === firstOkay || e === firstLoved || (e[0] === "food" && foodNamed));
  const rest = all.filter((e) => !must.includes(e));
  const target = rand() < 0.5 ? 2 : 3;
  const kept = shuffleWith(rand)([...must, ...rest.slice(0, Math.max(0, target - must.length))]);
  return { ratings: Object.fromEntries(kept), leftOut: all.length - kept.length };
}

// ---------- Prompt for the hosted model ----------

// Each opening is only offered when the guest gave that fact; otherwise the model
// is pushed to invent it (e.g. "I came here with my family" with no companion picked).
const OPENINGS: { text: string; needs?: (i: DraftInput) => boolean }[] = [
  { text: "Open with the dish they ate.", needs: (i) => i.dishes.length > 0 },
  { text: "Open with who they came with.", needs: (i) => !!i.occasion },
  { text: "Open with the service.", needs: (i) => !!i.ratings.service },
  { text: "Open with what stood out most, good or bad." },
  { text: "Open mid-thought, the way people do in a quick message, without starting on 'I'." },
];
const LENGTHS = ["1 or 2 sentences", "2 sentences", "3 short sentences", "3 sentences of uneven length"];
const VOICES = [
  "Sound like a quick text to a friend.",
  "Sound brief and matter-of-fact, no filler.",
  "Sound relaxed and chatty, with contractions.",
  "Sound warm but understated.",
  "Sound like someone who rarely writes reviews: simple words, plain sentences.",
];

export function buildPrompt(full: DraftInput, rand = Math.random) {
  const { ratings, leftOut } = focusTopics(full, rand);
  const input = { ...full, ratings };
  const lines: string[] = [];
  for (const [k, v] of Object.entries(input.ratings)) lines.push(`- ${TOPICS[k as TopicKey]}: ${FEELINGS[v as Feeling]}`);
  if (input.dishes.length) lines.push(`- Dishes they ordered: ${input.dishes.join(", ")}`);
  if (input.occasion) lines.push(`- Who they came with: ${input.occasion}`);
  if (input.note) lines.push(`- Their own words: "${input.note}"`);

  const system = [
    "You help a restaurant guest put their OWN experience into words for a Google review.",
    "Write in first person as the guest, casual and natural, like a real person typing on a phone.",
    "Use ONLY the facts provided. Never invent dishes, staff names, prices, wait times or details, and never say when they visited or which meal it was.",
    "If a fact is not in the list, leave it out entirely: do not mention who they came with, the occasion, specific dishes or topics they did not rate.",
    "Reflect every feeling honestly: if something 'Could be better', say so plainly and politely. Do not make it more positive than given.",
    "Keep the strength of each feeling. 'Loved it' means really good, great, lovely or enjoyed, and nothing stronger: no 'amazing', 'fantastic', 'perfect', 'totally' or 'blew me away'. 'It was okay' means fine. 'Could be better' means mildly let down, not terrible.",
    "Never explain why something was good or bad, and never sum up the whole visit: the guest did not tell us either.",
    "Mention every topic in the list, including the good ones when there are also complaints.",
    "The feelings are button labels, not wording to copy: say each one in your own words, and never write a list of topics.",
    "Avoid stock review phrases such as 'everything about this place', 'the whole experience', 'overall', 'highly recommend' and 'I ordered the ... and loved it'.",
    "No star ratings, hashtags, emojis, headings, quotation marks or marketing language. Do not mention AI or that this was assisted.",
    "Return only the review text.",
  ].join(" ");

  const pick = pickWith(rand);
  const openings = OPENINGS.filter((o) => !o.needs || o.needs(input)).map((o) => o.text);
  const user = `What the guest told us:\n${lines.join("\n")}\n\nWrite ${pick(LENGTHS)}. ${pick(VOICES)} ${pick(openings)} Mention nothing that is not listed above.${
    leftOut > 0 ? " They rated other things too, so do not claim that everything was good or bad." : ""
  }`;
  return { system, user };
}

/** Why a Gemini call gave no usable text. `code` is safe to log and to show to staff. */
export class GeminiError extends Error {
  constructor(readonly code: string, readonly retryable: boolean) {
    super(code);
  }
}

// Words stronger than "Loved it". A guest may use them; the AI may not put them in a guest's mouth.
const GUSH =
  /\b(amazing|fantastic|incredible|unbelievable|outstanding|exceptional|phenomenal|spectacular|perfect(?:ly|ion)?|awesome|stunning|mind[- ]?blowing|flawless|to die for|best ever|the best|bl(?:e|o)wn? (?:me|us) away|out of this world|couldn['’]t (?:believe|have asked)|totally|absolutely|insanely|terrible|horrible|awful|disgusting|worst)\b/gi;

/** Strong words in a draft that the guest didn't use in their own note or dish names. */
export function strongWords(draft: string, input: DraftInput): string[] {
  const own = [input.note ?? "", ...input.dishes].join(" ").toLowerCase();
  return [...new Set((draft.match(GUSH) ?? []).map((w) => w.toLowerCase()))].filter((w) => !own.includes(w));
}

type GeminiOpts = { apiKey: string; model: string; fetchImpl?: typeof fetch; timeoutMs?: number; avoid?: string[] };

export async function generateWithGemini(input: DraftInput, opts: GeminiOpts) {
  const { system, user } = buildPrompt(input);
  const avoid = opts.avoid?.length ? ` Do not use these words, they are too strong: ${opts.avoid.join(", ")}.` : "";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.model)}:generateContent`;
  let json: { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": opts.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user + avoid }] }],
        generationConfig: { maxOutputTokens: 300, thinkingConfig: { thinkingLevel: "minimal" } },
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 7000),
    });
    // 429 (too many requests) and 5xx (Google busy) usually clear by themselves; other 4xx never do.
    if (!res.ok) throw new GeminiError(`gemini-${res.status}`, res.status === 429 || res.status >= 500);
    json = await res.json();
  } catch (e) {
    if (e instanceof GeminiError) throw e;
    throw new GeminiError((e as Error).name === "TimeoutError" ? "gemini-timeout" : "gemini-network", true);
  }
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) throw new GeminiError("gemini-empty", true);
  return text.replace(/^["']|["']$/g, "").slice(0, 1200);
}

/**
 * Up to three tries within `budgetMs`, so one busy moment at Google doesn't cost the guest their AI draft.
 * A draft with words stronger than the guest's choices is rewritten; if time or tries run out,
 * the mildest draft so far is used.
 */
export async function draftWithRetry(
  input: DraftInput,
  opts: GeminiOpts & { budgetMs?: number; pauseMs?: number },
): Promise<string> {
  const deadline = Date.now() + (opts.budgetMs ?? 11_000);
  let best: { text: string; strong: string[] } | null = null;
  let failure: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const left = deadline - Date.now();
    if (attempt > 0 && left < 1500) break;
    try {
      const text = await generateWithGemini(input, { ...opts, avoid: best?.strong, timeoutMs: Math.min(opts.timeoutMs ?? 7000, left) });
      const strong = strongWords(text, input);
      if (strong.length === 0) return text;
      if (!best || strong.length < best.strong.length) best = { text, strong };
    } catch (e) {
      failure = e;
      if (!(e instanceof GeminiError) || !e.retryable) break;
      console.warn(`Gemini try ${attempt + 1} failed: ${e.code}`);
      await new Promise((r) => setTimeout(r, (opts.pauseMs ?? 400) * (attempt + 1)));
    }
  }
  if (best) return best.text;
  throw failure;
}

// ---------- Local fallback composer ----------

// Clauses start in lower case and say only what the button said: no invented noise,
// queues or prices, because the guest never told us why.
const PHRASES: Record<TopicKey, Record<Feeling, string[]>> = {
  food: {
    loved: ["the food was really good", "I loved the food", "the food was delicious", "the food is what I'd come back for", "really happy with the food"],
    okay: ["the food was decent", "the food was fine", "the food was alright, nothing special", "I'd call the food okay"],
    improve: ["the food could have been better", "the food didn't quite do it for me", "I expected a bit more from the food", "the food needs some work"],
  },
  service: {
    loved: ["the service was great", "the staff were lovely", "the team looked after us really well", "I can't fault the service", "really good service"],
    okay: ["the service was okay", "the service was fine", "the service was decent enough", "no strong feelings about the service"],
    improve: ["the service could have been better", "the service needs some work", "the service let it down a bit", "I expected better service"],
  },
  ambience: {
    loved: ["the place has a lovely feel", "I loved the ambience", "it's a really nice place to sit", "the setting was lovely", "great atmosphere"],
    okay: ["the ambience was okay", "the setting was fine", "the place itself was alright", "the atmosphere was decent"],
    improve: ["the ambience could be better", "the place itself could use some work", "the atmosphere didn't quite work for me", "I'd have liked a nicer atmosphere"],
  },
  value: {
    loved: ["it's great value", "it was well worth the money", "the prices felt fair", "good value too", "I was happy with what I paid"],
    okay: ["the prices were about what you'd expect", "the value was fair", "the pricing was okay", "it was okay for the price"],
    improve: ["the value for money could be better", "it felt a bit pricey", "I expected more for the price", "it was a little expensive for what it was"],
  },
  cleanliness: {
    loved: ["everything was spotless", "everything was clean and tidy", "it was really clean", "they keep the place very clean"],
    okay: ["it was clean enough", "the cleanliness was fine", "the place was reasonably clean"],
    improve: ["the place could have been cleaner", "the cleanliness needs more attention", "it wasn't as clean as I'd like"],
  },
  speed: {
    loved: ["the food came out fast", "the food was nice and quick", "we didn't wait long at all", "the food arrived quickly"],
    okay: ["the wait was reasonable", "the food took a normal amount of time", "the wait was fine"],
    improve: ["the wait was longer than I'd like", "the food took a while to arrive", "the food could have been quicker", "the food was on the slow side"],
  },
};

const DISH_LINES = {
  loved: ["the {d} was the highlight", "really enjoyed the {d}", "try the {d}", "loved the {d}", "the {d} was so good", "I'd go back for the {d}"],
  lovedMany: ["the {d} were the highlights", "really enjoyed the {d}", "try the {d}", "loved the {d}", "the {d} were so good", "I'd go back for the {d}"],
  neutral: ["had the {d}", "I ordered the {d}", "went for the {d}", "tried the {d}"],
};
const OCCASION_LINES = ["came here with {o}", "went with {o}", "was here with {o}", "stopped by with {o}"];
const SOLO_LINES = ["came by on my own", "ate here on my own", "stopped in by myself"];
const OCCASION_PHRASE: Record<string, string> = {
  Family: "the family",
  Friends: "friends",
  Partner: "my partner",
};

export function composeLocal(full: DraftInput, rand = Math.random): string {
  const pick = pickWith(rand);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const input = { ...full, ratings: focusTopics(full, rand).ratings };
  const solo = input.occasion === "Just me";

  const topics = Object.entries(input.ratings) as [TopicKey, Feeling][];
  const good: string[] = [];
  const mixed: string[] = [];
  const lovedFood = input.ratings.food === "loved";
  for (const [k, f] of topics) {
    // A loved dish already says the food was good.
    if (k === "food" && lovedFood && input.dishes.length > 0) continue;
    // "we" and "us" only when the guest said they came with someone.
    const options = PHRASES[k][f].filter((p) => (input.occasion && !solo) || !/\b(we|us)\b/.test(p));
    (f === "loved" ? good : mixed).push(pick(options));
  }

  // Good points and the rest are joined in one of a few shapes, so sentences differ in length and order.
  const body: string[] = [];
  const sentences = (list: string[]) => {
    for (let i = 0; i < list.length; ) {
      const pair = i + 1 < list.length && rand() < 0.6;
      body.push(pair ? `${list[i]}${pick([" and ", ", and "])}${list[i + 1]}` : list[i]);
      i += pair ? 2 : 1;
    }
  };
  if (good.length > 0 && mixed.length > 0 && rand() < 0.6) {
    const [a, b] = rand() < 0.5 ? [good, mixed] : [mixed, good];
    const link = `${a.at(-1)}${pick([", but ", ", though "])}${b[0]}`;
    sentences(a.slice(0, -1));
    body.push(link);
    sentences(b.slice(1));
  } else {
    const groups = rand() < 0.5 ? [good, mixed] : [mixed, good];
    groups.forEach(sentences);
  }

  if (input.dishes.length) {
    const d = input.dishes.length === 1 ? input.dishes[0] : `${input.dishes.slice(0, -1).join(", ")} and ${input.dishes.at(-1)}`;
    const lines = lovedFood ? (input.dishes.length > 1 ? DISH_LINES.lovedMany : DISH_LINES.loved) : DISH_LINES.neutral;
    body.splice(!lovedFood || rand() < 0.5 ? 0 : body.length, 0, pick(lines).replace("{d}", () => d));
  }
  if (input.occasion && rand() < 0.6) {
    body.unshift(solo ? pick(SOLO_LINES) : pick(OCCASION_LINES).replace("{o}", OCCASION_PHRASE[input.occasion] ?? input.occasion.toLowerCase()));
  }
  const parts = body.map((s) => `${cap(s)}.`);
  if (input.note) {
    const note = /[.!?]$/.test(input.note) ? cap(input.note) : `${cap(input.note)}.`;
    if (rand() < 0.3) parts.unshift(note);
    else parts.push(note);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export type DraftResult = {
  draft: string;
  source: "ai" | "local";
  /** Only with source "local": no-key, limit, limit-unavailable or gemini-*. */
  fallback?: string;
};

export async function generateDraft(input: DraftInput, opts: { allowAi?: () => Promise<Allowance> } = {}): Promise<DraftResult> {
  const local = (fallback: string): DraftResult => ({ draft: composeLocal(input), source: "local", fallback });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return local("no-key");
  // The rate limit is only checked (and counted) when a Gemini call would actually happen.
  const allowance = opts.allowAi ? await opts.allowAi() : "ok";
  if (allowance !== "ok") return local(allowance);
  try {
    return { draft: await draftWithRetry(input, { apiKey, model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" }), source: "ai" };
  } catch (e) {
    const code = e instanceof GeminiError ? e.code : "gemini-error";
    console.warn("Gemini draft failed, using local composer:", code);
    return local(code);
  }
}
