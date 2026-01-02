"use strict";
/**
 * ARTIFACT SCHEMAS - COMPARATIVE / PRECEDENT
 *
 * Schemas for comparative and precedent artifacts:
 * - Historical precedent summary
 * - Analog timeline stats
 * - Base rate data
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BaseRateDataArtifact = exports.BaseRateDataValue = exports.AnalogTimelineStatsArtifact = exports.AnalogTimelineStatsValue = exports.HistoricalPrecedentSummaryArtifact = exports.HistoricalPrecedentSummaryValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// HISTORICAL PRECEDENT SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════
exports.HistoricalPrecedentSummaryValue = zod_1.z.object({
    eventType: zod_1.z.string(),
    precedents: zod_1.z.array(zod_1.z.object({
        event: zod_1.z.string(),
        year: zod_1.z.string(),
        context: zod_1.z.string(),
        outcome: zod_1.z.string(),
        duration: zod_1.z.string().optional(),
        citation: zod_1.z.string()
    })),
    synthesis: zod_1.z.string()
});
exports.HistoricalPrecedentSummaryArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('historical_precedent_summary'),
    value: exports.HistoricalPrecedentSummaryValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// ANALOG TIMELINE STATS
// ═══════════════════════════════════════════════════════════════════════════════
exports.AnalogTimelineStatsValue = zod_1.z.object({
    eventType: zod_1.z.string(),
    analogs: zod_1.z.array(zod_1.z.object({
        event: zod_1.z.string(),
        startDate: zod_1.z.string(),
        endDate: zod_1.z.string().optional(),
        durationDays: zod_1.z.number().optional(),
        outcome: zod_1.z.string()
    })),
    stats: zod_1.z.object({
        count: zod_1.z.number(),
        avgDurationDays: zod_1.z.number().optional(),
        medianDurationDays: zod_1.z.number().optional(),
        outcomeDistribution: zod_1.z.record(zod_1.z.string(), zod_1.z.number()).optional()
    }).optional()
});
exports.AnalogTimelineStatsArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('analog_timeline_stats'),
    value: exports.AnalogTimelineStatsValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// BASE RATE DATA
// ═══════════════════════════════════════════════════════════════════════════════
exports.BaseRateDataValue = zod_1.z.object({
    eventType: zod_1.z.string(),
    observationPeriod: zod_1.z.string(),
    populationDescription: zod_1.z.string(),
    totalCases: zod_1.z.number(),
    outcomeCount: zod_1.z.number(),
    baseRate: zod_1.z.string(),
    source: zod_1.z.string(),
    caveat: zod_1.z.string()
});
exports.BaseRateDataArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('base_rate_data'),
    value: exports.BaseRateDataValue
});
//# sourceMappingURL=comparative.js.map