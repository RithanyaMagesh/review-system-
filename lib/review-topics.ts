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

// "Who were you with?" on the guest page. Stored in the occasion column.
export const OCCASIONS = ["Family", "Friends", "Partner", "Just me"] as const;

// Guest-facing names where they differ from the dashboard names.
export const GUEST_TOPIC_LABEL: Partial<Record<keyof typeof TOPICS, string>> = { food: "The food", ambience: "The place" };

