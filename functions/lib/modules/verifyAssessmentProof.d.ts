/**
 * OpenTimestamps Proof Verification
 *
 * Scheduled function that checks unverified proofs for Bitcoin confirmation.
 * Updates proof status when anchoring is complete.
 */
/**
 * Scheduled verification - runs every 6 hours
 * Checks all unverified proofs for Bitcoin confirmation
 */
export declare const verifyAssessmentProofs: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual trigger for proof verification (for testing)
 */
export declare const verifyProofsManual: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get proof status for an assessment
 */
export declare const getProofStatus: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=verifyAssessmentProof.d.ts.map