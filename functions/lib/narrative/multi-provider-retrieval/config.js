"use strict";
/**
 * Provider routing configuration and restrictions
 * @module narrative/multi-provider-retrieval/config
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALYU_RATE_LIMIT_DAILY = exports.VALYU_RATE_LIMIT_HOURLY = exports.VALYU_FORBIDDEN_ARTIFACTS = exports.VALYU_ALLOWED_ARTIFACTS = exports.PROVIDER_MAP = exports.newsApiKey = exports.valyuApiKey = exports.exaApiKey = exports.geminiApiKey = void 0;
const params_1 = require("firebase-functions/params");
// ═══════════════════════════════════════════════════════════════════════════════
// SECRETS
// ═══════════════════════════════════════════════════════════════════════════════
exports.geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
exports.exaApiKey = (0, params_1.defineSecret)('EXA_API_KEY');
exports.valyuApiKey = (0, params_1.defineSecret)('VALYU_API_KEY');
exports.newsApiKey = (0, params_1.defineSecret)('NEWS_API_KEY');
// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER ROUTING MAP (AUTHORITATIVE)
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
    // QUANTITATIVE (Tier A, no fallback)
    oil_prices: [{ providerName: 'DirectDataProvider', required: true }],
    gas_prices_europe: [{ providerName: 'DirectDataProvider', required: true }],
    fx_rates: [{ providerName: 'DirectDataProvider', required: true }],
    commodity_prices: [{ providerName: 'DirectDataProvider', required: true }],
    shipping_rates: [{ providerName: 'DirectDataProvider', required: true }],
    // GOVERNMENT / AUTHORITATIVE (Tier A, no fallback)
    sanctions_policy_update: [{ providerName: 'GovernmentFeedProvider', required: true }],
    trade_flow_snapshot: [{ providerName: 'GovernmentFeedProvider', required: true }],
    economic_pressure_indicators: [{ providerName: 'GovernmentFeedProvider', required: true }],
    // BATTLEFIELD (Tier A primary, Tier B fallback only if ISW unavailable)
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
    // PRECEDENT & TREATIES (Tier B, Valyu context fallback)
    historical_precedent_summary: [{ providerName: 'ExaProvider', required: true }],
    analog_timeline_stats: [{ providerName: 'ExaProvider', required: true }],
    base_rate_data: [{ providerName: 'ExaProvider', required: true }],
    treaty_text_reference: [
        { providerName: 'ExaProvider', required: false },
        { providerName: 'ValyuProvider', required: false }
    ],
    // NEWS-BASED (Tier B)
    official_statements: [{ providerName: 'NewsProvider', required: true }],
    mediator_activity: [{ providerName: 'NewsProvider', required: true }],
    diplomatic_events_timeline: [
        { providerName: 'NewsProvider', required: false },
        { providerName: 'ValyuProvider', required: false }
    ],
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
    // HUMANITARIAN (Tier A)
    refugee_flow_snapshot: [{ providerName: 'HumanitarianProvider', required: true }],
    humanitarian_access_status: [{ providerName: 'HumanitarianProvider', required: true }],
    civilian_harm_reports_summary: [{ providerName: 'HumanitarianProvider', required: true }],
    // GENERAL CONTEXT (Tier C → D, never required)
    general_context: [
        { providerName: 'ValyuProvider', required: false },
        { providerName: 'LLMFallbackProvider', required: false }
    ]
};
// ═══════════════════════════════════════════════════════════════════════════════
// VALYU SCOPE RESTRICTIONS (HARD RULES)
// ═══════════════════════════════════════════════════════════════════════════════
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
// RATE LIMITS
// ═══════════════════════════════════════════════════════════════════════════════
exports.VALYU_RATE_LIMIT_HOURLY = 100;
exports.VALYU_RATE_LIMIT_DAILY = 2000;
//# sourceMappingURL=config.js.map