export interface Region {
  id: string;
  name: string;
  description?: string;
  schemaVersion: number;
}

export const REGIONS: Region[] = [
  { id: "ukraine", name: "Ukraine", schemaVersion: 1 },
  { id: "israel", name: "Israel", schemaVersion: 1 },
  { id: "gaza", name: "Gaza", schemaVersion: 1 },
  { id: "iran", name: "Iran", schemaVersion: 1 },
  { id: "china", name: "China", schemaVersion: 1 },
  { id: "taiwan", name: "Taiwan", schemaVersion: 1 },
  { id: "yemen", name: "Yemen", schemaVersion: 1 }
];
