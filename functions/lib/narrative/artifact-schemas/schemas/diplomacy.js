"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.DiplomaticEventsTimelineArtifact = exports.DiplomaticEventsTimelineValue = exports.TreatyTextReferenceArtifact = exports.TreatyTextReferenceValue = exports.OfficialStatementsArtifact = exports.OfficialStatementsValue = exports.MediatorActivityArtifact = exports.MediatorActivityValue = exports.PeaceProcessStatusArtifact = exports.PeaceProcessStatusValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// PEACE PROCESS STATUS
// ═══════════════════════════════════════════════════════════════════════════════
exports.PeaceProcessStatusValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    status: zod_1.z.enum(['active_talks', 'stalled', 'collapsed', 'no_process', 'preliminary']),
    meetings: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        location: zod_1.z.string(),
        participants: zod_1.z.array(zod_1.z.string()),
        outcome: zod_1.z.string()
    })),
    mediators: zod_1.z.array(zod_1.z.string()),
    keyObstacles: zod_1.z.array(zod_1.z.string()),
    lastUpdate: zod_1.z.string()
});
exports.PeaceProcessStatusArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('peace_process_status'),
    value: exports.PeaceProcessStatusValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// MEDIATOR ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════
exports.MediatorActivityValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    activities: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        mediator: zod_1.z.string(),
        action: zod_1.z.string(),
        outcome: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.MediatorActivityArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('mediator_activity'),
    value: exports.MediatorActivityValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// OFFICIAL STATEMENTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.OfficialStatementsValue = zod_1.z.object({
    statements: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        speaker: zod_1.z.string(),
        role: zod_1.z.string(),
        country: zod_1.z.string(),
        quote: zod_1.z.string(),
        context: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    topic: zod_1.z.string(),
    period: zod_1.z.string()
});
exports.OfficialStatementsArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('official_statements'),
    value: exports.OfficialStatementsValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// TREATY TEXT REFERENCE
// ═══════════════════════════════════════════════════════════════════════════════
exports.TreatyTextReferenceValue = zod_1.z.object({
    treaties: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        date: zod_1.z.string(),
        parties: zod_1.z.array(zod_1.z.string()),
        status: zod_1.z.enum(['in_force', 'expired', 'suspended', 'withdrawn']),
        canonicalUrl: zod_1.z.string().url().optional(),
        keyProvisions: zod_1.z.array(zod_1.z.string())
    }))
});
exports.TreatyTextReferenceArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('treaty_text_reference'),
    value: exports.TreatyTextReferenceValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// DIPLOMATIC EVENTS TIMELINE
// ═══════════════════════════════════════════════════════════════════════════════
exports.DiplomaticEventsTimelineValue = zod_1.z.object({
    events: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        event: zod_1.z.string(),
        participants: zod_1.z.array(zod_1.z.string()),
        outcome: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    topic: zod_1.z.string(),
    period: zod_1.z.string()
});
exports.DiplomaticEventsTimelineArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('diplomatic_events_timeline'),
    value: exports.DiplomaticEventsTimelineValue
});
//# sourceMappingURL=diplomacy.js.map