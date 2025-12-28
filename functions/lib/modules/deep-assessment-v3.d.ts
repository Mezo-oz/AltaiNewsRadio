/**
 * DEEP ASSESSMENT V3 - Full Intelligence Pipeline
 *
 * This replaces deepAssessmentV2.ts with proper full-text intelligence.
 *
 * Key Changes from V2:
 * 1. Uses /articles/{id} as single source of truth
 * 2. Passes FULL TEXT to LLM (not 200 char snippets)
 * 3. Complete audit trail for every assessment
 * 4. Source attribution for all claims
 * 5. assessmentProof for cryptographic timestamping readiness
 */
import { FormattedIntelligence } from './assessment-data';
interface BLUFAssessment {
    probability: number;
    confidenceLevel: 'high' | 'medium' | 'low';
    bluf: string;
    assessment: string;
    keyDrivers: {
        driver: string;
        direction: 'increase' | 'decrease';
        confidence: string;
    }[];
    keyRisks: {
        risk: string;
        likelihood: string;
    }[];
    signposts: string[];
    sourcesUsed: string[];
}
interface RedTeamResult {
    criticalChallenges: string[];
    overallRiskToAssessment: 'high' | 'medium' | 'low';
    redTeamSummary: string;
}
/**
 * Run BLUF Assessment with FULL intelligence context
 */
declare function runBLUFAssessmentWithFullContext(marketQuestion: string, region: string, polymarketProb: number, intelligence: FormattedIntelligence): Promise<BLUFAssessment>;
/**
 * Run Red Team Challenge
 */
declare function runRedTeamChallenge(marketQuestion: string, blufAssessment: BLUFAssessment): Promise<RedTeamResult>;
export declare const getDeepAssessmentV3: import("firebase-functions/v2/https").HttpsFunction;
export declare const batchDeepAssessV3: import("firebase-functions/v2/https").HttpsFunction;
export declare const auditAssessment: import("firebase-functions/v2/https").HttpsFunction;
export { runBLUFAssessmentWithFullContext, runRedTeamChallenge };
//# sourceMappingURL=deep-assessment-v3.d.ts.map