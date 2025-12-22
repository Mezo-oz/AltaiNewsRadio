"use strict";
/**
 * MARKET RESOLUTION - Detection and Normalization
 *
 * This module handles detecting when markets resolve and
 * normalizing resolution outcomes to binary values.
 *
 * It does NOT poll - it provides logic for resolution detection
 * that can be called by schedulers or triggers.
 *
 * Market resolution sources:
 * - polymarketMarkets/{region}/{marketId}.resolved = true
 * - polymarketMarkets/{region}/{marketId}.resolution = 'YES' | 'NO'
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
exports.checkResolution = checkResolution;
exports.normalizeOutcome = normalizeOutcome;
exports.loadMarket = loadMarket;
exports.loadMarketsForRegion = loadMarketsForRegion;
exports.findResolvedMarkets = findResolvedMarkets;
exports.findAllResolvedMarkets = findAllResolvedMarkets;
exports.estimateResolutionTime = estimateResolutionTime;
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
// ============================================================
// RESOLUTION DETECTION
// ============================================================
/**
 * Check if a market is resolved and extract outcome.
 *
 * Pure function - no side effects.
 *
 * @param market - Raw market data
 * @returns Resolution status
 */
function checkResolution(market) {
    // Not resolved
    if (!market.resolved) {
        return { isResolved: false };
    }
    // Resolved but no resolution value
    if (!market.resolution) {
        return {
            isResolved: true,
            error: 'Market marked resolved but no resolution value',
        };
    }
    // Normalize resolution to binary outcome
    const outcome = normalizeOutcome(market.resolution);
    if (outcome === null) {
        return {
            isResolved: true,
            rawResolution: market.resolution,
            error: `Unknown resolution value: ${market.resolution}`,
        };
    }
    return {
        isResolved: true,
        outcome,
        rawResolution: market.resolution,
        resolvedAt: market.resolvedAt,
    };
}
/**
 * Normalize resolution string to binary outcome.
 *
 * @param resolution - Raw resolution value
 * @returns 1 for YES, 0 for NO, null for unknown
 */
function normalizeOutcome(resolution) {
    const normalized = resolution.toUpperCase().trim();
    switch (normalized) {
        case 'YES':
        case 'TRUE':
        case '1':
            return 1;
        case 'NO':
        case 'FALSE':
        case '0':
            return 0;
        default:
            // Unknown resolution (could be multi-outcome market, cancelled, etc.)
            return null;
    }
}
// ============================================================
// MARKET LOADING
// ============================================================
/**
 * Load a single market's data.
 */
async function loadMarket(region, marketId) {
    try {
        const db = admin.database();
        const path = `polymarketMarkets/${region}/${marketId}`;
        const snapshot = await db.ref(path).once('value');
        const data = snapshot.val();
        if (!data) {
            return null;
        }
        return Object.assign({ id: marketId }, data);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ResolveMarket] Failed to load ${region}/${marketId}: ${error.message}`);
        return null;
    }
}
/**
 * Load all markets for a region.
 */
async function loadMarketsForRegion(region) {
    try {
        const db = admin.database();
        const path = `polymarketMarkets/${region}`;
        const snapshot = await db.ref(path).once('value');
        const data = snapshot.val();
        if (!data) {
            return new Map();
        }
        const markets = new Map();
        for (const marketId of Object.keys(data)) {
            markets.set(marketId, Object.assign({ id: marketId }, data[marketId]));
        }
        return markets;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ResolveMarket] Failed to load markets for ${region}: ${error.message}`);
        return new Map();
    }
}
/**
 * Find all resolved markets in a region.
 *
 * @param region - Region to scan
 * @returns Array of resolved markets with outcomes
 */
async function findResolvedMarkets(region) {
    const markets = await loadMarketsForRegion(region);
    const resolved = [];
    for (const [marketId, market] of markets) {
        const status = checkResolution(market);
        if (status.isResolved && status.outcome !== undefined) {
            resolved.push({
                region,
                marketId,
                outcome: status.outcome,
                resolvedAt: status.resolvedAt || Date.now(),
                question: market.question || market.title,
            });
        }
    }
    firebase_functions_1.logger.info(`[ResolveMarket] Found ${resolved.length} resolved markets in ${region}`);
    return resolved;
}
/**
 * Find all resolved markets across all known regions.
 */
async function findAllResolvedMarkets() {
    // Known regions - should match your REGIONS constant
    const regions = [
        'ukraine', 'israel', 'iran', 'gaza', 'china',
        'syria', 'yemen', 'korea', 'venezuela', 'middle_east',
        'india_pakistan', 'thailand_cambodia', 'south_korea', 'global', 'emerging'
    ];
    const allResolved = [];
    for (const region of regions) {
        const resolved = await findResolvedMarkets(region);
        allResolved.push(...resolved);
    }
    return allResolved;
}
// ============================================================
// RESOLUTION TIMESTAMP HELPERS
// ============================================================
/**
 * Estimate resolution time if not explicitly recorded.
 *
 * Falls back to:
 * 1. resolvedAt field
 * 2. endDate field
 * 3. Current time
 */
function estimateResolutionTime(market) {
    if (market.resolvedAt) {
        return market.resolvedAt;
    }
    if (market.endDate) {
        const parsed = Date.parse(market.endDate);
        if (!isNaN(parsed)) {
            return parsed;
        }
    }
    // Last resort: assume resolved now
    return Date.now();
}
//# sourceMappingURL=resolve-market.js.map