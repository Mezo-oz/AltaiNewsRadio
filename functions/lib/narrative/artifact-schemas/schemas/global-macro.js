"use strict";
/**
 * ARTIFACT SCHEMAS - GLOBAL MACRO / MARKETS
 *
 * Schemas for global economic and market artifacts:
 * - Oil prices
 * - Gas prices (Europe)
 * - Commodity prices
 * - FX rates
 * - Shipping rates
 * - Global risk events timeline
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalRiskEventsTimelineArtifact = exports.GlobalRiskEventsTimelineValue = exports.ShippingRatesArtifact = exports.ShippingRatesValue = exports.FxRatesArtifact = exports.FxRatesValue = exports.CommodityPricesArtifact = exports.CommodityPricesValue = exports.GasPricesEuropeArtifact = exports.GasPricesEuropeValue = exports.OilPricesArtifact = exports.OilPricesValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// OIL PRICES
// ═══════════════════════════════════════════════════════════════════════════════
exports.OilPricesValue = zod_1.z.object({
    benchmarks: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.enum(['Brent', 'WTI']),
        avgPrice: zod_1.z.number(),
        lastPrice: zod_1.z.number(),
        range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
        currency: zod_1.z.literal('USD'),
        unit: zod_1.z.literal('barrel')
    })),
    period: zod_1.z.string(),
    notableEvents: zod_1.z.array(zod_1.z.string()).optional()
});
exports.OilPricesArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('oil_prices'),
    scope: zod_1.z.literal('global'),
    value: exports.OilPricesValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// GAS PRICES (EUROPE)
// ═══════════════════════════════════════════════════════════════════════════════
exports.GasPricesEuropeValue = zod_1.z.object({
    benchmark: zod_1.z.string(), // e.g., "TTF"
    avgPrice: zod_1.z.number(),
    lastPrice: zod_1.z.number(),
    range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
    unit: zod_1.z.string(), // e.g., "EUR/MWh"
    period: zod_1.z.string(),
    notableEvents: zod_1.z.array(zod_1.z.string()).optional()
});
exports.GasPricesEuropeArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('gas_prices_europe'),
    scope: zod_1.z.literal('global'),
    value: exports.GasPricesEuropeValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// COMMODITY PRICES
// ═══════════════════════════════════════════════════════════════════════════════
exports.CommodityPricesValue = zod_1.z.object({
    commodities: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(), // e.g., "wheat", "corn", "fertilizer"
        avgPrice: zod_1.z.number(),
        lastPrice: zod_1.z.number(),
        range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
        unit: zod_1.z.string(),
        currency: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.CommodityPricesArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('commodity_prices'),
    scope: zod_1.z.literal('global'),
    value: exports.CommodityPricesValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// FX RATES
// ═══════════════════════════════════════════════════════════════════════════════
exports.FxRatesValue = zod_1.z.object({
    pair: zod_1.z.string(), // e.g., "USD/RUB"
    baseCurrency: zod_1.z.string(),
    quoteCurrency: zod_1.z.string(),
    avgRate: zod_1.z.number(),
    lastRate: zod_1.z.number(),
    range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
    period: zod_1.z.string()
});
exports.FxRatesArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('fx_rates'),
    scope: zod_1.z.literal('global'),
    value: exports.FxRatesValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// SHIPPING RATES
// ═══════════════════════════════════════════════════════════════════════════════
exports.ShippingRatesValue = zod_1.z.object({
    routes: zod_1.z.array(zod_1.z.object({
        route: zod_1.z.string(), // e.g., "Baltic Dry Index", "Shanghai-Rotterdam"
        avgRate: zod_1.z.number(),
        range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
        unit: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.ShippingRatesArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('shipping_rates'),
    scope: zod_1.z.literal('global'),
    value: exports.ShippingRatesValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// GLOBAL RISK EVENTS TIMELINE
// ═══════════════════════════════════════════════════════════════════════════════
exports.GlobalRiskEventsTimelineValue = zod_1.z.object({
    events: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        event: zod_1.z.string(),
        category: zod_1.z.string(), // e.g., "conflict", "economic", "political"
        region: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.GlobalRiskEventsTimelineArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('global_risk_events_timeline'),
    scope: zod_1.z.literal('global'),
    value: exports.GlobalRiskEventsTimelineValue
});
//# sourceMappingURL=global-macro.js.map