"use strict";
/**
 * MULTI-PROVIDER ARTIFACT RETRIEVAL (CORRECTED)
 *
 * Routes retrieval tasks to the correct provider per artifact type.
 * Provider selection is DETERMINISTIC and CODE-DEFINED — never LLM-driven.
 *
 * PROVIDER CLASSES (6 total):
 * - DirectDataProvider (Tier A): Oil, gas, FX, commodities, shipping
 * - GovernmentFeedProvider (Tier A): Sanctions, trade data, economic indicators
 * - ISWProvider (Tier A): Authoritative battlefield analysis
 * - HumanitarianProvider (Tier A): UNHCR, IOM, OCHA data
 * - ExaProvider (Tier B): Semantic search for precedents, treaties
 * - NewsProvider (Tier B): Reuters, AP, FT for rhetoric, events
 * - ValyuProvider (Tier C): Optional, context-only, never quantitative
 *
 * NO GENERIC WEB SEARCH FALLBACK (NO BING).
 * If all providers fail → artifact = UNRETRIEVABLE → surfaced in missingData.
 *
 * @version 2.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDERS = exports.LLMFallbackProvider = exports.ValyuProvider = exports.NewsProvider = exports.ExaProvider = exports.HumanitarianProvider = exports.ISWProvider = exports.GovernmentFeedProvider = exports.DirectDataProvider = exports.VALYU_FORBIDDEN_ARTIFACTS = exports.VALYU_ALLOWED_ARTIFACTS = exports.PROVIDER_MAP = void 0;
exports.isValyuEnabled = isValyuEnabled;
exports.logValyuUsage = logValyuUsage;
exports.routeToProvider = routeToProvider;
exports.executeAllTasksWithRouting = executeAllTasksWithRouting;
exports.storeArtifact = storeArtifact;
exports.getCachedArtifact = getCachedArtifact;
const firebase_functions_1 = require("firebase-functions");
const params_1 = require("firebase-functions/params");
const utils_1 = require("../utils");
const rtdb_utils_1 = require("./rtdb-utils");
const artifact_schemas_1 = require("./artifact-schemas");
const information_blueprints_1 = require("./information-blueprints");
const query_templates_1 = require("./query-templates");
// ═══════════════════════════════════════════════════════════════════════════════
// SECRETS
// ═══════════════════════════════════════════════════════════════════════════════
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
const exaApiKey = (0, params_1.defineSecret)('EXA_API_KEY');
const valyuApiKey = (0, params_1.defineSecret)('VALYU_API_KEY');
const newsApiKey = (0, params_1.defineSecret)('NEWS_API_KEY');
// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER ROUTING MAP (AUTHORITATIVE - CORRECTED)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * HARD RULES:
 * 1. No generic web search fallback (NO BING)
 * 2. Valyu only for context artifacts, never quantitative
 * 3. NewsProvider never overrides Tier A sources
 * 4. If all providers fail → UNRETRIEVABLE, surfaced in missingData
 * 5. Tier A success → stop (never try Tier B)
 */
