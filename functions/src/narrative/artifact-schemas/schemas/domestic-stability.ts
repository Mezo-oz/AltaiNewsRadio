/**
 * ARTIFACT SCHEMAS - DOMESTIC STABILITY
 * 
 * Schemas for domestic stability artifacts:
 * - Domestic unrest signals
 * - Elite fracture signals
 * - Election calendar
 * - Legislative actions
 */

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// DOMESTIC UNREST SIGNALS
// ═══════════════════════════════════════════════════════════════════════════════

export const DomesticUnrestSignalsValue = z.object({
  country: z.string(),
  events: z.array(z.object({
    date: z.string(),
    type: z.enum(['protest', 'strike', 'riot', 'demonstration', 'other']),
    location: z.string(),
    description: z.string(),
    scale: z.enum(['small', 'medium', 'large', 'unknown']).optional(),
    source: z.string()
  })),
  period: z.string()
});

export const DomesticUnrestSignalsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('domestic_unrest_signals'),
  value: DomesticUnrestSignalsValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// ELITE FRACTURE SIGNALS
// ═══════════════════════════════════════════════════════════════════════════════

export const EliteFractureSignalsValue = z.object({
  country: z.string(),
  signals: z.array(z.object({
    date: z.string(),
    type: z.string(),       // e.g., "resignation", "public disagreement", "arrest"
    actors: z.array(z.string()),
    description: z.string(),
    significance: z.enum(['high', 'medium', 'low']),
    source: z.string()
  })),
  period: z.string(),
  caveat: z.string()        // Required: elite dynamics are hard to observe
});

export const EliteFractureSignalsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('elite_fracture_signals'),
  value: EliteFractureSignalsValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// ELECTION CALENDAR
// ═══════════════════════════════════════════════════════════════════════════════

export const ElectionCalendarValue = z.object({
  country: z.string(),
  elections: z.array(z.object({
    date: z.string(),
    type: z.string(),         // e.g., "presidential", "parliamentary"
    status: z.enum(['scheduled', 'postponed', 'completed', 'cancelled']),
    keyMilestones: z.array(z.object({
      date: z.string(),
      milestone: z.string()
    })).optional()
  }))
});

export const ElectionCalendarArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('election_calendar'),
  value: ElectionCalendarValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// LEGISLATIVE ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export const LegislativeActionsValue = z.object({
  country: z.string(),
  actions: z.array(z.object({
    date: z.string(),
    type: z.string(),         // e.g., "law passed", "decree", "constitutional amendment"
    title: z.string(),
    summary: z.string(),
    significance: z.string(),
    source: z.string()
  })),
  period: z.string()
});

export const LegislativeActionsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('legislative_actions'),
  value: LegislativeActionsValue
});
