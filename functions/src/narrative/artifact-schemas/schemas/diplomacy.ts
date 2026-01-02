/**
 * ARTIFACT SCHEMAS - DIPLOMACY
 * 
 * Schemas for diplomatic artifacts:
 * - Peace process status
 * - Mediator activity
 * - Official statements
 * - Treaty text references
 * - Diplomatic events timeline
 */

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// PEACE PROCESS STATUS
// ═══════════════════════════════════════════════════════════════════════════════

export const PeaceProcessStatusValue = z.object({
  conflict: z.string(),
  status: z.enum(['active_talks', 'stalled', 'collapsed', 'no_process', 'preliminary']),
  meetings: z.array(z.object({
    date: z.string(),
    location: z.string(),
    participants: z.array(z.string()),
    outcome: z.string()
  })),
  mediators: z.array(z.string()),
  keyObstacles: z.array(z.string()),
  lastUpdate: z.string()
});

export const PeaceProcessStatusArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('peace_process_status'),
  value: PeaceProcessStatusValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// MEDIATOR ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

export const MediatorActivityValue = z.object({
  conflict: z.string(),
  activities: z.array(z.object({
    date: z.string(),
    mediator: z.string(),
    action: z.string(),
    outcome: z.string().optional(),
    source: z.string()
  })),
  period: z.string()
});

export const MediatorActivityArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('mediator_activity'),
  value: MediatorActivityValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// OFFICIAL STATEMENTS
// ═══════════════════════════════════════════════════════════════════════════════

export const OfficialStatementsValue = z.object({
  statements: z.array(z.object({
    date: z.string(),
    speaker: z.string(),
    role: z.string(),
    country: z.string(),
    quote: z.string(),
    context: z.string(),
    source: z.string()
  })),
  topic: z.string(),
  period: z.string()
});

export const OfficialStatementsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('official_statements'),
  value: OfficialStatementsValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// TREATY TEXT REFERENCE
// ═══════════════════════════════════════════════════════════════════════════════

export const TreatyTextReferenceValue = z.object({
  treaties: z.array(z.object({
    name: z.string(),
    date: z.string(),
    parties: z.array(z.string()),
    status: z.enum(['in_force', 'expired', 'suspended', 'withdrawn']),
    canonicalUrl: z.string().url().optional(),
    keyProvisions: z.array(z.string())
  }))
});

export const TreatyTextReferenceArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('treaty_text_reference'),
  value: TreatyTextReferenceValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// DIPLOMATIC EVENTS TIMELINE
// ═══════════════════════════════════════════════════════════════════════════════

export const DiplomaticEventsTimelineValue = z.object({
  events: z.array(z.object({
    date: z.string(),
    event: z.string(),
    participants: z.array(z.string()),
    outcome: z.string().optional(),
    source: z.string()
  })),
  topic: z.string(),
  period: z.string()
});

export const DiplomaticEventsTimelineArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('diplomatic_events_timeline'),
  value: DiplomaticEventsTimelineValue
});
