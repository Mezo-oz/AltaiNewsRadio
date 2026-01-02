"use strict";
/**
 * ISWProvider - Tier A provider for authoritative battlefield analysis
 * @module narrative/multi-provider-retrieval/providers/isw
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ISWProvider = void 0;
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
//# sourceMappingURL=isw.js.map