/**
 * OpenTimestamps Assessment Anchoring
 *
 * Cryptographically timestamps assessments for tamper-evident proof of existence.
 * Uses OpenTimestamps to anchor hashes to Bitcoin blockchain.
 */
/**
 * Anchor an assessment with OpenTimestamps
 * Called after assessment is written to Firebase
 */
export declare const anchorAssessment: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Anchor assessment automatically after deep assessment completes
 * This can be called from deep-assessment-v3.ts after saving
 */
export declare function anchorAssessmentInternal(assessmentId: string, assessment: any): Promise<{
    ok: boolean;
    contentHash?: string;
    error?: string;
}>;
//# sourceMappingURL=anchorAssessment.d.ts.map