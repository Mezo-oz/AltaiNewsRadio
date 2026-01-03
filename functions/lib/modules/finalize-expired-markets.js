"use strict";
/**
 * Expired Market Finalization
 *
 * Deterministically moves expired markets from polymarketMarkets to resolved_markets.
 *
 * INVARIANTS:
 * - Does NOT call LLMs
 * - Does NOT infer outcomes
 * - Does NOT guess resolutions
 * - ONLY evaluates time windows
 * - Idempotent (running twice does not change state)
 *
 * @version 1.0
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledFinalizeExpiredMarkets = exports.finalizeExpiredMarketsHttp = void 0;
exports.finalizeExpiredMarkets = finalizeExpiredMarkets;
exports.checkMarketsTemporalStatus = checkMarketsTemporalStatus;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const firebase_admin_1 = __importDefault(require("firebase-admin"));
const temporal_validity_guard_1 = require("./temporal-validity-guard");
// ============================================================
// REGIONS TO SCAN
// ============================================================
const REGIONS = [
    'ukraine',
    'russia',
    'china',
    'taiwan',
    'israel',
    'gaza',
    'iran',
    'yemen',
    'venezuela',
    'indiapak',
    'global'
];
// ============================================================
// CORE FINALIZATION LOGIC
// ============================================================
/**
 * Finalize a single expired market by moving it to resolved_markets.
 *
 * @param market - Market record from polymarketMarkets
 * @param region - Region the market belongs to
 * @param db - Firebase database reference
 * @returns FinalizationResult
 */
async function finalizeMarket(market, region, db) {
    var _a, _b, _c, _d, _e;
    const marketId = market.id;
    const slug = market.slug || marketId;
    try {
        // Skip if already resolved by Polymarket
        if (market.resolution !== undefined && market.resolution !== null) {
            firebase_functions_1.logger.debug('[FinalizeExpired] Skipping already resolved market', {
                marketId,
                slug,
                resolution: market.resolution
            });
            return {
                marketId,
                slug,
                question: market.question,
                action: 'SKIPPED_ALREADY_RESOLVED'
            };
        }
        // Check temporal validity
        const temporalResult = (0, temporal_validity_guard_1.checkTemporalValidity)(market);
        if (temporalResult.canProceed) {
            // Market is still open - do not finalize
            return {
                marketId,
                slug,
                question: market.question,
                action: 'SKIPPED_STILL_OPEN'
            };
        }
        // Market is VOIDED - move to resolved_markets
        const now = Date.now();
        const resolvedMarket = Object.assign(Object.assign({}, market), { resolutionType: 'TIME_EXPIRED', resolvedAt: now, finalProbability: (_a = temporalResult.forcedProbability) !== null && _a !== void 0 ? _a : 0, temporalVoidSource: (_b = temporalResult.metadata) === null || _b === void 0 ? void 0 : _b.temporalVoidSource, temporalVoidReason: temporalResult.reason, temporalVoidMetadata: temporalResult.metadata, _finalizedBy: 'finalizeExpiredMarkets', _finalizedAt: now });
        // Atomically:
        // 1. Write to resolved_markets
        // 2. Delete from polymarketMarkets
        const updates = {};
        updates[`resolved_markets/${region}/${marketId}`] = resolvedMarket;
        updates[`polymarketMarkets/${region}/${marketId}`] = null; // Delete
        await db.ref().update(updates);
        // Log the move
        firebase_functions_1.logger.info('[FinalizeExpired] Moved market to resolved_markets', {
            marketId,
            slug,
            region,
            question: (_c = market.question) === null || _c === void 0 ? void 0 : _c.substring(0, 100),
            endDate: market.endDate,
            temporalVoidSource: (_d = temporalResult.metadata) === null || _d === void 0 ? void 0 : _d.temporalVoidSource,
            resolutionType: 'TIME_EXPIRED'
        });
        return {
            marketId,
            slug,
            question: market.question,
            action: 'MOVED_TO_RESOLVED',
            temporalVoidSource: (_e = temporalResult.metadata) === null || _e === void 0 ? void 0 : _e.temporalVoidSource,
            endDate: market.endDate
        };
    }
    catch (error) {
        firebase_functions_1.logger.error('[FinalizeExpired] Error finalizing market', {
            marketId,
            slug,
            error: error.message
        });
        return {
            marketId,
            slug,
            question: market.question,
            action: 'ERROR',
            error: error.message
        };
    }
}
/**
 * Finalize all expired markets across all regions.
 *
 * This function:
 * - Scans all markets in polymarketMarkets
 * - Checks temporal validity
 * - Moves expired markets to resolved_markets
 * - Does NOT call LLMs or infer outcomes
 * - Is idempotent
 *
 * @param options - Configuration options
 * @returns FinalizationSummary
 */
