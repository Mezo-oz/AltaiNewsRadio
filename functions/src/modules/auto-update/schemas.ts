/**
 * Zod Schemas for Structured Intelligence Data
 * Used for validation before accepting any auto-updates
 */

import { z } from 'zod';

// ============================================================================
// ACTORS SCHEMA
// ============================================================================

const LeaderSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1),
  since: z.string().optional(),
  faction: z.string().optional(),
  influence: z.enum(['paramount', 'very_high', 'high', 'medium_high', 'medium', 'low']),
  status: z.string(),
  notes: z.string().optional(),
  country: z.string().optional(), // For bilateral regions like indiapak
});

const EliteSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1),
  faction: z.string().optional(),
  influence: z.enum(['paramount', 'very_high', 'high', 'medium_high', 'medium', 'low']),
  status: z.string(),
  notes: z.string().optional(),
  country: z.string().optional(),
});

const FactionSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  keyMembers: z.array(z.string()),
  influence: z.string(),
  stance: z.string(),
});

const InstitutionSchema = z.object({
  name: z.string().min(1),
  fullName: z.string().optional(),
  role: z.string(),
  head: z.string().optional(),
  influence: z.string(),
});

const ExternalActorSchema = z.object({
  name: z.string().min(1),
  country: z.string(),
  relationship: z.string(),
  relevance: z.string(),
});

const DeceasedOrRemovedSchema = z.object({
  name: z.string().min(1),
  formerRole: z.string(),
  status: z.string(),
  date: z.string(),
  notes: z.string().optional(),
});

// Standard actors schema (single country)
export const ActorsSchema = z.object({
  region: z.string().min(1),
  lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  leaders: z.array(LeaderSchema),
  elites: z.array(EliteSchema),
  factions: z.array(FactionSchema),
  institutions: z.array(InstitutionSchema),
  externalActors: z.array(ExternalActorSchema),
  deceasedOrRemoved: z.array(DeceasedOrRemovedSchema).optional(),
});

// Bilateral actors schema (e.g., indiapak)
export const BilateralActorsSchema = z.object({
  region: z.string().min(1),
  lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  leaders: z.record(z.array(LeaderSchema)),
  elites: z.record(z.array(EliteSchema)),
  factions: z.record(z.array(FactionSchema)),
  institutions: z.record(z.array(InstitutionSchema)),
  externalActors: z.array(ExternalActorSchema),
  deceasedOrRemoved: z.array(DeceasedOrRemovedSchema).optional(),
});

// ============================================================================
// INDICATORS SCHEMA
// ============================================================================

const IndicatorValueSchema = z.object({
  score: z.number().min(0).max(1),
  trend: z.string(),
  description: z.string(),
  factors: z.array(z.string()).optional(),
});

export const IndicatorsSchema = z.object({
  region: z.string().min(1),
  lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updateFrequency: z.string().optional(),
  political: z.record(IndicatorValueSchema),
  economic: z.record(IndicatorValueSchema),
  military: z.record(IndicatorValueSchema).optional(),
  security: z.record(IndicatorValueSchema).optional(),
  composite: z.record(IndicatorValueSchema),
});

// ============================================================================
// TIMELINES SCHEMA
// ============================================================================

