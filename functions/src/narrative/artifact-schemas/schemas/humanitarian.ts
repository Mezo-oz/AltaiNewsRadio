/**
 * ARTIFACT SCHEMAS - HUMANITARIAN
 * 
 * Schemas for humanitarian artifacts:
 * - Refugee flow snapshot
 * - Humanitarian access status
 * - Civilian harm reports summary
 */

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// REFUGEE FLOW SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════

export const RefugeeFlowSnapshotValue = z.object({
  conflict: z.string(),
  asOfDate: z.string(),
  totalDisplaced: z.string(),
  breakdown: z.array(z.object({
    destination: z.string(),
    count: z.string(),
    trend: z.enum(['increasing', 'stable', 'decreasing', 'unknown'])
  })),
  source: z.string()
});

export const RefugeeFlowSnapshotArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('refugee_flow_snapshot'),
  value: RefugeeFlowSnapshotValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// HUMANITARIAN ACCESS STATUS
// ═══════════════════════════════════════════════════════════════════════════════

export const HumanitarianAccessStatusValue = z.object({
  region: z.string(),
  asOfDate: z.string(),
  overallAccess: z.enum(['full', 'partial', 'severely_restricted', 'no_access']),
  corridors: z.array(z.object({
    name: z.string(),
    status: z.enum(['open', 'limited', 'closed', 'contested']),
    lastUpdate: z.string()
  })),
  keyConstraints: z.array(z.string()),
  source: z.string()
});

export const HumanitarianAccessStatusArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('humanitarian_access_status'),
  value: HumanitarianAccessStatusValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// CIVILIAN HARM REPORTS SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════

export const CivilianHarmReportsSummaryValue = z.object({
  conflict: z.string(),
  period: z.string(),
  summary: z.string(),
  incidents: z.array(z.object({
    date: z.string(),
    location: z.string(),
    description: z.string(),
    casualties: z.string().optional(),
    source: z.string()
  })),
  caveat: z.string()        // Required: civilian harm data is sensitive
});

export const CivilianHarmReportsSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('civilian_harm_reports_summary'),
  value: CivilianHarmReportsSummaryValue
});