async function finalizeExpiredMarkets(options = {}) {
    var _a, _b, _c, _d;
    const runId = `finalize-${Date.now()}`;
    const regions = options.regions || REGIONS;
    const dryRun = (_a = options.dryRun) !== null && _a !== void 0 ? _a : false;
    const limit = (_b = options.limit) !== null && _b !== void 0 ? _b : 1000;
    firebase_functions_1.logger.info('[FinalizeExpired] Starting finalization pass', {
        runId,
        regions,
        dryRun,
        limit
    });
    const db = firebase_admin_1.default.database();
    const results = [];
    let totalScanned = 0;
    let moved = 0;
    let skippedAlreadyResolved = 0;
    let skippedStillOpen = 0;
    let errors = 0;
    for (const region of regions) {
        try {
            // Load all markets for this region
            const snapshot = await db.ref(`polymarketMarkets/${region}`).once('value');
            const marketsData = snapshot.val() || {};
            const markets = Object.entries(marketsData).map(([id, data]) => (Object.assign({ id }, data)));
            firebase_functions_1.logger.info(`[FinalizeExpired] Scanning region ${region}`, {
                marketCount: markets.length
            });
            for (const market of markets) {
                if (totalScanned >= limit) {
                    firebase_functions_1.logger.warn('[FinalizeExpired] Hit limit, stopping', { limit, totalScanned });
                    break;
                }
                totalScanned++;
                let result;
                if (dryRun) {
                    // Dry run - just check temporal validity
                    const temporalResult = (0, temporal_validity_guard_1.checkTemporalValidity)(market);
                    if (market.resolution !== undefined && market.resolution !== null) {
                        result = {
                            marketId: market.id,
                            slug: market.slug,
                            question: market.question,
                            action: 'SKIPPED_ALREADY_RESOLVED'
                        };
                    }
                    else if (temporalResult.canProceed) {
                        result = {
                            marketId: market.id,
                            slug: market.slug,
                            question: market.question,
                            action: 'SKIPPED_STILL_OPEN'
                        };
                    }
                    else {
                        // Would be moved
                        result = {
                            marketId: market.id,
                            slug: market.slug,
                            question: market.question,
                            action: 'MOVED_TO_RESOLVED',
                            temporalVoidSource: (_c = temporalResult.metadata) === null || _c === void 0 ? void 0 : _c.temporalVoidSource,
                            endDate: market.endDate
                        };
                        firebase_functions_1.logger.info('[FinalizeExpired] DRY RUN - Would move market', {
                            marketId: market.id,
                            slug: market.slug,
                            temporalVoidSource: (_d = temporalResult.metadata) === null || _d === void 0 ? void 0 : _d.temporalVoidSource
                        });
                    }
                }
                else {
                    result = await finalizeMarket(market, region, db);
                }
                results.push(result);
                switch (result.action) {
                    case 'MOVED_TO_RESOLVED':
                        moved++;
                        break;
                    case 'SKIPPED_ALREADY_RESOLVED':
                        skippedAlreadyResolved++;
                        break;
                    case 'SKIPPED_STILL_OPEN':
                        skippedStillOpen++;
                        break;
                    case 'ERROR':
                        errors++;
                        break;
                }
            }
            if (totalScanned >= limit)
                break;
        }
        catch (error) {
            firebase_functions_1.logger.error(`[FinalizeExpired] Error scanning region ${region}`, {
                error: error.message
            });
            errors++;
        }
    }
    const summary = {
        runId,
        timestamp: Date.now(),
        totalScanned,
        moved,
        skippedAlreadyResolved,
        skippedStillOpen,
        errors,
        results: results.filter(r => r.action === 'MOVED_TO_RESOLVED' || r.action === 'ERROR'),
        regions
    };
    firebase_functions_1.logger.info('[FinalizeExpired] Finalization complete', {
        runId,
        totalScanned,
        moved,
        skippedAlreadyResolved,
        skippedStillOpen,
        errors,
        dryRun
    });
    // Store summary for audit
    if (!dryRun && moved > 0) {
        try {
            await db.ref(`system/finalization_runs/${runId}`).set(summary);
        }
        catch (e) {
            firebase_functions_1.logger.warn('[FinalizeExpired] Failed to store summary', { error: e });
        }
    }
    return summary;
}
// ============================================================
// HTTP ENDPOINT (Manual Trigger)
// ============================================================
/**
 * HTTP endpoint to manually trigger expired market finalization.
 *
 * POST /finalizeExpiredMarketsHttp
 * Body: { regions?: string[], dryRun?: boolean, limit?: number }
 */
