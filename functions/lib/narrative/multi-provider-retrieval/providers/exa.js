"use strict";
/**
 * ExaProvider - Tier B provider for semantic search (precedents, treaties)
 * @module narrative/multi-provider-retrieval/providers/exa
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExaProvider = void 0;
const config_1 = require("../config");
const query_templates_1 = require("../../query-templates");
class ExaProvider {
    constructor() {
        this.name = 'ExaProvider';
        this.tier = 'B';
        this.supports = ['historical_precedent_summary', 'analog_timeline_stats', 'base_rate_data', 'treaty_text_reference'];
    }
    isAvailable() {
        try {
            return !!config_1.exaApiKey.value();
        }
        catch (_a) {
            return false;
        }
    }
    async retrieve(task, context) {
        const startTime = Date.now();
        try {
            let apiKey;
            try {
                apiKey = config_1.exaApiKey.value();
            }
            catch (_a) {
                return { success: false, error: 'Exa API key not configured', providerName: this.name, durationMs: Date.now() - startTime };
            }
            const params = task.getParams(context);
            const { query } = (0, query_templates_1.compileQuery)(task.queryTemplateId, params);
            const response = await fetch('https://api.exa.ai/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
                body: JSON.stringify({ query, type: 'neural', numResults: 10, contents: { text: { maxCharacters: 5000 } } })
            });
            if (!response.ok) {
                return { success: false, error: `Exa API error: ${response.status}`, providerName: this.name, durationMs: Date.now() - startTime };
            }
            const data = await response.json();
            const artifact = await this.extractArtifact(task, data.results, context);
            if (!artifact) {
                return { success: false, error: 'Could not extract artifact from Exa results', providerName: this.name, durationMs: Date.now() - startTime };
            }
            return { success: true, artifact, providerName: this.name, durationMs: Date.now() - startTime };
        }
        catch (error) {
            return { success: false, error: error.message, providerName: this.name, durationMs: Date.now() - startTime };
        }
    }
    async extractArtifact(task, results, context) {
        var _a, _b, _c, _d, _e, _f, _g;
        if (!(results === null || results === void 0 ? void 0 : results.length))
            return null;
        try {
            const apiKey = config_1.geminiApiKey.value();
            const sourceText = results.slice(0, 5).map((r, i) => { var _a; return `Source ${i + 1}: ${r.title}\n${((_a = r.text) === null || _a === void 0 ? void 0 : _a.substring(0, 1500)) || ''}`; }).join('\n\n');
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: `Extract ONLY facts for ${task.artifactType}:\n\n${sourceText}\n\nReturn valid JSON only.` }] }],
                    generationConfig: { temperature: 0.1, maxOutputTokens: 2048 }
                })
            });
            if (!response.ok)
                return null;
            const data = await response.json();
            const text = ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (!jsonMatch)
                return null;
            const source = {
                provider: 'exa',
                tier: 'B',
                publisher: 'Multiple sources'
            };
            if ((_f = results[0]) === null || _f === void 0 ? void 0 : _f.url)
                source.url = results[0].url;
            const artifact = {
                artifactType: task.artifactType,
                scope: task.scope,
                asOf: ((_g = results[0]) === null || _g === void 0 ? void 0 : _g.publishedDate) || new Date().toISOString(),
                retrievedAt: new Date().toISOString(),
                ttlDays: task.ttlDays,
                source,
                extraction: { method: 'llm_extract', extractorModel: 'gemini-2.0-flash' },
                value: JSON.parse(jsonMatch[0])
            };
            if (task.scope !== 'global') {
                artifact.region = context.region;
                if (task.scope === 'market')
                    artifact.marketId = context.marketId;
            }
            return artifact;
        }
        catch (_h) {
            return null;
        }
    }
}
exports.ExaProvider = ExaProvider;
//# sourceMappingURL=exa.js.map