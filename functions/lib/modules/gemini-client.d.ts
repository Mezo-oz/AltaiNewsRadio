/**
 * Gemini API Client
 *
 * Provides reasoning, synthesis, and validation layers for assessments.
 *
 * Add to: functions/src/modules/gemini-client.ts
 */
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
    evidence_quality?: string;
}
export interface ValidationResult {
    valid: boolean;
    issues: string[];
    corrected_probability?: number;
}
export declare function runReasoningLayer(marketQuestion: string, polymarketProb: number, indicators: any[], worldModelContext: string, recentOsint: string[]): Promise<ReasoningOutput>;
export declare function runSynthesisLayer(marketQuestion: string, reasoning: ReasoningOutput): Promise<SynthesisOutput>;
export declare function runValidationLayer(marketQuestion: string, reasoning: ReasoningOutput, synthesis: SynthesisOutput): Promise<ValidationResult>;
export declare function extractIndicators(osintText: string): Promise<any[]>;
//# sourceMappingURL=gemini-client.d.ts.map