"use strict";
/**
 * HumanitarianProvider - Tier A provider for UN humanitarian data
 * Sources: UNHCR, IOM, OCHA
 * @module narrative/multi-provider-retrieval/providers/humanitarian
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.HumanitarianProvider = void 0;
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
//# sourceMappingURL=humanitarian.js.map