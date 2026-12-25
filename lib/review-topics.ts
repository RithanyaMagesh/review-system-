// Shared between the client page and the server draft generator.
export const TOPICS = {
  food: "Food",
  service: "Service",
  ambience: "Ambience",
  value: "Value for money",
  cleanliness: "Cleanliness",
  speed: "Speed",
} as const;
export type TopicKey = keyof typeof TOPICS;

export const FEELINGS = { loved: "Loved it", okay: "It was okay", improve: "Could be better" } as const;
export type Feeling = keyof typeof FEELINGS;

// Own keys only: a plain `in` check also accepts "toString" and "constructor".
export const isTopic = (v: unknown): v is TopicKey => typeof v === "string" && Object.hasOwn(TOPICS, v);
export const isFeeling = (v: unknown): v is Feeling => typeof v === "string" && Object.hasOwn(FEELINGS, v);

/** Drops repeats that differ only in capitals ("Dal", "dal"). */
export const uniqueDishes = (list: string[]) => list.filter((d, i) => list.findIndex((x) => x.toLowerCase() === d.toLowerCase()) === i);

// Left to right on the guest page: "Loved it" sits on the right, under the thumb.
export const GUEST_FEELING_ORDER: readonly Feeling[] = ["improve", "okay", "loved"];

// "Who were you with?" on the guest page. Stored in the occasion column.
export const OCCASIONS = ["Family", "Friends", "Partner", "Just me"] as const;

// Guest-facing names where they differ from the dashboard names.
export const GUEST_TOPIC_LABEL: Partial<Record<keyof typeof TOPICS, string>> = { food: "The food", ambience: "The place" };

