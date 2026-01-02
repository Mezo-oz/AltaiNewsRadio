/**
 * ARTIFACT SCHEMAS - CONFLICT / MILITARY
 * 
 * Schemas for conflict and military artifacts:
 * - Battlefield trend summary
 * - Frontline snapshot
 * - Force generation signals
 * - Weapons transfer status
 * - Strike campaign summary
 */

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// BATTLEFIELD TREND SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════

export const BattlefieldTrendSummaryValue = z.object({
  conflict: z.string(),
  period: z.string(),
  window: z.string(),  // e.g., "30 days", "90 days"
  overallTrend: z.string(),
  axes: z.array(z.object({
    axis: z.string(),
    trend: z.string(),
    keyDevelopments: z.array(z.string())
  })).optional(),
  territorialChanges: z.string(),
  attritionAssessment: z.string(),
  source: z.string()
});

export const BattlefieldTrendSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('battlefield_trend_summary'),
  value: BattlefieldTrendSummaryValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// FRONTLINE SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════

export const FrontlineSnapshotValue = z.object({
  conflict: z.string(),
  asOfDate: z.string(),
  axes: z.array(z.object({
    name: z.string(),
    status: z.string(),
    recentChanges: z.array(z.string())
  })),
  overallAssessment: z.string(),
  source: z.string()
});

export const FrontlineSnapshotArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('frontline_snapshot'),
  value: FrontlineSnapshotValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// FORCE GENERATION SIGNALS
// ═══════════════════════════════════════════════════════════════════════════════

export const ForceGenerationSignalsValue = z.object({
  country: z.string(),
  signals: z.array(z.object({
    date: z.string(),
    type: z.enum(['mobilization', 'recruitment', 'rotation', 'deployment', 'training']),
    description: z.string(),
    source: z.string()
  })),
  period: z.string(),
  overallAssessment: z.string()
});

export const ForceGenerationSignalsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('force_generation_signals'),
  value: ForceGenerationSignalsValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// WEAPONS TRANSFER STATUS
// ═══════════════════════════════════════════════════════════════════════════════

export const WeaponsTransferStatusValue = z.object({
  recipient: z.string(),
  transfers: z.array(z.object({
    system: z.string(),
    provider: z.string(),
    status: z.enum(['announced', 'in_transit', 'delivered', 'training', 'operational']),
    date: z.string(),
    quantity: z.string().optional(),
    source: z.string()
  })),
  period: z.string()
});

export const WeaponsTransferStatusArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('weapons_transfer_status'),
  value: WeaponsTransferStatusValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// STRIKE CAMPAIGN SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════

export const StrikeCampaignSummaryValue = z.object({
  conflict: z.string(),
  period: z.string(),
  targetCategories: z.array(z.object({
    category: z.string(),
    frequency: z.string(),
    examples: z.array(z.string())
  })),
  overallIntensity: z.enum(['high', 'moderate', 'low', 'sporadic']),
  source: z.string()
});

export const StrikeCampaignSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('strike_campaign_summary'),
  value: StrikeCampaignSummaryValue
});
