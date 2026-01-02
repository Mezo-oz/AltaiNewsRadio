/**
 * ARTIFACT SCHEMAS - COMPARATIVE / PRECEDENT
 * 
 * Schemas for comparative and precedent artifacts:
 * - Historical precedent summary
 * - Analog timeline stats
 * - Base rate data
 */

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// HISTORICAL PRECEDENT SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════

export const HistoricalPrecedentSummaryValue = z.object({
  eventType: z.string(),
  precedents: z.array(z.object({
    event: z.string(),
    year: z.string(),
    context: z.string(),
    outcome: z.string(),
    duration: z.string().optional(),
    citation: z.string()
  })),
  synthesis: z.string()
});

export const HistoricalPrecedentSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('historical_precedent_summary'),
  value: HistoricalPrecedentSummaryValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// ANALOG TIMELINE STATS
// ═══════════════════════════════════════════════════════════════════════════════

export const AnalogTimelineStatsValue = z.object({
  eventType: z.string(),
  analogs: z.array(z.object({
    event: z.string(),
    startDate: z.string(),
    endDate: z.string().optional(),
    durationDays: z.number().optional(),
    outcome: z.string()
  })),
  stats: z.object({
    count: z.number(),
    avgDurationDays: z.number().optional(),
    medianDurationDays: z.number().optional(),
    outcomeDistribution: z.record(z.string(), z.number()).optional()
  }).optional()
});

export const AnalogTimelineStatsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('analog_timeline_stats'),
  value: AnalogTimelineStatsValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// BASE RATE DATA
// ═══════════════════════════════════════════════════════════════════════════════

export const BaseRateDataValue = z.object({
  eventType: z.string(),
  observationPeriod: z.string(),
  populationDescription: z.string(),
  totalCases: z.number(),
  outcomeCount: z.number(),
  baseRate: z.string(),
  source: z.string(),
  caveat: z.string()
});

export const BaseRateDataArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('base_rate_data'),
  value: BaseRateDataValue
});
