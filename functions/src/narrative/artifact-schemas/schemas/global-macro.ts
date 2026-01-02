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

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// OIL PRICES
// ═══════════════════════════════════════════════════════════════════════════════

export const OilPricesValue = z.object({
  benchmarks: z.array(z.object({
    name: z.enum(['Brent', 'WTI']),
    avgPrice: z.number(),
    lastPrice: z.number(),
    range: z.tuple([z.number(), z.number()]),
    currency: z.literal('USD'),
    unit: z.literal('barrel')
  })),
  period: z.string(),
  notableEvents: z.array(z.string()).optional()
});

export const OilPricesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('oil_prices'),
  scope: z.literal('global'),
  value: OilPricesValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// GAS PRICES (EUROPE)
// ═══════════════════════════════════════════════════════════════════════════════

export const GasPricesEuropeValue = z.object({
  benchmark: z.string(),  // e.g., "TTF"
  avgPrice: z.number(),
  lastPrice: z.number(),
  range: z.tuple([z.number(), z.number()]),
  unit: z.string(),       // e.g., "EUR/MWh"
  period: z.string(),
  notableEvents: z.array(z.string()).optional()
});

export const GasPricesEuropeArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('gas_prices_europe'),
  scope: z.literal('global'),
  value: GasPricesEuropeValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// COMMODITY PRICES
// ═══════════════════════════════════════════════════════════════════════════════

export const CommodityPricesValue = z.object({
  commodities: z.array(z.object({
    name: z.string(),       // e.g., "wheat", "corn", "fertilizer"
    avgPrice: z.number(),
    lastPrice: z.number(),
    range: z.tuple([z.number(), z.number()]),
    unit: z.string(),
    currency: z.string()
  })),
  period: z.string()
});

export const CommodityPricesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('commodity_prices'),
  scope: z.literal('global'),
  value: CommodityPricesValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// FX RATES
// ═══════════════════════════════════════════════════════════════════════════════

export const FxRatesValue = z.object({
  pair: z.string(),         // e.g., "USD/RUB"
  baseCurrency: z.string(),
  quoteCurrency: z.string(),
  avgRate: z.number(),
  lastRate: z.number(),
  range: z.tuple([z.number(), z.number()]),
  period: z.string()
});

export const FxRatesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('fx_rates'),
  scope: z.literal('global'),
  value: FxRatesValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// SHIPPING RATES
// ═══════════════════════════════════════════════════════════════════════════════

export const ShippingRatesValue = z.object({
  routes: z.array(z.object({
    route: z.string(),      // e.g., "Baltic Dry Index", "Shanghai-Rotterdam"
    avgRate: z.number(),
    range: z.tuple([z.number(), z.number()]),
    unit: z.string()
  })),
  period: z.string()
});

export const ShippingRatesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('shipping_rates'),
  scope: z.literal('global'),
  value: ShippingRatesValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// GLOBAL RISK EVENTS TIMELINE
// ═══════════════════════════════════════════════════════════════════════════════

export const GlobalRiskEventsTimelineValue = z.object({
  events: z.array(z.object({
    date: z.string(),
    event: z.string(),
    category: z.string(),    // e.g., "conflict", "economic", "political"
    region: z.string(),
    source: z.string()
  })),
  period: z.string()
});

export const GlobalRiskEventsTimelineArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('global_risk_events_timeline'),
  scope: z.literal('global'),
  value: GlobalRiskEventsTimelineValue
});
