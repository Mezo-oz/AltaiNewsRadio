/**
 * ASSESSMENT HARDENING - ELIGIBILITY METRICS
 *
 * Functions for computing eligibility metrics from OSINT data.
 *
 * @version 1.0.0
 */
export declare function countRecentPackets(country: string, windowHours?: number): Promise<{
    count: number;
    oldestAgeHours: number;
    newestAgeHours: number;
}>;
export declare function computeSourceDiversity(country: string, windowHours?: number): Promise<{
    score: number;
    uniqueSources: number;
    totalPackets: number;
}>;
export declare function computeEvidenceMass(recentPacketCount: number, newestPacketAgeHours: number, sourceDiversityScore: number): number;
export declare function wouldUseFallback(evidenceMassScore: number, recentPacketCount: number): boolean;
export declare function getFallbackCountThisWeek(marketId: string): Promise<number>;
export declare function getHoursSinceLastAssessment(marketId: string): Promise<number>;
//# sourceMappingURL=eligibility-metrics.d.ts.map