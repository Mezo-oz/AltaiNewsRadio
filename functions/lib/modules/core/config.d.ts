/**
 * RUNTIME CONFIG - TUNABLE CONSTANTS
 *
 * All tunable constants in one place.
 * Supports Firebase Remote Config override.
 *
 * @version 1.0.0
 */
export interface AltaiConfig {
    evidenceMassNormalization: number;
    tierWeights: {
        tier1: number;
        tier2: number;
        tier3: number;
    };
    recencyWeights: {
        veryFresh: number;
        fresh: number;
        recent: number;
        aging: number;
        stale: number;
    };
    minEvidenceMassToAssess: number;
    minEvidenceMassForTriage: number;
    minSourceDiversity: number;
    maxDaysStale: number;
    minRecentPackets: number;
    recentWindowHours: number;
    maxFallbackPerMarketPerWeek: number;
    minHoursBetweenAssessments: number;
    maxSourcesDisplayed: number;
    minSourcesDisplayed: number;
    costDeepAssessment: number;
    costTriageAssessment: number;
    costFallbackAssessment: number;
    freshnessSLOWindowHours: number;
    alertOnStaleCountries: boolean;
    alertOnAnomalies: boolean;
    slackWebhookUrl?: string;
}
export declare const DEFAULT_CONFIG: AltaiConfig;
export declare function getConfig(): Promise<AltaiConfig>;
export declare function getConfigSync(): AltaiConfig;
export declare function updateConfig(updates: Partial<AltaiConfig>): Promise<void>;
export declare function getEvidenceMassNormalization(): Promise<number>;
export declare function getTierWeight(tier: 1 | 2 | 3): Promise<number>;
export declare function getSlackWebhookUrl(): Promise<string | undefined>;
//# sourceMappingURL=config.d.ts.map