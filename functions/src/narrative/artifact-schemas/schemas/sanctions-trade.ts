/**
 * ARTIFACT SCHEMAS - SANCTIONS / TRADE
 * 
 * Schemas for sanctions and trade-related artifacts:
 * - Sanctions policy updates
 * - Trade flow snapshots
 * - Economic pressure indicators
 */

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// SANCTIONS POLICY UPDATE
// ═══════════════════════════════════════════════════════════════════════════════

export const SanctionsPolicyUpdateValue = z.object({
  entries: z.array(z.object({
    date: z.string(),
    issuer: z.string(),       // e.g., "US", "EU", "UN"
    target: z.string(),       // e.g., "Russia", "Iran"
    action: z.enum(['imposed', 'expanded', 'lifted', 'modified']),
    summary: z.string(),
    sectors: z.array(z.string()).optional()
  })),
  period: z.string()
});

export const SanctionsPolicyUpdateArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('sanctions_policy_update'),
  value: SanctionsPolicyUpdateValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// TRADE FLOW SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════

export const TradeFlowSnapshotValue = z.object({
  country: z.string(),
  period: z.string(),
  exports: z.object({
    total: z.number(),
    currency: z.string(),
    topPartners: z.array(z.object({
      partner: z.string(),
      value: z.number()
    })),
    topProducts: z.array(z.string()).optional()
  }),
  imports: z.object({
    total: z.number(),
    currency: z.string(),
    topPartners: z.array(z.object({
      partner: z.string(),
      value: z.number()
    })),
    topProducts: z.array(z.string()).optional()
  }),
  tradeBalance: z.number()
});

export const TradeFlowSnapshotArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('trade_flow_snapshot'),
  value: TradeFlowSnapshotValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// ECONOMIC PRESSURE INDICATORS
// ═══════════════════════════════════════════════════════════════════════════════

export const EconomicPressureIndicatorsValue = z.object({
  country: z.string(),
  asOfDate: z.string(),
  indicators: z.array(z.object({
    name: z.string(),           // e.g., "inflation", "budget_deficit", "forex_reserves"
    value: z.string(),          // Allow string for descriptive values
    trend: z.enum(['rising', 'falling', 'stable', 'unknown']).optional(),
    source: z.string()
  })),
  overallPressure: z.enum(['severe', 'high', 'moderate', 'low', 'unknown'])
});

export const EconomicPressureIndicatorsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('economic_pressure_indicators'),
  value: EconomicPressureIndicatorsValue
});