exports.finalizeExpiredMarketsHttp = (0, https_1.onRequest)({
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 300,
    region: 'us-central1'
}, async (req, res) => {
    // Only allow POST
    if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'POST only' });
        return;
    }
    const { regions, dryRun, limit } = req.body || {};
    firebase_functions_1.logger.info('[FinalizeExpiredHttp] Manual trigger received', {
        regions,
        dryRun,
        limit
    });
    try {
        const summary = await finalizeExpiredMarkets({
            regions,
            dryRun: dryRun !== null && dryRun !== void 0 ? dryRun : false,
            limit: limit !== null && limit !== void 0 ? limit : 500
        });
        res.json({
            ok: true,
            summary
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[FinalizeExpiredHttp] Error', { error: error.message });
        res.status(500).json({
            ok: false,
            error: error.message
        });
    }
});
// ============================================================
// SCHEDULED JOB (Daily)
// ============================================================
/**
 * Scheduled job to finalize expired markets daily.
 * Runs at 6:00 AM UTC.
 */
exports.scheduledFinalizeExpiredMarkets = (0, scheduler_1.onSchedule)({
    schedule: '0 6 * * *', // Daily at 6:00 AM UTC
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 300,
    region: 'us-central1'
}, async () => {
    firebase_functions_1.logger.info('[ScheduledFinalize] Starting daily finalization');
    try {
        const summary = await finalizeExpiredMarkets({
            dryRun: false,
            limit: 1000
        });
        firebase_functions_1.logger.info('[ScheduledFinalize] Daily finalization complete', {
            moved: summary.moved,
            errors: summary.errors
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[ScheduledFinalize] Error', { error: error.message });
    }
});
// ============================================================
// UTILITY: Check specific markets
// ============================================================
/**
 * Check temporal status of specific markets without finalizing.
 * Useful for debugging.
 */
async function checkMarketsTemporalStatus(marketIds, region) {
    const db = firebase_admin_1.default.database();
    const results = [];
    for (const marketId of marketIds) {
        const snapshot = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = snapshot.val();
        if (!market) {
            results.push({
                marketId,
                temporalResult: {
                    status: 'VALID',
                    canProceed: true,
                    reason: 'Market not found',
                    metadata: {
                        currentDate: new Date().toISOString(),
                        checkTimestamp: Date.now()
                    }
                }
            });
            continue;
        }
        const temporalResult = (0, temporal_validity_guard_1.checkTemporalValidity)(Object.assign(Object.assign({}, market), { id: marketId }));
        results.push({ marketId, temporalResult });
    }
    return results;
}
//# sourceMappingURL=finalize-expired-markets.js.map