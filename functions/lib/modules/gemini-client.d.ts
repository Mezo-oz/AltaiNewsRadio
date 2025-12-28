/**
 * Gemini API Client - Canonical BLUF Intelligence System
 *
 * Provides:
 * 1. BLUF Assessment Layer (main driver)
 * 2. Red Team Challenge Layer
 * 3. Post-Resolution Learning Layer
 *
 * Updated: functions/src/modules/gemini-client.ts
 */
export interface KeyDriver {
    driver: string;
    impact: string;
    direction: 'increase' | 'decrease';
    confidence: 'high' | 'medium' | 'low';
}
export interface KeyRisk {
    risk: string;
    impact: string;
    likelihood: 'high' | 'medium' | 'low';
}
export interface Signposts {
    increaseProbability: string[];
    decreaseProbability: string[];
}
export interface BLUFAssessment {
    bluf: string;
    assessment: string;
    probability: number;
    keyDrivers: KeyDriver[];
    keyRisks: KeyRisk[];
    signposts: Signposts;
    confidenceLevel: 'high' | 'medium' | 'low';
}
export interface RedTeamResult {
    redTeamSummary: string;
    criticalChallenges: string[];
    overconfidenceFlags: string[];
    missingConsiderations: string[];
    overallRiskToAssessment: 'low' | 'medium' | 'high';
}
export interface LearningResult {
    forecastAccuracy: 'correct' | 'incorrect' | 'partial';
    keyDriversCorrect: string[];
    keyDriversIncorrect: string[];
    missedSignals: string[];
    indicatorPerformance: {
        indicator: string;
        performedAsExpected: boolean;
        notes: string;
    }[];
    confidenceCalibration: 'overconfident' | 'underconfident' | 'well-calibrated';
    learningSummary: string;
}
export interface ReasoningOutput {
    reasoning_chain: {
        step: number;
        observation: string;
        implication: string;
        confidence: number;
    }[];
    probability_calculation: {
        base_rate: number;
        adjustments: {
            factor: string;
            delta: number;
            evidence: string;
        }[];
        final_probability: number;
    };
    scenarios: {
        name: string;
        probability: number;
        description: string;
        key_triggers: string[];
    }[];
    key_factors: {
        bullish: string[];
        bearish: string[];
    };
    key_actors: {
        name: string;
        role: string;
        likely_action: string;
    }[];
}
export interface SynthesisOutput {
    bluf: string;
    probability: number;
    confidence: 'high' | 'medium' | 'low';
    drivers: string[];
    risks: string[];
    timeline?: string;
}
export interface ValidationResult {
    valid: boolean;
    issues: string[];
    corrected_probability?: number;
}
export declare function runBLUFAssessment(marketQuestion: string, region: string, modelProbability: number, polymarketProbability: number, timeHorizon: string, indicatorSummary: string, osintSummary: string): Promise<BLUFAssessment>;
export declare function runRedTeamChallenge(marketQuestion: string, assessment: BLUFAssessment): Promise<RedTeamResult>;
export declare function runPostResolutionLearning(marketQuestion: string, resolvedOutcome: 'YES' | 'NO', finalProbability: number, assessment: BLUFAssessment, redTeam: RedTeamResult): Promise<LearningResult>;
export declare function runReasoningLayer(marketQuestion: string, polymarketProb: number, indicators: any[], worldModelContext: string, recentOsint: string[]): Promise<ReasoningOutput>;
export declare function runSynthesisLayer(marketQuestion: string, reasoning: ReasoningOutput): Promise<SynthesisOutput>;
export declare function runValidationLayer(marketQuestion: string, reasoning: ReasoningOutput, synthesis: SynthesisOutput): Promise<ValidationResult>;
export declare function extractIndicators(osintText: string): Promise<any[]>;
//# sourceMappingURL=gemini-client.d.ts.map