export interface Source {
  id: string;
  name: string;
  type: "osint" | "official" | "market" | "analysis";
  reliabilityBand?: "A" | "B" | "C";
  schemaVersion: number;
}

export const SOURCES: Source[] = [
  { id: "isw", name: "Institute for the Study of War", type: "analysis", reliabilityBand: "A", schemaVersion: 1 },
  { id: "rybar", name: "Rybar", type: "osint", reliabilityBand: "B", schemaVersion: 1 }
];