exports.PROVIDER_MAP = {
    // ═══════════════════════════════════════════════════════════════════════════
    // QUANTITATIVE (Tier A, no fallback)
    // ═══════════════════════════════════════════════════════════════════════════
    oil_prices: [{ providerName: 'DirectDataProvider', required: true }],
    gas_prices_europe: [{ providerName: 'DirectDataProvider', required: true }],
    fx_rates: [{ providerName: 'DirectDataProvider', required: true }],
    commodity_prices: [{ providerName: 'DirectDataProvider', required: true }],
    shipping_rates: [{ providerName: 'DirectDataProvider', required: true }],
    // ═══════════════════════════════════════════════════════════════════════════
    // GOVERNMENT / AUTHORITATIVE (Tier A, no fallback)
    // ═══════════════════════════════════════════════════════════════════════════
    sanctions_policy_update: [{ providerName: 'GovernmentFeedProvider', required: true }],
    trade_flow_snapshot: [{ providerName: 'GovernmentFeedProvider', required: true }],
    economic_pressure_indicators: [{ providerName: 'GovernmentFeedProvider', required: true }],
    // ═══════════════════════════════════════════════════════════════════════════
    // BATTLEFIELD (Tier A primary, Tier B fallback only if ISW unavailable)
    // ═══════════════════════════════════════════════════════════════════════════
    battlefield_trend_summary: [
        { providerName: 'ISWProvider', required: false },
        { providerName: 'NewsProvider', required: false }
    ],
    frontline_snapshot: [
        { providerName: 'ISWProvider', required: false },
        { providerName: 'NewsProvider', required: false }
    ],
    force_generation_signals: [
        { providerName: 'ISWProvider', required: false },
        { providerName: 'NewsProvider', required: false }
    ],
    strike_campaign_summary: [
        { providerName: 'ISWProvider', required: false },
        { providerName: 'NewsProvider', required: false }
    ],
    // ═══════════════════════════════════════════════════════════════════════════
    // PRECEDENT & TREATIES (Tier B, Valyu context fallback)
    // NO BING - if Exa and Valyu fail, artifact is UNRETRIEVABLE
    // ═══════════════════════════════════════════════════════════════════════════
    historical_precedent_summary: [{ providerName: 'ExaProvider', required: true }],
    analog_timeline_stats: [{ providerName: 'ExaProvider', required: true }],
    base_rate_data: [{ providerName: 'ExaProvider', required: true }],
    treaty_text_reference: [
        { providerName: 'ExaProvider', required: false },
        { providerName: 'ValyuProvider', required: false }
        // NO Bing fallback
    ],
    // ═══════════════════════════════════════════════════════════════════════════
    // NEWS-BASED (Tier B)
    // ═══════════════════════════════════════════════════════════════════════════
    official_statements: [{ providerName: 'NewsProvider', required: true }],
    mediator_activity: [{ providerName: 'NewsProvider', required: true }],
    // Diplomatic events: NewsProvider first, Valyu context fallback
    diplomatic_events_timeline: [
        { providerName: 'NewsProvider', required: false },
        { providerName: 'ValyuProvider', required: false }
    ],
    // Peace process: NewsProvider first (factual), Valyu only if News yields nothing
    // This is a context-enrichment artifact, not required for narrative
    peace_process_status: [
        { providerName: 'NewsProvider', required: false },
        { providerName: 'ValyuProvider', required: false }
    ],
    domestic_unrest_signals: [{ providerName: 'NewsProvider', required: true }],
    elite_fracture_signals: [{ providerName: 'NewsProvider', required: true }],
    election_calendar: [{ providerName: 'NewsProvider', required: true }],
    legislative_actions: [{ providerName: 'NewsProvider', required: true }],
    weapons_transfer_status: [{ providerName: 'NewsProvider', required: true }],
    global_risk_events_timeline: [{ providerName: 'NewsProvider', required: true }],
    // ═══════════════════════════════════════════════════════════════════════════
    // HUMANITARIAN (Tier A - UN sources are authoritative)
    // ═══════════════════════════════════════════════════════════════════════════
    refugee_flow_snapshot: [{ providerName: 'HumanitarianProvider', required: true }],
    humanitarian_access_status: [{ providerName: 'HumanitarianProvider', required: true }],
    civilian_harm_reports_summary: [{ providerName: 'HumanitarianProvider', required: true }],
    // ═══════════════════════════════════════════════════════════════════════════
    // GENERAL CONTEXT (Tier C → D, never required)
    // ValyuProvider first, LLMFallbackProvider only if Valyu unavailable
    // ═══════════════════════════════════════════════════════════════════════════
    general_context: [
        { providerName: 'ValyuProvider', required: false },
        { providerName: 'LLMFallbackProvider', required: false }
    ]
};
// ═══════════════════════════════════════════════════════════════════════════════
// VALYU SCOPE RESTRICTIONS (HARD RULES)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Valyu may ONLY be used for narrative-supporting context artifacts.
 * It may NEVER be used for quantitative or authoritative facts.
 */
