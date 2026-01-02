"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.StrikeCampaignSummaryArtifact = exports.StrikeCampaignSummaryValue = exports.WeaponsTransferStatusArtifact = exports.WeaponsTransferStatusValue = exports.ForceGenerationSignalsArtifact = exports.ForceGenerationSignalsValue = exports.FrontlineSnapshotArtifact = exports.FrontlineSnapshotValue = exports.BattlefieldTrendSummaryArtifact = exports.BattlefieldTrendSummaryValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// BATTLEFIELD TREND SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════
exports.BattlefieldTrendSummaryValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    period: zod_1.z.string(),
    window: zod_1.z.string(), // e.g., "30 days", "90 days"
    overallTrend: zod_1.z.string(),
    axes: zod_1.z.array(zod_1.z.object({
        axis: zod_1.z.string(),
        trend: zod_1.z.string(),
        keyDevelopments: zod_1.z.array(zod_1.z.string())
    })).optional(),
    territorialChanges: zod_1.z.string(),
    attritionAssessment: zod_1.z.string(),
    source: zod_1.z.string()
});
exports.BattlefieldTrendSummaryArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('battlefield_trend_summary'),
    value: exports.BattlefieldTrendSummaryValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// FRONTLINE SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════
exports.FrontlineSnapshotValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    axes: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        status: zod_1.z.string(),
        recentChanges: zod_1.z.array(zod_1.z.string())
    })),
    overallAssessment: zod_1.z.string(),
    source: zod_1.z.string()
});
exports.FrontlineSnapshotArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('frontline_snapshot'),
    value: exports.FrontlineSnapshotValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// FORCE GENERATION SIGNALS
// ═══════════════════════════════════════════════════════════════════════════════
exports.ForceGenerationSignalsValue = zod_1.z.object({
    country: zod_1.z.string(),
    signals: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.enum(['mobilization', 'recruitment', 'rotation', 'deployment', 'training']),
        description: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string(),
    overallAssessment: zod_1.z.string()
});
exports.ForceGenerationSignalsArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('force_generation_signals'),
    value: exports.ForceGenerationSignalsValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// WEAPONS TRANSFER STATUS
// ═══════════════════════════════════════════════════════════════════════════════
exports.WeaponsTransferStatusValue = zod_1.z.object({
    recipient: zod_1.z.string(),
    transfers: zod_1.z.array(zod_1.z.object({
        system: zod_1.z.string(),
        provider: zod_1.z.string(),
        status: zod_1.z.enum(['announced', 'in_transit', 'delivered', 'training', 'operational']),
        date: zod_1.z.string(),
        quantity: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.WeaponsTransferStatusArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('weapons_transfer_status'),
    value: exports.WeaponsTransferStatusValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// STRIKE CAMPAIGN SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════
exports.StrikeCampaignSummaryValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    period: zod_1.z.string(),
    targetCategories: zod_1.z.array(zod_1.z.object({
        category: zod_1.z.string(),
        frequency: zod_1.z.string(),
        examples: zod_1.z.array(zod_1.z.string())
    })),
    overallIntensity: zod_1.z.enum(['high', 'moderate', 'low', 'sporadic']),
    source: zod_1.z.string()
});
exports.StrikeCampaignSummaryArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('strike_campaign_summary'),
    value: exports.StrikeCampaignSummaryValue
});
//# sourceMappingURL=conflict-military.js.map