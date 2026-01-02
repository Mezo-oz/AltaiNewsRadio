"use strict";
/**
 * NewsProvider - Tier B provider for news-based artifacts
 * Sources: Reuters, AP, FT
 * NEVER overrides Tier A sources
 * @module narrative/multi-provider-retrieval/providers/news
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.NewsProvider = void 0;
const config_1 = require("../config");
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
            return !!config_1.newsApiKey.value();
        }
        catch (_a) {
            return false;
        }
    }
    async retrieve(task, context) {
        const startTime = Date.now();
        try {
            config_1.newsApiKey.value();
        }
        catch (_a) {
            return { success: false, error: 'News API key not configured', providerName: this.name, durationMs: Date.now() - startTime };
        }
        return { success: false, error: 'News API not yet implemented', providerName: this.name, durationMs: Date.now() - startTime };
    }
}
exports.NewsProvider = NewsProvider;
//# sourceMappingURL=news.js.map