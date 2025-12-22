export interface IndicatorRegistry {
  id: string;
  name: string;
  description?: string;
  schemaVersion: number;
}

export const INDICATORS: IndicatorRegistry[] = [
  { id: "diplomatic-signals", name: "Diplomatic signaling", schemaVersion: 1 },
  { id: "military-tempo", name: "Military tempo", schemaVersion: 1 },
  { id: "external-support", name: "External support", schemaVersion: 1 }
];
