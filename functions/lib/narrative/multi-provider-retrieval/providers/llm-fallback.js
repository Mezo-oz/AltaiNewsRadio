"use strict";
/**
 * LLMFallbackProvider - Tier D provider, last resort, guarded
 * Only used if ALL other providers fail
 * ONLY for general_context - nothing else
 * @module narrative/multi-provider-retrieval/providers/llm-fallback
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LLMFallbackProvider = void 0;
const config_1 = require("../config");
const query_templates_1 = require("../../query-templates");
class LLMFallbackProvider {
    constructor() {
        this.name = 'LLMFallbackProvider';
        this.tier = 'D';
        this.supports = ['general_context'];
    }
    isAvailable() {
        try {
            return !!config_1.geminiApiKey.value();
        }
        catch (_a) {
            return false;
        }
    }
    async retrieve(task, context) {
        var _a, _b, _c, _d, _e;
        const startTime = Date.now();
        if (task.artifactType !== 'general_context') {
            return {
                success: false,
                error: `LLM fallback not permitted for ${task.artifactType} - only general_context allowed`,
                providerName: this.name,
                durationMs: Date.now() - startTime
            };
        }
        if (!this.isAvailable()) {
            return {
                success: false,
                error: 'LLM API key not configured',
                providerName: this.name,
                durationMs: Date.now() - startTime
            };
        }
        try {
            const apiKey = config_1.geminiApiKey.value();
            const params = task.getParams(context);
            const { query } = (0, query_templates_1.compileQuery)(task.queryTemplateId, params);
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                            role: 'user',
                            parts: [{
                                    text: `Provide CONTEXTUAL BACKGROUND for: ${query}

CRITICAL RULES:
1. This is CONTEXTUAL BACKGROUND only, NOT factual claims
2. State only widely-known, historical, or general knowledge
3. NO predictions, probabilities, or forecasts
4. NO event-specific factual claims (e.g., "the attack happened on X date")
5. NO statistics, numbers, or quantitative data
6. NO current positions, officeholders, or recent appointments
7. If you cannot provide background without specific facts, say so

Return JSON:
{
  "contentType": "contextual_background",
  "background": "...",
  "topics": [...],
  "limitations": "What this context does NOT cover",
  "disclaimer": "This is general background, not verified factual reporting"
}`
                                }]
                        }],
                    generationConfig: { temperature: 0.1, maxOutputTokens: 1024 }
                })
            });
            if (!response.ok) {
                return {
                    success: false,
                    error: `LLM API error: ${response.status}`,
                    providerName: this.name,
                    durationMs: Date.now() - startTime
                };
            }
            const data = await response.json();
            const text = ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (!jsonMatch) {
                return {
                    success: false,
                    error: 'LLM did not return valid JSON',
                    providerName: this.name,
                    durationMs: Date.now() - startTime
                };
            }
            const extracted = JSON.parse(jsonMatch[0]);
            extracted.contentType = 'contextual_background';
            extracted.disclaimer = extracted.disclaimer || 'This is general background, not verified factual reporting';
            const artifact = {
                artifactType: 'general_context',
                scope: task.scope,
                asOf: new Date().toISOString(),
                retrievedAt: new Date().toISOString(),
                ttlDays: 1,
                source: {
                    provider: 'llm_fallback',
                    tier: 'D',
                    publisher: 'Gemini (fallback)'
                },
                extraction: {
                    method: 'llm_generate',
                    extractorModel: 'gemini-2.0-flash',
                    notes: 'fallback used - all authoritative providers failed',
                    warnings: [
                        'This is LLM-generated contextual background, NOT retrieved from authoritative sources',
                        'Do not treat this as factual reporting',
                        'Cannot contain event-specific claims unless sourced by URL',
                        'Short TTL (1 day) - should be replaced by authoritative retrieval'
                    ]
                },
                uiBadge: {
                    show: true,
                    type: 'warning',
                    icon: '⚠️',
                    text: 'Context only (no authoritative sources available)',
                    tooltip: 'This information was generated by an AI model because no authoritative sources were available. Treat as general background only.'
                },
                value: extracted
            };
            if (task.scope !== 'global') {
                artifact.region = context.region;
                if (task.scope === 'market')
                    artifact.marketId = context.marketId;
            }
            return {
                success: true,
                artifact: artifact,
                providerName: this.name,
                durationMs: Date.now() - startTime
            };
        }
        catch (error) {
            return {
                success: false,
                error: error.message,
                providerName: this.name,
                durationMs: Date.now() - startTime
            };
        }
    }
}
exports.LLMFallbackProvider = LLMFallbackProvider;
//# sourceMappingURL=llm-fallback.js.map