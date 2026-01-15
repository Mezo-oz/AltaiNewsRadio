"use strict";
/**
 * OUTCOME RESOLUTION STORE
 *
 * Stores and manages market outcome resolutions for evaluation.
 *
 * Schema: /market_outcomes/{marketId}
 *   {
 *     "resolved": true,
 *     "outcome": 0 | 1,
 *     "resolutionTime": "...",
 *     "notes": "...",
 *     "resolvedBy": "..."
 *   }
 *
 * SAFETY: This module ONLY writes to /market_outcomes/ - an isolated audit path.
 * It does NOT modify canonical assessment paths or model parameters.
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
exports.resolveMarketOutcome = resolveMarketOutcome;
exports.getMarketOutcome = getMarketOutcome;
exports.listResolvedMarkets = listResolvedMarkets;
exports.getMarketOutcomes = getMarketOutcomes;
exports.unresolveMarket = unresolveMarket;
const admin = __importStar(require("firebase-admin"));
const firebase_functions_1 = require("firebase-functions");
/**
 * Resolve a market outcome.
 *
 * This marks a market as resolved with its actual outcome (0 or 1).
 * Used for computing Brier scores and calibration metrics.
 */
async function resolveMarketOutcome(params) {
    const db = admin.database();
    // ═══════════════════════════════════════════════════════════════════════════
    // SAFETY CHECK: Only write to /market_outcomes/
    // ═══════════════════════════════════════════════════════════════════════════
    const outputPath = `market_outcomes/${params.marketId}`;
    if (outputPath.includes('markets/') || outputPath.includes('assessments/')) {
        throw new Error('SAFETY VIOLATION: Outcome store attempted to write to canonical path');
    }
    const resolution = {
        resolved: true,
        outcome: params.outcome,
        resolutionTime: new Date().toISOString(),
        notes: params.notes,
        resolvedBy: params.resolvedBy,
    };
    await db.ref(outputPath).set(resolution);
    firebase_functions_1.logger.info('[OutcomeStore] Market resolved', {
        marketId: params.marketId,
        outcome: params.outcome,
    });
    return resolution;
}
/**
 * Get the outcome for a specific market.
 */
async function getMarketOutcome(marketId) {
    const db = admin.database();
    const snap = await db.ref(`market_outcomes/${marketId}`).once('value');
    return snap.val();
}
/**
 * List all resolved markets.
 */
async function listResolvedMarkets() {
    const db = admin.database();
    const snap = await db.ref('market_outcomes').once('value');
    const data = snap.val();
    if (!data)
        return [];
    return Object.entries(data)
        .filter(([_, outcome]) => outcome.resolved)
        .map(([marketId, outcome]) => ({
        marketId,
        outcome: outcome,
    }));
}
/**
 * Get outcomes for a list of market IDs.
 * Useful for batch evaluation.
 */
async function getMarketOutcomes(marketIds) {
    const db = admin.database();
    const results = new Map();
    // Fetch in parallel for efficiency
    const promises = marketIds.map(async (marketId) => {
        const snap = await db.ref(`market_outcomes/${marketId}`).once('value');
        results.set(marketId, snap.val());
    });
    await Promise.all(promises);
    return results;
}
/**
 * Unresolved a market (for corrections).
 * This does NOT delete the record, just marks it as unresolved.
 */
async function unresolveMarket(marketId, reason, unresolvedBy) {
    const db = admin.database();
    await db.ref(`market_outcomes/${marketId}`).update({
        resolved: false,
        notes: `Unresolved: ${reason}`,
        unresolvedBy,
        unresolvedAt: new Date().toISOString(),
    });
    firebase_functions_1.logger.info('[OutcomeStore] Market unresolved', {
        marketId,
        reason,
    });
}
//# sourceMappingURL=outcome-store.js.map