"use strict";
/**
 * MARKET SIGNAL ATTRIBUTION - BUILDER ATTRIBUTION
 *
 * Backend-only attribution for Polymarket Builders Program.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ ATTRIBUTION RECORDS ORIGIN OF INFLUENCE, NOT EXECUTION
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Altai does NOT:
 * - Sign orders
 * - Submit orders
 * - Determine size
 *
 * Altai DOES:
 * - Record that a user viewed an assessment
 * - Record that a user clicked to view on Polymarket
 * - Pass builder attribution identifier
 *
 * @version 1.0.0
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateAttributionId = generateAttributionId;
exports.createAttributionRecord = createAttributionRecord;
exports.writeAttributionRecord = writeAttributionRecord;
exports.recordHandoff = recordHandoff;
exports.getAttributionRecord = getAttributionRecord;
exports.getAttributionsForMarket = getAttributionsForMarket;
exports.getRecentAttributions = getRecentAttributions;
exports.getAttributionStats = getAttributionStats;
exports.generatePolymarketUrl = generatePolymarketUrl;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const types_1 = require("./types");
// ═══════════════════════════════════════════════════════════════════════════════
// ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Generate unique attribution ID.
 * Format: "attr_<timestamp>_<random>"
 */
function generateAttributionId() {
    const timestamp = Date.now();
    const random = crypto.randomBytes(4).toString('hex');
    return `attr_${timestamp}_${random}`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION CREATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Create a builder attribution record.
 *
 * Called when user clicks "View on Polymarket (via Altai)".
 *
 * @param marketId - Polymarket market ID
 * @param assessment - Altai assessment shown to user
 * @param sessionId - Optional anonymized session ID
 * @returns BuilderAttributionRecord
 */
function createAttributionRecord(marketId, assessment, sessionId) {
    return {
        attributionId: generateAttributionId(),
        marketId,
        direction: assessment.direction,
        builderTag: types_1.BUILDER_TAG,
        assessmentMetadata: {
            probability: assessment.probability,
            confidence: assessment.confidence,
            assessedAt: assessment.assessedAt
        },
        handoffAt: new Date().toISOString(),
        sessionId
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION STORAGE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Storage path for attribution records.
 */
const ATTRIBUTION_PATH = 'market_attribution_log';
/**
 * Write attribution record to database.
 *
 * @param record - BuilderAttributionRecord to store
 * @returns Success status
 */
async function writeAttributionRecord(record) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `${ATTRIBUTION_PATH}/${record.attributionId}`;
        await db.ref(path).set(record);
        firebase_functions_1.logger.info(`[MarketAttribution] Recorded: ${record.attributionId} → ${record.marketId}`);
        return { success: true };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[MarketAttribution] Failed to write: ${error.message}`);
        return { success: false, error: error.message };
    }
}
/**
 * Record a handoff action.
 *
 * Main entry point for recording when a user clicks to view on Polymarket.
 *
 * @param payload - MarketAttributionPayload from frontend
 * @param sessionId - Optional anonymized session ID
 * @returns Attribution ID if successful
 */
async function recordHandoff(payload, sessionId) {
    // Create record
    const record = createAttributionRecord(payload.marketId, payload.altaiAssessment, sessionId);
    // Store record
    const result = await writeAttributionRecord(record);
    if (result.success) {
        return { success: true, attributionId: record.attributionId };
    }
    else {
        return { success: false, error: result.error };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Get attribution record by ID.
 */
async function getAttributionRecord(attributionId) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `${ATTRIBUTION_PATH}/${attributionId}`;
        const snapshot = await db.ref(path).once('value');
        if (!snapshot.exists()) {
            return null;
        }
        return snapshot.val();
    }
    catch (error) {
        firebase_functions_1.logger.error(`[MarketAttribution] Failed to get: ${error.message}`);
        return null;
    }
}
/**
 * Get attribution records for a market.
 */
async function getAttributionsForMarket(marketId, limit = 100) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(ATTRIBUTION_PATH)
            .orderByChild('marketId')
            .equalTo(marketId)
            .limitToLast(limit)
            .once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const records = [];
        snapshot.forEach((child) => {
            records.push(child.val());
        });
        return records.sort((a, b) => new Date(b.handoffAt).getTime() - new Date(a.handoffAt).getTime());
    }
    catch (error) {
        firebase_functions_1.logger.error(`[MarketAttribution] Failed to list: ${error.message}`);
        return [];
    }
}
/**
 * Get recent attribution records.
 */
async function getRecentAttributions(limit = 50) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(ATTRIBUTION_PATH)
            .orderByChild('handoffAt')
            .limitToLast(limit)
            .once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const records = [];
        snapshot.forEach((child) => {
            records.push(child.val());
        });
        return records.sort((a, b) => new Date(b.handoffAt).getTime() - new Date(a.handoffAt).getTime());
    }
    catch (error) {
        firebase_functions_1.logger.error(`[MarketAttribution] Failed to list recent: ${error.message}`);
        return [];
    }
}
/**
 * Get attribution statistics for a time period.
 */
async function getAttributionStats(startDate, endDate = new Date()) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(ATTRIBUTION_PATH)
            .orderByChild('handoffAt')
            .startAt(startDate.toISOString())
            .endAt(endDate.toISOString())
            .once('value');
        const records = [];
        if (snapshot.exists()) {
            snapshot.forEach((child) => {
                records.push(child.val());
            });
        }
        const marketIds = new Set(records.map(r => r.marketId));
        return {
            totalHandoffs: records.length,
            byDirection: {
                YES: records.filter(r => r.direction === 'YES').length,
                NO: records.filter(r => r.direction === 'NO').length
            },
            uniqueMarkets: marketIds.size,
            period: {
                start: startDate.toISOString(),
                end: endDate.toISOString()
            }
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[MarketAttribution] Failed to get stats: ${error.message}`);
        return {
            totalHandoffs: 0,
            byDirection: { YES: 0, NO: 0 },
            uniqueMarkets: 0,
            period: {
                start: startDate.toISOString(),
                end: endDate.toISOString()
            }
        };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// POLYMARKET HANDOFF URL
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Generate Polymarket handoff URL with builder attribution.
 *
 * This URL is for viewing the market on Polymarket.
 * It does NOT execute any trades.
 *
 * @param marketId - Polymarket market ID (slug or condition ID)
 * @param attributionId - Attribution record ID for tracking
 * @returns Polymarket URL
 */
function generatePolymarketUrl(marketId, attributionId) {
    // Base Polymarket URL
    const baseUrl = `https://polymarket.com/event/${marketId}`;
    // Add builder attribution if available
    if (attributionId) {
        return `${baseUrl}?ref=${types_1.BUILDER_TAG}&attr=${attributionId}`;
    }
    return `${baseUrl}?ref=${types_1.BUILDER_TAG}`;
}
//# sourceMappingURL=builder-attribution.js.map