"use strict";
/**
 * ARTIFACT SCHEMAS - HUMANITARIAN
 *
 * Schemas for humanitarian artifacts:
 * - Refugee flow snapshot
 * - Humanitarian access status
 * - Civilian harm reports summary
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CivilianHarmReportsSummaryArtifact = exports.CivilianHarmReportsSummaryValue = exports.HumanitarianAccessStatusArtifact = exports.HumanitarianAccessStatusValue = exports.RefugeeFlowSnapshotArtifact = exports.RefugeeFlowSnapshotValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// REFUGEE FLOW SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════
exports.RefugeeFlowSnapshotValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    totalDisplaced: zod_1.z.string(),
    breakdown: zod_1.z.array(zod_1.z.object({
        destination: zod_1.z.string(),
        count: zod_1.z.string(),
        trend: zod_1.z.enum(['increasing', 'stable', 'decreasing', 'unknown'])
    })),
    source: zod_1.z.string()
});
exports.RefugeeFlowSnapshotArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('refugee_flow_snapshot'),
    value: exports.RefugeeFlowSnapshotValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// HUMANITARIAN ACCESS STATUS
// ═══════════════════════════════════════════════════════════════════════════════
exports.HumanitarianAccessStatusValue = zod_1.z.object({
    region: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    overallAccess: zod_1.z.enum(['full', 'partial', 'severely_restricted', 'no_access']),
    corridors: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        status: zod_1.z.enum(['open', 'limited', 'closed', 'contested']),
        lastUpdate: zod_1.z.string()
    })),
    keyConstraints: zod_1.z.array(zod_1.z.string()),
    source: zod_1.z.string()
});
exports.HumanitarianAccessStatusArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('humanitarian_access_status'),
    value: exports.HumanitarianAccessStatusValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// CIVILIAN HARM REPORTS SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════
exports.CivilianHarmReportsSummaryValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    period: zod_1.z.string(),
    summary: zod_1.z.string(),
    incidents: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        location: zod_1.z.string(),
        description: zod_1.z.string(),
        casualties: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    caveat: zod_1.z.string() // Required: civilian harm data is sensitive
});
exports.CivilianHarmReportsSummaryArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('civilian_harm_reports_summary'),
    value: exports.CivilianHarmReportsSummaryValue
});
//# sourceMappingURL=humanitarian.js.map