const EventSchema = z.object({
  date: z.string(),
  event: z.string().min(1),
  category: z.string(),
  impact: z.enum(['critical', 'high', 'medium_high', 'medium', 'low']),
  ongoing: z.boolean().optional(),
  outcome: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

const UpcomingEventSchema = z.object({
  date: z.string(),
  event: z.string().min(1),
  category: z.string(),
  significance: z.string(),
  tags: z.array(z.string()).optional(),
});

const PeriodicEventSchema = z.object({
  frequency: z.string(),
  event: z.string().min(1),
  typical_timing: z.string(),
  significance: z.string(),
});

export const TimelinesSchema = z.object({
  region: z.string().min(1),
  lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  events: z.array(EventSchema),
  upcomingEvents: z.array(UpcomingEventSchema),
  periodicEvents: z.array(PeriodicEventSchema),
});

// ============================================================================
// SCENARIOS SCHEMA
// ============================================================================

const DriverSchema = z.object({
  name: z.string().min(1),
  currentProbability: z.number().min(0).max(1),
  impactIfOccurs: z.string(),
  description: z.string(),
  indicators: z.array(z.string()),
  triggerEvents: z.array(z.string()),
});

const ScenarioSchema = z.object({
  scenario: z.string().min(1),
  probability: z.number().min(0).max(1),
  description: z.string(),
  stabilityScore: z.number().min(0).max(1).optional(),
  escalationLevel: z.number().min(0).max(1).optional(),
});

export const ScenariosSchema = z.object({
  region: z.string().min(1),
  lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetQuestion: z.string(),
  baseCase: z.object({
    probability: z.number().min(0).max(1),
    description: z.string(),
    assumptions: z.array(z.string()),
  }),
  bullCaseDrivers: z.object({
    description: z.string(),
    drivers: z.array(DriverSchema),
    combinedBullProbability: z.number().min(0).max(1),
    calculation: z.string(),
  }),
  bearCaseDrivers: z.object({
    description: z.string(),
    drivers: z.array(DriverSchema),
    combinedBearProbability: z.number().min(0).max(1),
    calculation: z.string(),
  }),
  scenarioMatrix: z.array(ScenarioSchema),
  weightedProbability: z.object({
    calculation: z.string(),
    result: z.union([z.number(), z.record(z.number())]),
    explanation: z.string(),
  }).optional(),
  weightedStabilityScore: z.object({
    calculation: z.string(),
    result: z.number(),
    explanation: z.string(),
  }).optional(),
});

// ============================================================================
// ORGANIZATIONS SCHEMA
// ============================================================================

export const OrganizationSchema = z.object({
  organization: z.string().min(1),
  lastUpdated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  identity: z.object({
    fullName: z.string(),
    type: z.string(),
    primaryTheater: z.string(),
    ideology: z.string(),
    notes: z.string().optional(),
  }),
  leadership: z.record(z.array(z.object({
    name: z.string(),
    role: z.string(),
    location: z.string().optional(),
    status: z.string(),
    influence: z.string(),
  }))),
  wings: z.array(z.object({
    name: z.string(),
    description: z.string(),
    functions: z.array(z.string()),
  })),
  alliancesAndSupport: z.array(z.object({
    partner: z.string(),
    type: z.string(),
    notes: z.string(),
  })),
  capabilities: z.record(z.any()),
});

// ============================================================================
// PATCH SCHEMAS
// ============================================================================

export const PatchOperationSchema = z.object({
  file: z.string().min(1),
  operation: z.enum(['update', 'append', 'remove', 'append_event', 'update_indicator']),
  path: z.string().min(1),
  oldValue: z.any().optional(),
  newValue: z.any(),
  reason: z.string().min(10),
  sources: z.array(z.string()).min(1),
  confidence: z.enum(['high', 'medium', 'low']),
  eventDate: z.string().optional(),
});

export const PatchBatchSchema = z.object({
  region: z.string().min(1),
  timestamp: z.string(),
  patches: z.array(PatchOperationSchema),
  overallConfidence: z.enum(['high', 'medium', 'low']),
});

// ============================================================================
// VALIDATION FUNCTIONS
// ============================================================================

export function getSchemaForFile(filename: string): z.ZodSchema | null {
  if (filename.includes('actors/')) {
    if (filename.includes('indiapak')) {
      return BilateralActorsSchema;
    }
    return ActorsSchema;
  }
  if (filename.includes('indicators/')) return IndicatorsSchema;
  if (filename.includes('timelines/')) return TimelinesSchema;
  if (filename.includes('scenarios/')) return ScenariosSchema;
  if (filename.includes('organizations/')) return OrganizationSchema;
  return null;
}

export function validateData(filename: string, data: unknown): { valid: boolean; errors?: string[] } {
  const schema = getSchemaForFile(filename);
  if (!schema) {
    return { valid: false, errors: [`Unknown file type: ${filename}`] };
  }
  
  const result = schema.safeParse(data);
  if (result.success) {
    return { valid: true };
  }
  
  return {
    valid: false,
    errors: result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`),
  };
}
