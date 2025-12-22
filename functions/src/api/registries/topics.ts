export interface Topic {
  slug: string;
  name: string;
  schemaVersion: number;
}

export const TOPICS: Topic[] = [
  { slug: "ceasefire", name: "Ceasefire", schemaVersion: 1 },
  { slug: "military", name: "Military Operations", schemaVersion: 1 },
  { slug: "diplomacy", name: "Diplomacy", schemaVersion: 1 },
  { slug: "economy", name: "Economy", schemaVersion: 1 },
  { slug: "internal-politics", name: "Internal Politics", schemaVersion: 1 }
];
