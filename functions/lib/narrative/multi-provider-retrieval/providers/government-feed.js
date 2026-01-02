"use strict";
/**
 * GovernmentFeedProvider - Tier A provider for government/authoritative data
 * @module narrative/multi-provider-retrieval/providers/government-feed
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GovernmentFeedProvider = void 0;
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
//# sourceMappingURL=government-feed.js.map