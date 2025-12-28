/**
 * Learning Types (Scaffold Only)
 */
export interface LearningInput {
    resolutionId: string;
    marketId: string;
    region: string;
    outcome: "Yes" | "No";
    probabilityAtResolution: number;
}
export interface LearningResult {
    applied: false;
    reason: string;
}
//# sourceMappingURL=types.d.ts.map