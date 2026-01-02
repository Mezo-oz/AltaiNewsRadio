"use strict";
/**
 * DirectDataProvider - Tier A provider for quantitative data
 * Sources: EIA (oil), ICE (gas), ECB (FX), CME (commodities), Baltic Exchange (shipping)
 * @module narrative/multi-provider-retrieval/providers/direct-data
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DirectDataProvider = void 0;
const DATA_SOURCES = {
    oil_prices: { name: 'EIA', url: 'https://api.eia.gov/v2/petroleum/pri/spt/data/' },
    gas_prices_europe: { name: 'ICE', url: 'https://www.theice.com/products/27996665/Dutch-TTF-Gas-Futures' },
    fx_rates: { name: 'ECB', url: 'https://api.frankfurter.app/latest' },
    commodity_prices: { name: 'CME', url: 'https://www.cmegroup.com/markets/agriculture.html' },
    shipping_rates: { name: 'Baltic Exchange', url: 'https://www.balticexchange.com/en/data-services.html' }
};
class DirectDataProvider {
    constructor() {
        this.name = 'DirectDataProvider';
        this.tier = 'A';
        this.supports = [
            'oil_prices', 'gas_prices_europe', 'fx_rates', 'commodity_prices', 'shipping_rates'
        ];
    }
    isAvailable() { return true; }
    async retrieve(task, context) {
        const startTime = Date.now();
        const artifactType = task.artifactType;
        const source = DATA_SOURCES[artifactType];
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
//# sourceMappingURL=direct-data.js.map