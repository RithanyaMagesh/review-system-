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

export const OCCASIONS = ["Family meal", "With friends", "Date", "Solo", "Work lunch", "Celebration"] as const;

