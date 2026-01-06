/**
 * GEMINI CLIENT
 *
 * API client for Gemini with model tier enforcement.
 *
 * MODEL TIER ENFORCEMENT:
 * - BELIEF_LAYER (probability computation): gemini-2.5-pro
 * - SYNTHESIS_LAYER (narrative only): gemini-2.5-flash
 *
 * @version 4.4
 */
export type GeminiModelTier = 'BELIEF_LAYER' | 'SYNTHESIS_LAYER';
export declare const MODEL_CONFIG: {
    readonly BELIEF_LAYER: "gemini-2.5-pro";
    readonly SYNTHESIS_LAYER: "gemini-2.5-flash";
};
export declare function callGemini(systemPrompt: string, userPrompt: string, apiKey: string, tier?: GeminiModelTier): Promise<string>;
export declare function parsePhase1Response(response: string): any;
export declare function parsePhase2Response(response: string): {
    bluf: string;
    fullBrief: string;
};
//# sourceMappingURL=gemini-client.d.ts.map