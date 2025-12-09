/**
 * OpenTimestamps Integration Module
 *
 * Provides cryptographic proof that assessments existed at a specific time
 * by anchoring SHA-256 hashes to the Bitcoin blockchain via OpenTimestamps.
 *
 * Flow:
 * 1. Assessment created → hash generated → submitted to OTS calendars
 * 2. Returns "pending" proof (.ots file)
 * 3. Scheduled job upgrades pending proofs once anchored to Bitcoin
 * 4. Users can independently verify any assessment
 */
interface AssessmentForHash {
    marketId?: string;
    id?: string;
    question?: string;
    marketQuestion?: string;
    probability?: number;
    aiProbability?: number;
    reasoning?: string;
    rationale?: string;
    stance?: string;
    confidence?: string;
    timestamp?: number;
    assessedAt?: number;
    createdAt?: number;
    keyIndicators?: string[];
    recentDevelopments?: string[];
}
interface HashResult {
    hash: string;
    canonical: object;
    algorithm: string;
}
/**
 * Creates a canonical hash of an assessment
 * Normalizes the data to ensure consistent hashing
 */
declare function hashAssessment(assessment: AssessmentForHash): HashResult;
/**
 * Hash any JSON data (for generic use)
 */
declare function hashData(data: any): string;
/**
 * Timestamp an assessment and store proof
 */
export declare const timestampAssessment: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Verify an assessment's timestamp
 */
export declare const verifyTimestamp: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get all timestamps for a region/market
 */
export declare const getTimestamps: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Scheduled job to upgrade pending timestamps
 * Checks if pending proofs have been confirmed on Bitcoin
 */
export declare const upgradePendingTimestamps: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual HTTP trigger to upgrade pending timestamps (for testing)
 */
export declare const upgradePendingTimestampsNow: import("firebase-functions/v2/https").HttpsFunction;
export { hashAssessment, hashData };
//# sourceMappingURL=timestamps.d.ts.map