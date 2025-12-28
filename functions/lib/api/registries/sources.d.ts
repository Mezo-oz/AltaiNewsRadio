export interface Source {
    id: string;
    name: string;
    type: "osint" | "official" | "market" | "analysis";
    reliabilityBand?: "A" | "B" | "C";
    schemaVersion: number;
}
export declare const SOURCES: Source[];
//# sourceMappingURL=sources.d.ts.map