exports.VALYU_ALLOWED_ARTIFACTS = [
    'treaty_text_reference',
    'peace_process_status',
    'diplomatic_events_timeline',
    'general_context'
];
exports.VALYU_FORBIDDEN_ARTIFACTS = [
    'oil_prices', 'gas_prices_europe', 'fx_rates', 'commodity_prices', 'shipping_rates',
    'sanctions_policy_update', 'trade_flow_snapshot', 'economic_pressure_indicators',
    'battlefield_trend_summary', 'frontline_snapshot', 'force_generation_signals', 'strike_campaign_summary',
    'refugee_flow_snapshot', 'humanitarian_access_status', 'civilian_harm_reports_summary'
];
// ═══════════════════════════════════════════════════════════════════════════════
// DIRECT DATA PROVIDER (TIER A)
// ═══════════════════════════════════════════════════════════════════════════════
class DirectDataProvider {
    constructor() {
        this.name = 'DirectDataProvider';
        this.tier = 'A';
        this.supports = [
            'oil_prices', 'gas_prices_europe', 'fx_rates', 'commodity_prices', 'shipping_rates'
        ];
        this.DATA_SOURCES = {
            oil_prices: { name: 'EIA', url: 'https://api.eia.gov/v2/petroleum/pri/spt/data/' },
            gas_prices_europe: { name: 'ICE', url: 'https://www.theice.com/products/27996665/Dutch-TTF-Gas-Futures' },
            fx_rates: { name: 'ECB', url: 'https://api.frankfurter.app/latest' },
            commodity_prices: { name: 'CME', url: 'https://www.cmegroup.com/markets/agriculture.html' },
            shipping_rates: { name: 'Baltic Exchange', url: 'https://www.balticexchange.com/en/data-services.html' }
        };
    }
    isAvailable() { return true; }
    async retrieve(task, context) {
        const startTime = Date.now();
        const artifactType = task.artifactType;
        const source = this.DATA_SOURCES[artifactType];
        if (!source) {
            return { success: false, error: `Unknown artifact type: ${artifactType}`, providerName: this.name, durationMs: Date.now() - startTime };
        }
        try {
            const data = await this.fetchFromSource(artifactType, task, context);
            if (!data) {
                return { success: false, error: `${source.name} API not configured`, providerName: this.name, durationMs: Date.now() - startTime };
            }
            return {
                success: true,
                artifact: {
                    artifactType,
                    scope: 'global',
                    asOf: new Date().toISOString(),
                    retrievedAt: new Date().toISOString(),
                    ttlDays: 1,
                    source: { provider: 'direct_api', tier: 'A', publisher: source.name, url: source.url },
                    extraction: { method: 'structured_parse' },
                    value: data
                },
                providerName: this.name,
                durationMs: Date.now() - startTime
            };
        }
        catch (error) {
            return { success: false, error: error.message, providerName: this.name, durationMs: Date.now() - startTime };
        }
    }
    async fetchFromSource(artifactType, task, context) {
        if (artifactType === 'fx_rates') {
            try {
                const params = task.getParams(context);
                const pair = params.currencyPair || 'EUR/USD';
                const [from, to] = pair.split('/');
                const response = await fetch(`https://api.frankfurter.app/latest?from=${from}&to=${to}`);
                if (!response.ok)
                    return null;
                const data = await response.json();
                return { pairs: [{ pair, rate: data.rates[to], date: data.date }], period: 'Current', source: 'ECB via Frankfurter' };
            }
            catch (_a) {
                return null;
            }
        }
        return null; // Other APIs not yet implemented
    }
}
exports.DirectDataProvider = DirectDataProvider;
// ═══════════════════════════════════════════════════════════════════════════════
// GOVERNMENT FEED PROVIDER (TIER A)
// ═══════════════════════════════════════════════════════════════════════════════
class GovernmentFeedProvider {
    constructor() {
        this.name = 'GovernmentFeedProvider';
        this.tier = 'A';
        this.supports = ['sanctions_policy_update', 'trade_flow_snapshot', 'economic_pressure_indicators'];
    }
    isAvailable() { return true; }
    async retrieve(task, context) {
        const startTime = Date.now();
        return { success: false, error: 'Government feed parsing not yet implemented', providerName: this.name, durationMs: Date.now() - startTime };
    }
}
exports.GovernmentFeedProvider = GovernmentFeedProvider;
// ═══════════════════════════════════════════════════════════════════════════════
// ISW PROVIDER (TIER A - AUTHORITATIVE BATTLEFIELD)
// ═══════════════════════════════════════════════════════════════════════════════
class ISWProvider {
    constructor() {
        this.name = 'ISWProvider';
        this.tier = 'A';
        this.supports = ['battlefield_trend_summary', 'frontline_snapshot', 'force_generation_signals', 'strike_campaign_summary'];
    }
    isAvailable() { return true; }
    async retrieve(task, context) {
        const startTime = Date.now();
        return { success: false, error: 'ISW feed parsing not yet implemented', providerName: this.name, durationMs: Date.now() - startTime };
    }
}
exports.ISWProvider = ISWProvider;
// ═══════════════════════════════════════════════════════════════════════════════
// HUMANITARIAN PROVIDER (TIER A)
// ═══════════════════════════════════════════════════════════════════════════════
class HumanitarianProvider {
    constructor() {
        this.name = 'HumanitarianProvider';
        this.tier = 'A';
        this.supports = ['refugee_flow_snapshot', 'humanitarian_access_status', 'civilian_harm_reports_summary'];
    }
    isAvailable() { return true; }
    async retrieve(task, context) {
        const startTime = Date.now();
        return { success: false, error: 'Humanitarian API not yet implemented', providerName: this.name, durationMs: Date.now() - startTime };
    }
}
exports.HumanitarianProvider = HumanitarianProvider;
// ═══════════════════════════════════════════════════════════════════════════════
// EXA PROVIDER (TIER B - SEMANTIC SEARCH)
// ═══════════════════════════════════════════════════════════════════════════════
class ExaProvider {
    constructor() {
        this.name = 'ExaProvider';
        this.tier = 'B';
        this.supports = ['historical_precedent_summary', 'analog_timeline_stats', 'base_rate_data', 'treaty_text_reference'];
    }
    isAvailable() {
        try {
            return !!exaApiKey.value();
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
                apiKey = exaApiKey.value();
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
            const apiKey = geminiApiKey.value();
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
            // Build artifact without undefined values
            const source = {
                provider: 'exa',
                tier: 'B',
                publisher: 'Multiple sources'
            };
            // Only add url if present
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
            // CRITICAL: Only add region/marketId for non-global scope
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
// ═══════════════════════════════════════════════════════════════════════════════
// NEWS PROVIDER (TIER B - NEVER OVERRIDES TIER A)
// ═══════════════════════════════════════════════════════════════════════════════
class NewsProvider {
    constructor() {
        this.name = 'NewsProvider';
        this.tier = 'B';
        this.supports = [
            'official_statements', 'mediator_activity', 'diplomatic_events_timeline', 'peace_process_status',
            'domestic_unrest_signals', 'elite_fracture_signals', 'election_calendar', 'legislative_actions',
            'weapons_transfer_status', 'global_risk_events_timeline',
            'battlefield_trend_summary', 'frontline_snapshot', 'force_generation_signals', 'strike_campaign_summary' // fallback only
        ];
    }
    isAvailable() {
        try {
            return !!newsApiKey.value();
        }
        catch (_a) {
            return false;
        }
    }
    async retrieve(task, context) {
        const startTime = Date.now();
        try {
            newsApiKey.value();
        }
        catch (_a) {
            return { success: false, error: 'News API key not configured', providerName: this.name, durationMs: Date.now() - startTime };
        }
        return { success: false, error: 'News API not yet implemented', providerName: this.name, durationMs: Date.now() - startTime };
    }
}
exports.NewsProvider = NewsProvider;
// ═══════════════════════════════════════════════════════════════════════════════
// VALYU PROVIDER (TIER C - OPTIONAL, CONTEXT ONLY)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Valyu rate limits - RTDB-backed for stateless function instances
 */
const VALYU_RATE_LIMIT_HOURLY = 100;
const VALYU_RATE_LIMIT_DAILY = 2000;
/**
 * Get current hour key for rate limiting
 */
function getHourlyKey() {
    const now = new Date();
    return now.toISOString().slice(0, 13); // YYYY-MM-DDTHH
}
/**
 * Get current day key for rate limiting
 */
function getDailyKey() {
    const now = new Date();
    return now.toISOString().slice(0, 10); // YYYY-MM-DD
}
/**
 * Check and increment Valyu rate limits (RTDB-backed)
 * Returns true if within limits, false if rate limited
 */
async function checkValyuRateLimit() {
    try {
        const db = (0, utils_1.getDb)();
        const hourlyKey = getHourlyKey();
        const dailyKey = getDailyKey();
        // Check hourly limit
        const hourlyRef = db.ref(`system/rate_limits/valyu/hourly/${hourlyKey}/count`);
        const hourlySnap = await hourlyRef.once('value');
        const hourlyCount = hourlySnap.val() || 0;
        if (hourlyCount >= VALYU_RATE_LIMIT_HOURLY) {
            return { allowed: false, reason: `hourly limit (${VALYU_RATE_LIMIT_HOURLY})` };
        }
        // Check daily limit
        const dailyRef = db.ref(`system/rate_limits/valyu/daily/${dailyKey}/count`);
        const dailySnap = await dailyRef.once('value');
        const dailyCount = dailySnap.val() || 0;
        if (dailyCount >= VALYU_RATE_LIMIT_DAILY) {
            return { allowed: false, reason: `daily limit (${VALYU_RATE_LIMIT_DAILY})` };
        }
        // Increment both counters
        await hourlyRef.transaction((current) => (current || 0) + 1);
        await dailyRef.transaction((current) => (current || 0) + 1);
        return { allowed: true };
    }
    catch (error) {
        firebase_functions_1.logger.warn('[ValyuProvider] Rate limit check failed, allowing request:', error);
        return { allowed: true }; // Fail open to avoid blocking on RTDB issues
    }
}
/**
 * Check if Valyu is enabled - single resolver function
 * Checks in order:
 * 1. Firebase config flag (if set)
 * 2. Environment variable
 * 3. API key presence
 * Defaults to false if ambiguous
 */
function isValyuEnabled() {
    var _a, _b;
    // 1. Check Firebase config (functions.config().valyu.enabled)
    try {
        const config = process.env.FIREBASE_CONFIG ? JSON.parse(process.env.FIREBASE_CONFIG) : {};
        if (((_a = config.valyu) === null || _a === void 0 ? void 0 : _a.enabled) === false || ((_b = config.valyu) === null || _b === void 0 ? void 0 : _b.enabled) === 'false') {
            return false;
        }
    }
    catch ( /* ignore */_c) { /* ignore */ }
    // 2. Check environment variable
    const envEnabled = process.env.VALYU_ENABLED;
    if (envEnabled === 'false' || envEnabled === '0') {
        return false;
    }
    // 3. Check API key presence
    try {
        const key = valyuApiKey.value();
        if (!key || key.trim() === '') {
            return false;
        }
        return true;
    }
    catch (_d) {
        return false; // Default to false if ambiguous
    }
}
/**
 * Log Valyu usage separately for cost tracking
 */
async function logValyuUsage(context, artifactType, success, durationMs) {
    try {
        const db = (0, utils_1.getDb)();
        const logId = `valyu_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        await db.ref(`narratives/valyu_usage/${logId}`).set((0, rtdb_utils_1.stripUndefinedDeep)({
            timestamp: new Date().toISOString(),
            marketId: context.marketId,
            region: context.region,
            artifactType,
            success,
            durationMs,
            hourlyKey: getHourlyKey(),
            dailyKey: getDailyKey()
        }));
    }
    catch (error) {
        firebase_functions_1.logger.warn('[ValyuProvider] Failed to log usage:', error);
    }
}
class ValyuProvider {
    constructor() {
        this.name = 'ValyuProvider';
        this.tier = 'C';
        this.supports = exports.VALYU_ALLOWED_ARTIFACTS;
    }
    isAvailable() {
        return isValyuEnabled();
    }
    async retrieve(task, context) {
        const startTime = Date.now();
        const artifactType = task.artifactType;
        if (exports.VALYU_FORBIDDEN_ARTIFACTS.includes(artifactType)) {
            return { success: false, error: `Valyu forbidden for ${artifactType}`, providerName: this.name, durationMs: Date.now() - startTime };
        }
        if (!this.isAvailable()) {
            return { success: false, error: 'Valyu disabled or not configured', providerName: this.name, durationMs: Date.now() - startTime };
        }
        // Check rate limits (RTDB-backed)
        const rateCheck = await checkValyuRateLimit();
        if (!rateCheck.allowed) {
            return { success: false, error: `Valyu rate limited: ${rateCheck.reason}`, providerName: this.name, durationMs: Date.now() - startTime };
        }
        // TODO: Implement actual Valyu API call
        const result = {
            success: false,
            error: 'Valyu API not yet implemented',
            providerName: this.name,
            durationMs: Date.now() - startTime
        };
        // Log Valyu usage separately for cost tracking
        await logValyuUsage(context, artifactType, result.success, result.durationMs);
        return result;
    }
}
exports.ValyuProvider = ValyuProvider;
// ═══════════════════════════════════════════════════════════════════════════════
// LLM FALLBACK PROVIDER (TIER D - LAST RESORT, GUARDED)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * LLMFallbackProvider - Only used if ALL other providers fail
 *
 * HARD RULES:
 * 1. Never for quantitative data (prices, FX, etc.)
 * 2. Never for authoritative data (sanctions, battlefield)
 * 3. Only for general_context as absolute last resort
 * 4. Must be clearly marked as LLM-sourced
 * 5. Output must be labeled "contextual background"
 * 6. Cannot contain event-specific factual claims unless sourced by URL
 */
class LLMFallbackProvider {
    constructor() {
        this.name = 'LLMFallbackProvider';
        this.tier = 'D';
        // ONLY general_context - nothing else
        this.supports = ['general_context'];
    }
    isAvailable() {
        try {
            return !!geminiApiKey.value();
        }
        catch (_a) {
            return false;
        }
    }
    async retrieve(task, context) {
        var _a, _b, _c, _d, _e;
        const startTime = Date.now();
        // GUARD: Only allow for non-critical context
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
        // LLM-based context retrieval (last resort)
        // This is guarded and clearly marked as LLM-sourced
        try {
            const apiKey = geminiApiKey.value();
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
            // Enforce contentType label
            extracted.contentType = 'contextual_background';
            extracted.disclaimer = extracted.disclaimer || 'This is general background, not verified factual reporting';
            // Build artifact without undefined values
            // CRITICAL: Global artifacts must NOT have region or marketId
            const artifact = {
                artifactType: 'general_context',
                scope: task.scope,
                asOf: new Date().toISOString(),
                retrievedAt: new Date().toISOString(),
                ttlDays: 1, // Short TTL for LLM content
                source: {
                    provider: 'llm_fallback',
                    tier: 'D',
                    publisher: 'Gemini (fallback)'
                    // NO url field - don't set to undefined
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
                // UI Badge for transparency - display in client interface
                uiBadge: {
                    show: true,
                    type: 'warning',
                    icon: '⚠️',
                    text: 'Context only (no authoritative sources available)',
                    tooltip: 'This information was generated by an AI model because no authoritative sources were available. Treat as general background only.'
                },
                value: extracted
            };
            // CRITICAL: Only add region/marketId for non-global scope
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
// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER REGISTRY (8 CLASSES - NO BING)
// ═══════════════════════════════════════════════════════════════════════════════
exports.PROVIDERS = {
    DirectDataProvider: new DirectDataProvider(),
    GovernmentFeedProvider: new GovernmentFeedProvider(),
    ISWProvider: new ISWProvider(),
    HumanitarianProvider: new HumanitarianProvider(),
    ExaProvider: new ExaProvider(),
    NewsProvider: new NewsProvider(),
    ValyuProvider: new ValyuProvider(),
    LLMFallbackProvider: new LLMFallbackProvider()
};
async function routeToProvider(task, context) {
    const startTime = Date.now();
    const artifactType = task.artifactType;
    const providerChain = exports.PROVIDER_MAP[artifactType];
    if (!(providerChain === null || providerChain === void 0 ? void 0 : providerChain.length)) {
        return {
            success: false,
            missing: createMissingArtifact(task, context, 'No providers configured'),
            providersAttempted: [],
            errors: [`No providers for ${artifactType}`],
            durationMs: Date.now() - startTime
        };
    }
    const providersAttempted = [];
    const errors = [];
    let tierASucceeded = false;
    for (const { providerName, required } of providerChain) {
        const provider = exports.PROVIDERS[providerName];
        if (!provider) {
            errors.push(`${providerName} not found`);
            continue;
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // HARD ASSERTION: Valyu forbidden list (prevents future regressions)
        // ═══════════════════════════════════════════════════════════════════════════
        if (providerName === 'ValyuProvider' && exports.VALYU_FORBIDDEN_ARTIFACTS.includes(artifactType)) {
            const errorMsg = `CRITICAL: Valyu forbidden for artifact ${artifactType}. This is a configuration error.`;
            firebase_functions_1.logger.error('[Router]', errorMsg);
            throw new Error(errorMsg);
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // HARD ASSERTION: LLM fallback only for general_context
        // ═══════════════════════════════════════════════════════════════════════════
        if (providerName === 'LLMFallbackProvider' && artifactType !== 'general_context') {
            const errorMsg = `CRITICAL: LLM fallback only permitted for general_context, not ${artifactType}. This is a configuration error.`;
            firebase_functions_1.logger.error('[Router]', errorMsg);
            throw new Error(errorMsg);
        }
        // RULE: If Tier A succeeded, skip Tier B/C
        if (tierASucceeded && provider.tier !== 'A')
            continue;
        if (!provider.isAvailable()) {
            errors.push(`${providerName}: unavailable`);
            continue;
        }
        providersAttempted.push(providerName);
        const result = await provider.retrieve(task, context);
        await logProviderAttempt(context, task, providerName, result);
        if (result.success && result.artifact) {
            const validation = (0, artifact_schemas_1.validateArtifactV2)(artifactType, result.artifact);
            if (!validation.valid) {
                errors.push(`${providerName}: validation failed`);
                continue;
            }
            if (provider.tier === 'A')
                tierASucceeded = true;
            return { success: true, artifact: result.artifact, providersAttempted, providerUsed: providerName, errors, durationMs: Date.now() - startTime };
        }
        errors.push(`${providerName}: ${result.error}`);
        if (required)
            break;
    }
    return {
        success: false,
        missing: createMissingArtifact(task, context, errors.join('; ')),
        providersAttempted,
        errors,
        durationMs: Date.now() - startTime
    };
}
function createMissingArtifact(task, context, reason) {
    // Build without undefined values
    const missing = {
        artifactType: task.artifactType,
        scope: task.scope,
        status: 'UNRETRIEVABLE',
        required: task.required,
        reason,
        whyItMatters: task.whyItMatters,
        lastAttemptedAt: new Date().toISOString()
    };
    // CRITICAL: Only add region/marketId for non-global scope
    if (task.scope !== 'global') {
        missing.region = context.region;
        if (task.scope === 'market')
            missing.marketId = context.marketId;
    }
    return missing;
}
async function executeAllTasksWithRouting(context, options = {}) {
    const { skipCached = true, requiredOnly = false } = options;
    const startTime = Date.now();
    const blueprint = (0, information_blueprints_1.getBlueprintV2)(context.eventClass);
    let tasks = blueprint.retrievalTasks;
    if (requiredOnly)
        tasks = tasks.filter(t => t.required);
    const results = [];
    const artifacts = {};
    const missingArtifacts = [];
    const providersUsed = new Set();
    const providerCounts = {}; // Telemetry
    for (const task of tasks) {
        if (skipCached) {
            const cached = await getCachedArtifact(task, context);
            if (cached) {
                artifacts[task.artifactType] = cached;
                results.push({ success: true, artifact: cached, providersAttempted: [], providerUsed: 'cache', errors: [], durationMs: 0 });
                providerCounts['cache'] = (providerCounts['cache'] || 0) + 1;
                continue;
            }
        }
        const result = await routeToProvider(task, context);
        results.push(result);
        if (result.success && result.artifact) {
            artifacts[task.artifactType] = result.artifact;
            if (result.providerUsed) {
                providersUsed.add(result.providerUsed);
                providerCounts[result.providerUsed] = (providerCounts[result.providerUsed] || 0) + 1;
            }
            await storeArtifact(result.artifact, context);
        }
        else if (result.missing) {
            missingArtifacts.push(result.missing);
        }
        await new Promise(r => setTimeout(r, 300));
    }
    return {
        marketContext: context,
        results,
        artifacts,
        missingArtifacts,
        summary: {
            total: tasks.length,
            successful: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length,
            providersUsed: Array.from(providersUsed),
            providerCounts
        },
        durationMs: Date.now() - startTime
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE & LOGGING
// ═══════════════════════════════════════════════════════════════════════════════
async function storeArtifact(artifact, context) {
    const db = (0, utils_1.getDb)();
    const date = new Date().toISOString().split('T')[0];
    const path = artifact.scope === 'global'
        ? (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'global', undefined, undefined, 'daily', date)
        : artifact.scope === 'region'
            ? (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'region', context.region)
            : (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'market', context.region, context.marketId);
    // CRITICAL: Strip undefined values before RTDB write
    await db.ref(path).set((0, rtdb_utils_1.stripUndefinedDeep)(artifact));
}
async function getCachedArtifact(task, context) {
    const db = (0, utils_1.getDb)();
    const date = new Date().toISOString().split('T')[0];
    const path = task.scope === 'global'
        ? (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'global', undefined, undefined, 'daily', date)
        : task.scope === 'region'
            ? (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'region', context.region)
            : (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'market', context.region, context.marketId);
    const snapshot = await db.ref(path).once('value');
    if (!snapshot.exists())
        return null;
    const artifact = snapshot.val();
    if (task.ttlDays !== null) {
        const daysDiff = (Date.now() - new Date(artifact.asOf).getTime()) / (1000 * 60 * 60 * 24);
        if (daysDiff > task.ttlDays)
            return null;
    }
    return artifact;
}
async function logProviderAttempt(context, task, providerName, result) {
    const db = (0, utils_1.getDb)();
    const runId = `attempt_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    // Build log entry without undefined values
    const logEntry = {
        runId,
        timestamp: new Date().toISOString(),
        marketId: context.marketId,
        region: context.region,
        artifactType: task.artifactType,
        provider: providerName,
        success: result.success,
        durationMs: result.durationMs
    };
    // Only add error if present
    if (result.error)
        logEntry.error = result.error;
    await db.ref(`narratives/retrieval_logs/${context.region}/${context.marketId}/${runId}`).set((0, rtdb_utils_1.stripUndefinedDeep)(logEntry));
}
// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (all items are exported inline with 'export' keyword above)
// ═══════════════════════════════════════════════════════════════════════════════
// Classes exported: DirectDataProvider, GovernmentFeedProvider, ISWProvider, 
// HumanitarianProvider, ExaProvider, NewsProvider, ValyuProvider, LLMFallbackProvider
// Constants exported: PROVIDERS, PROVIDER_MAP, VALYU_ALLOWED_ARTIFACTS, VALYU_FORBIDDEN_ARTIFACTS
// Functions exported: routeToProvider, executeAllTasksWithRouting, storeArtifact, 
// getCachedArtifact, isValyuEnabled, logValyuUsage
//# sourceMappingURL=multi-provider-retrieval.js.map