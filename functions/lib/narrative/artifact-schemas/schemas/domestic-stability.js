"use strict";
/**
 * ARTIFACT SCHEMAS - DOMESTIC STABILITY
 *
 * Schemas for domestic stability artifacts:
 * - Domestic unrest signals
 * - Elite fracture signals
 * - Election calendar
 * - Legislative actions
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LegislativeActionsArtifact = exports.LegislativeActionsValue = exports.ElectionCalendarArtifact = exports.ElectionCalendarValue = exports.EliteFractureSignalsArtifact = exports.EliteFractureSignalsValue = exports.DomesticUnrestSignalsArtifact = exports.DomesticUnrestSignalsValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// DOMESTIC UNREST SIGNALS
// ═══════════════════════════════════════════════════════════════════════════════
exports.DomesticUnrestSignalsValue = zod_1.z.object({
    country: zod_1.z.string(),
    events: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.enum(['protest', 'strike', 'riot', 'demonstration', 'other']),
        location: zod_1.z.string(),
        description: zod_1.z.string(),
        scale: zod_1.z.enum(['small', 'medium', 'large', 'unknown']).optional(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.DomesticUnrestSignalsArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('domestic_unrest_signals'),
    value: exports.DomesticUnrestSignalsValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// ELITE FRACTURE SIGNALS
// ═══════════════════════════════════════════════════════════════════════════════
exports.EliteFractureSignalsValue = zod_1.z.object({
    country: zod_1.z.string(),
    signals: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.string(), // e.g., "resignation", "public disagreement", "arrest"
        actors: zod_1.z.array(zod_1.z.string()),
        description: zod_1.z.string(),
        significance: zod_1.z.enum(['high', 'medium', 'low']),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string(),
    caveat: zod_1.z.string() // Required: elite dynamics are hard to observe
});
exports.EliteFractureSignalsArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('elite_fracture_signals'),
    value: exports.EliteFractureSignalsValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// ELECTION CALENDAR
// ═══════════════════════════════════════════════════════════════════════════════
exports.ElectionCalendarValue = zod_1.z.object({
    country: zod_1.z.string(),
    elections: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.string(), // e.g., "presidential", "parliamentary"
        status: zod_1.z.enum(['scheduled', 'postponed', 'completed', 'cancelled']),
        keyMilestones: zod_1.z.array(zod_1.z.object({
            date: zod_1.z.string(),
            milestone: zod_1.z.string()
        })).optional()
    }))
});
exports.ElectionCalendarArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('election_calendar'),
    value: exports.ElectionCalendarValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// LEGISLATIVE ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════
exports.LegislativeActionsValue = zod_1.z.object({
    country: zod_1.z.string(),
    actions: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.string(), // e.g., "law passed", "decree", "constitutional amendment"
        title: zod_1.z.string(),
        summary: zod_1.z.string(),
        significance: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.LegislativeActionsArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('legislative_actions'),
    value: exports.LegislativeActionsValue
});
//# sourceMappingURL=domestic-stability.js.map