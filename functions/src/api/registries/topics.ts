export interface Topic {
  id: string;
  name: string;
  schemaVersion: number;
}

export const TOPICS: Topic[] = [
  { id: "ceasefire", name: "Ceasefire", schemaVersion: 1 },
  { id: "military", name: "Military Operations", schemaVersion: 1 },
  { id: "diplomacy", name: "Diplomacy", schemaVersion: 1 },
  { id: "economy", name: "Economy", schemaVersion: 1 },
  { id: "internal-politics", name: "Internal Politics", schemaVersion: 1 }
];
