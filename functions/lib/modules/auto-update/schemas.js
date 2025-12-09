"use strict";
/**
 * Zod Schemas for Structured Intelligence Data
 * Used for validation before accepting any auto-updates
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PatchBatchSchema = exports.PatchOperationSchema = exports.OrganizationSchema = exports.ScenariosSchema = exports.TimelinesSchema = exports.IndicatorsSchema = exports.BilateralActorsSchema = exports.ActorsSchema = void 0;
exports.getSchemaForFile = getSchemaForFile;
exports.validateData = validateData;
const zod_1 = require("zod");
// ============================================================================
// ACTORS SCHEMA
// ============================================================================
const LeaderSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    role: zod_1.z.string().min(1),
    since: zod_1.z.string().optional(),
    faction: zod_1.z.string().optional(),
    influence: zod_1.z.enum(['paramount', 'very_high', 'high', 'medium_high', 'medium', 'low']),
    status: zod_1.z.string(),
    notes: zod_1.z.string().optional(),
    country: zod_1.z.string().optional(), // For bilateral regions like indiapak
});
const EliteSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    role: zod_1.z.string().min(1),
    faction: zod_1.z.string().optional(),
    influence: zod_1.z.enum(['paramount', 'very_high', 'high', 'medium_high', 'medium', 'low']),
    status: zod_1.z.string(),
    notes: zod_1.z.string().optional(),
    country: zod_1.z.string().optional(),
});
const FactionSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    description: zod_1.z.string(),
    keyMembers: zod_1.z.array(zod_1.z.string()),
    influence: zod_1.z.string(),
    stance: zod_1.z.string(),
});
const InstitutionSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    fullName: zod_1.z.string().optional(),
    role: zod_1.z.string(),
    head: zod_1.z.string().optional(),
    influence: zod_1.z.string(),
});
const ExternalActorSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    country: zod_1.z.string(),
    relationship: zod_1.z.string(),
    relevance: zod_1.z.string(),
});
const DeceasedOrRemovedSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    formerRole: zod_1.z.string(),
    status: zod_1.z.string(),
    date: zod_1.z.string(),
    notes: zod_1.z.string().optional(),
});
// Standard actors schema (single country)
exports.ActorsSchema = zod_1.z.object({
    region: zod_1.z.string().min(1),
    lastUpdated: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    leaders: zod_1.z.array(LeaderSchema),
    elites: zod_1.z.array(EliteSchema),
    factions: zod_1.z.array(FactionSchema),
    institutions: zod_1.z.array(InstitutionSchema),
    externalActors: zod_1.z.array(ExternalActorSchema),
    deceasedOrRemoved: zod_1.z.array(DeceasedOrRemovedSchema).optional(),
});
// Bilateral actors schema (e.g., indiapak)
exports.BilateralActorsSchema = zod_1.z.object({
    region: zod_1.z.string().min(1),
    lastUpdated: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    leaders: zod_1.z.record(zod_1.z.array(LeaderSchema)),
    elites: zod_1.z.record(zod_1.z.array(EliteSchema)),
    factions: zod_1.z.record(zod_1.z.array(FactionSchema)),
    institutions: zod_1.z.record(zod_1.z.array(InstitutionSchema)),
    externalActors: zod_1.z.array(ExternalActorSchema),
    deceasedOrRemoved: zod_1.z.array(DeceasedOrRemovedSchema).optional(),
});
// ============================================================================
// INDICATORS SCHEMA
// ============================================================================
const IndicatorValueSchema = zod_1.z.object({
    score: zod_1.z.number().min(0).max(1),
    trend: zod_1.z.string(),
    description: zod_1.z.string(),
    factors: zod_1.z.array(zod_1.z.string()).optional(),
});
exports.IndicatorsSchema = zod_1.z.object({
    region: zod_1.z.string().min(1),
    lastUpdated: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    updateFrequency: zod_1.z.string().optional(),
    political: zod_1.z.record(IndicatorValueSchema),
    economic: zod_1.z.record(IndicatorValueSchema),
    military: zod_1.z.record(IndicatorValueSchema).optional(),
    security: zod_1.z.record(IndicatorValueSchema).optional(),
    composite: zod_1.z.record(IndicatorValueSchema),
});
// ============================================================================
// TIMELINES SCHEMA
// ============================================================================
const EventSchema = zod_1.z.object({
    date: zod_1.z.string(),
    event: zod_1.z.string().min(1),
    category: zod_1.z.string(),
    impact: zod_1.z.enum(['critical', 'high', 'medium_high', 'medium', 'low']),
    ongoing: zod_1.z.boolean().optional(),
    outcome: zod_1.z.string().optional(),
    tags: zod_1.z.array(zod_1.z.string()).optional(),
});
const UpcomingEventSchema = zod_1.z.object({
    date: zod_1.z.string(),
    event: zod_1.z.string().min(1),
    category: zod_1.z.string(),
    significance: zod_1.z.string(),
    tags: zod_1.z.array(zod_1.z.string()).optional(),
});
const PeriodicEventSchema = zod_1.z.object({
    frequency: zod_1.z.string(),
    event: zod_1.z.string().min(1),
    typical_timing: zod_1.z.string(),
    significance: zod_1.z.string(),
});
exports.TimelinesSchema = zod_1.z.object({
    region: zod_1.z.string().min(1),
    lastUpdated: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    events: zod_1.z.array(EventSchema),
    upcomingEvents: zod_1.z.array(UpcomingEventSchema),
    periodicEvents: zod_1.z.array(PeriodicEventSchema),
});
// ============================================================================
// SCENARIOS SCHEMA
// ============================================================================
const DriverSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    currentProbability: zod_1.z.number().min(0).max(1),
    impactIfOccurs: zod_1.z.string(),
    description: zod_1.z.string(),
    indicators: zod_1.z.array(zod_1.z.string()),
    triggerEvents: zod_1.z.array(zod_1.z.string()),
});
const ScenarioSchema = zod_1.z.object({
    scenario: zod_1.z.string().min(1),
    probability: zod_1.z.number().min(0).max(1),
    description: zod_1.z.string(),
    stabilityScore: zod_1.z.number().min(0).max(1).optional(),
    escalationLevel: zod_1.z.number().min(0).max(1).optional(),
});
exports.ScenariosSchema = zod_1.z.object({
    region: zod_1.z.string().min(1),
    lastUpdated: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    targetQuestion: zod_1.z.string(),
    baseCase: zod_1.z.object({
        probability: zod_1.z.number().min(0).max(1),
        description: zod_1.z.string(),
        assumptions: zod_1.z.array(zod_1.z.string()),
    }),
    bullCaseDrivers: zod_1.z.object({
        description: zod_1.z.string(),
        drivers: zod_1.z.array(DriverSchema),
        combinedBullProbability: zod_1.z.number().min(0).max(1),
        calculation: zod_1.z.string(),
    }),
    bearCaseDrivers: zod_1.z.object({
        description: zod_1.z.string(),
        drivers: zod_1.z.array(DriverSchema),
        combinedBearProbability: zod_1.z.number().min(0).max(1),
        calculation: zod_1.z.string(),
    }),
    scenarioMatrix: zod_1.z.array(ScenarioSchema),
    weightedProbability: zod_1.z.object({
        calculation: zod_1.z.string(),
        result: zod_1.z.union([zod_1.z.number(), zod_1.z.record(zod_1.z.number())]),
        explanation: zod_1.z.string(),
    }).optional(),
    weightedStabilityScore: zod_1.z.object({
        calculation: zod_1.z.string(),
        result: zod_1.z.number(),
        explanation: zod_1.z.string(),
    }).optional(),
});
// ============================================================================
// ORGANIZATIONS SCHEMA
// ============================================================================
exports.OrganizationSchema = zod_1.z.object({
    organization: zod_1.z.string().min(1),
    lastUpdated: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    identity: zod_1.z.object({
        fullName: zod_1.z.string(),
        type: zod_1.z.string(),
        primaryTheater: zod_1.z.string(),
        ideology: zod_1.z.string(),
        notes: zod_1.z.string().optional(),
    }),
    leadership: zod_1.z.record(zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        role: zod_1.z.string(),
        location: zod_1.z.string().optional(),
        status: zod_1.z.string(),
        influence: zod_1.z.string(),
    }))),
    wings: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        description: zod_1.z.string(),
        functions: zod_1.z.array(zod_1.z.string()),
    })),
    alliancesAndSupport: zod_1.z.array(zod_1.z.object({
        partner: zod_1.z.string(),
        type: zod_1.z.string(),
        notes: zod_1.z.string(),
    })),
    capabilities: zod_1.z.record(zod_1.z.any()),
});
// ============================================================================
// PATCH SCHEMAS
// ============================================================================
exports.PatchOperationSchema = zod_1.z.object({
    file: zod_1.z.string().min(1),
    operation: zod_1.z.enum(['update', 'append', 'remove', 'append_event', 'update_indicator']),
    path: zod_1.z.string().min(1),
    oldValue: zod_1.z.any().optional(),
    newValue: zod_1.z.any(),
    reason: zod_1.z.string().min(10),
    sources: zod_1.z.array(zod_1.z.string()).min(1),
    confidence: zod_1.z.enum(['high', 'medium', 'low']),
    eventDate: zod_1.z.string().optional(),
});
exports.PatchBatchSchema = zod_1.z.object({
    region: zod_1.z.string().min(1),
    timestamp: zod_1.z.string(),
    patches: zod_1.z.array(exports.PatchOperationSchema),
    overallConfidence: zod_1.z.enum(['high', 'medium', 'low']),
});
// ============================================================================
// VALIDATION FUNCTIONS
// ============================================================================
function getSchemaForFile(filename) {
    if (filename.includes('actors/')) {
        if (filename.includes('indiapak')) {
            return exports.BilateralActorsSchema;
        }
        return exports.ActorsSchema;
    }
    if (filename.includes('indicators/'))
        return exports.IndicatorsSchema;
    if (filename.includes('timelines/'))
        return exports.TimelinesSchema;
    if (filename.includes('scenarios/'))
        return exports.ScenariosSchema;
    if (filename.includes('organizations/'))
        return exports.OrganizationSchema;
    return null;
}
function validateData(filename, data) {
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
//# sourceMappingURL=schemas.js.map