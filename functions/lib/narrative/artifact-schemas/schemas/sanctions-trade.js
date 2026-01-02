"use strict";
/**
 * ARTIFACT SCHEMAS - SANCTIONS / TRADE
 *
 * Schemas for sanctions and trade-related artifacts:
 * - Sanctions policy updates
 * - Trade flow snapshots
 * - Economic pressure indicators
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.EconomicPressureIndicatorsArtifact = exports.EconomicPressureIndicatorsValue = exports.TradeFlowSnapshotArtifact = exports.TradeFlowSnapshotValue = exports.SanctionsPolicyUpdateArtifact = exports.SanctionsPolicyUpdateValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// SANCTIONS POLICY UPDATE
// ═══════════════════════════════════════════════════════════════════════════════
exports.SanctionsPolicyUpdateValue = zod_1.z.object({
    entries: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        issuer: zod_1.z.string(), // e.g., "US", "EU", "UN"
        target: zod_1.z.string(), // e.g., "Russia", "Iran"
        action: zod_1.z.enum(['imposed', 'expanded', 'lifted', 'modified']),
        summary: zod_1.z.string(),
        sectors: zod_1.z.array(zod_1.z.string()).optional()
    })),
    period: zod_1.z.string()
});
exports.SanctionsPolicyUpdateArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('sanctions_policy_update'),
    value: exports.SanctionsPolicyUpdateValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// TRADE FLOW SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════
exports.TradeFlowSnapshotValue = zod_1.z.object({
    country: zod_1.z.string(),
    period: zod_1.z.string(),
    exports: zod_1.z.object({
        total: zod_1.z.number(),
        currency: zod_1.z.string(),
        topPartners: zod_1.z.array(zod_1.z.object({
            partner: zod_1.z.string(),
            value: zod_1.z.number()
        })),
        topProducts: zod_1.z.array(zod_1.z.string()).optional()
    }),
    imports: zod_1.z.object({
        total: zod_1.z.number(),
        currency: zod_1.z.string(),
        topPartners: zod_1.z.array(zod_1.z.object({
            partner: zod_1.z.string(),
            value: zod_1.z.number()
        })),
        topProducts: zod_1.z.array(zod_1.z.string()).optional()
    }),
    tradeBalance: zod_1.z.number()
});
exports.TradeFlowSnapshotArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('trade_flow_snapshot'),
    value: exports.TradeFlowSnapshotValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// ECONOMIC PRESSURE INDICATORS
// ═══════════════════════════════════════════════════════════════════════════════
exports.EconomicPressureIndicatorsValue = zod_1.z.object({
    country: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    indicators: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(), // e.g., "inflation", "budget_deficit", "forex_reserves"
        value: zod_1.z.string(), // Allow string for descriptive values
        trend: zod_1.z.enum(['rising', 'falling', 'stable', 'unknown']).optional(),
        source: zod_1.z.string()
    })),
    overallPressure: zod_1.z.enum(['severe', 'high', 'moderate', 'low', 'unknown'])
});
exports.EconomicPressureIndicatorsArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('economic_pressure_indicators'),
    value: exports.EconomicPressureIndicatorsValue
});
//# sourceMappingURL=sanctions-trade.js.map