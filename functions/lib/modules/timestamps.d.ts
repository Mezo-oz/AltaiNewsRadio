/**
 * OpenTimestamps Integration for Deep Assessment V4
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * TRUST MODEL
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * This module provides cryptographic timestamping of assessment commitments.
 *
 * PURPOSE:
 * Prove that a forecast existed at or before a given time, preventing
 * retroactive modification of predictions after outcomes are known.
 *
 * WHAT WE TIMESTAMP:
 * A deterministic "commitment payload" containing ONLY:
 * - marketId, region, deadline
 * - Final clamped probability
 * - Archetype and assessment type
 * - Break conditions met
 * - Hash of full Phase 1 audit
 *
 * WHAT WE DO NOT TIMESTAMP:
 * - Prose/narrative (Phase 2 output)
 * - Raw LLM output
 * - OSINT packets
 * - Any mutable or UI-rendered content
 *
 * FLOW:
 * 1. Phase 1 completes → probability locked
 * 2. Commitment payload created from Phase 1 output
 * 3. SHA-256 hash computed
 * 4. Hash submitted to OpenTimestamps (async, non-blocking)
 * 5. Proof stored in Firebase
 * 6. Badge reflects status: pending → verified
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 */
import * as functions from 'firebase-functions';
/**
 * The commitment payload - ONLY deterministic, locked values
 * This is what gets hashed and timestamped
 */
export interface AssessmentCommitment {
    marketId: string;
    region: string;
    deadline: string | null;
    probability: number;
    confidenceBand: [number, number] | null;
    assessmentType: string;
    actorArchetype: string | null;
    breakConditionsMet: string[];
    phase1AuditHash: string;
    createdAt: number;
}
/**
 * Proof metadata stored alongside assessment
 */
export interface TimestampProof {
    commitmentHash: string;
    commitment: AssessmentCommitment;
    opentimestamps: {
        status: 'pending' | 'stamped' | 'failed';
        proofRef?: string;
        proofBase64?: string;
        submittedAt: number;
        stampedAt?: number;
        error?: string;
    };
}
/**
 * Create a deterministic commitment payload from Phase 1 results
 *
 * IMPORTANT: This must be called AFTER Phase 1 completes
 * The commitment captures the locked probability before Phase 2 prose generation
 */
export declare function createCommitmentPayload(marketId: string, region: string, deadline: string | null, phase1Result: {
    clampedProbability: number;
    assessmentType: string;
    actorArchetype: string | null;
    confidenceBand: [number, number] | null;
    breakConditionsMet: string[];
}, phase1AuditHash: string): AssessmentCommitment;
/**
 * Create canonical JSON string with stable key ordering
 * This ensures the same payload always produces the same hash
 */
declare function canonicalize(obj: any): string;
/**
 * Compute SHA-256 hash of commitment payload
 */
export declare function hashCommitment(commitment: AssessmentCommitment): string;
/**
 * Submit hash to OpenTimestamps public calendars
 *
 * This is a fire-and-forget operation - it should not block assessment publishing
 * The proof will be upgraded to Bitcoin-anchored over time (usually ~24 hours)
 *
 * NOTE: Using HTTP API to public calendars. For production, consider running
 * your own calendar server or using a dedicated timestamping service.
 */
declare function submitToOpenTimestamps(hashHex: string): Promise<{
    success: boolean;
    proofBase64?: string;
    error?: string;
}>;
/**
 * Timestamp an assessment commitment
 *
 * Call this AFTER Phase 1 completes, BEFORE or DURING Phase 2
 *
 * This function:
 * 1. Creates the commitment payload
 * 2. Computes the hash
 * 3. Submits to OpenTimestamps (async)
 * 4. Stores proof metadata in Firebase
 *
 * IMPORTANT: This is non-blocking. Assessment publishes regardless of timestamp success.
 */
export declare function timestampAssessmentCommitment(marketId: string, region: string, deadline: string | null, phase1Result: {
    clampedProbability: number;
    assessmentType: string;
    actorArchetype: string | null;
    confidenceBand: [number, number] | null;
    breakConditionsMet: string[];
}, phase1AuditHash: string): Promise<TimestampProof>;
/**
 * Get proof status for an assessment
 * Called by the getProofStatus Cloud Function
 */
export declare function getProofStatus(region: string, marketId: string): Promise<{
    ok: boolean;
    status: 'pending' | 'verified' | 'unavailable';
    commitmentHash?: string;
    stampedAt?: number;
}>;
/**
 * Upgrade pending proofs to Bitcoin-anchored
 *
 * This should run as a scheduled Cloud Function (e.g., every 6 hours)
 * OpenTimestamps proofs start as calendar timestamps and get upgraded
 * to Bitcoin-anchored after ~1-2 Bitcoin blocks (~20 min to 2 hours)
 *
 * TODO: Implement upgrade logic using opentimestamps-client
 */
export declare function upgradePendingProofs(): Promise<void>;
export { canonicalize, submitToOpenTimestamps };
/**
 * HTTP Cloud Function to get proof status for VerificationBadge
 *
 * Query params:
 * - region: string (required)
 * - marketId: string (required)
 *
 * OR for backwards compatibility:
 * - assessmentId: string (format: "region/marketId")
 */
export declare const getProofStatusFunction: functions.https.HttpsFunction;
//# sourceMappingURL=timestamps.d.ts.map