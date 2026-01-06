"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.MODEL_CONFIG = void 0;
exports.callGemini = callGemini;
exports.parsePhase1Response = parsePhase1Response;
exports.parsePhase2Response = parsePhase2Response;
const firebase_functions_1 = require("firebase-functions");
const belief_layer_model_enforcement_1 = require("../belief-layer-model-enforcement");
exports.MODEL_CONFIG = {
    BELIEF_LAYER: 'gemini-2.5-pro',
    SYNTHESIS_LAYER: 'gemini-2.5-flash'
};
// ═══════════════════════════════════════════════════════════════════════════════
// GEMINI API CALL
// ═══════════════════════════════════════════════════════════════════════════════
async function callGemini(systemPrompt, userPrompt, apiKey, tier = 'SYNTHESIS_LAYER') {
    var _a, _b, _c, _d, _e;
    const modelId = exports.MODEL_CONFIG[tier];
    firebase_functions_1.logger.info(`[Gemini] Invoking ${modelId} (tier: ${tier})`);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [
                { role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }
            ],
            generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 2048
            }
        })
    });
    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Gemini API error (${modelId}): ${error}`);
    }
    const data = await response.json();
    (0, belief_layer_model_enforcement_1.logBeliefLayerUsage)(modelId, tier === 'BELIEF_LAYER' ? 'probability_computation' : 'narrative_synthesis', { success: true });
    return ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
}
// ═══════════════════════════════════════════════════════════════════════════════
// JSON PARSING
// ═══════════════════════════════════════════════════════════════════════════════
function parsePhase1Response(response) {
    // Extract JSON from response (may be wrapped in markdown)
    let jsonStr = response.trim();
    // Remove markdown code blocks if present
    if (jsonStr.startsWith('```json')) {
        jsonStr = jsonStr.slice(7);
    }
    else if (jsonStr.startsWith('```')) {
        jsonStr = jsonStr.slice(3);
    }
    if (jsonStr.endsWith('```')) {
        jsonStr = jsonStr.slice(0, -3);
    }
    jsonStr = jsonStr.trim();
    try {
        return JSON.parse(jsonStr);
    }
    catch (error) {
        firebase_functions_1.logger.error('[Gemini] Failed to parse Phase 1 JSON response', {
            error,
            responsePreview: response.substring(0, 200)
        });
        throw new Error('Failed to parse Phase 1 JSON response');
    }
}
function parsePhase2Response(response) {
    var _a;
    const text = response.trim();
    // Try to extract BLUF
    const blufMatch = text.match(/(?:BLUF|Bottom Line)[:\s]*([^\n]+(?:\n[^\n]+)?)/i);
    const bluf = ((_a = blufMatch === null || blufMatch === void 0 ? void 0 : blufMatch[1]) === null || _a === void 0 ? void 0 : _a.trim()) || text.split('\n')[0];
    return {
        bluf,
        fullBrief: text
    };
}
//# sourceMappingURL=gemini-client.js.map