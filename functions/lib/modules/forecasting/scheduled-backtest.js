"use strict";
/**
 * SCHEDULED BACKTEST - Weekly Scoring Job
 *
 * This Cloud Function runs once per week to:
 * 1. Find all resolved markets
 * 2. Score any unscored predictions
 * 3. Update system health metrics
 *
 * Properties:
 * - Idempotent: Safe to run multiple times
 * - Non-destructive: Never overwrites existing scores
 * - Bounded: Has timeout protection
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
exports.getBrierStats = exports.getBacktestStatus = exports.manualBacktest = exports.scheduledWeeklyBacktest = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const resolve_market_1 = require("./resolve-market");
const score_resolved_market_1 = require("./score-resolved-market");
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// ============================================================
// SCHEDULED FUNCTION
// ============================================================
/**
 * Weekly backtest job.
 *
 * Schedule: Every Sunday at 3:00 AM UTC
 *
 * This timing is chosen to:
 * - Run during low-traffic hours
 * - Give markets from the week time to resolve
 * - Not conflict with other scheduled jobs
 */
exports.scheduledWeeklyBacktest = (0, scheduler_1.onSchedule)({
    schedule: 'every sunday 03:00',
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 540, // 9 minutes max
}, async (event) => {
    firebase_functions_1.logger.info('[WeeklyBacktest] Starting scheduled backtest');
    const startTime = Date.now();
    const health = {
        lastRun: startTime,
        lastSuccess: false,
        marketsScanned: 0,
        marketsNeedingScoring: 0,
        scoresWritten: 0,
        errors: [],
        duration: 0,
    };
    try {
        // 1. Find all resolved markets
        firebase_functions_1.logger.info('[WeeklyBacktest] Scanning for resolved markets...');
        const resolvedMarkets = await (0, resolve_market_1.findAllResolvedMarkets)();
        health.marketsScanned = resolvedMarkets.length;
        firebase_functions_1.logger.info(`[WeeklyBacktest] Found ${resolvedMarkets.length} resolved markets`);
        // 2. Filter to markets that need scoring
        const needsScoring = [];
        for (const market of resolvedMarkets) {
            const fullyScored = await (0, score_resolved_market_1.isMarketFullyScored)(market.region, market.marketId);
            if (!fullyScored) {
                needsScoring.push(market);
            }
        }
        health.marketsNeedingScoring = needsScoring.length;
        firebase_functions_1.logger.info(`[WeeklyBacktest] ${needsScoring.length} markets need scoring`);
        // 3. Score markets
        if (needsScoring.length > 0) {
            const result = await (0, score_resolved_market_1.scoreAllResolvedMarkets)(needsScoring);
            health.scoresWritten = result.totalScoresWritten;
            health.errors = result.errors.slice(0, 20); // Limit stored errors
            firebase_functions_1.logger.info(`[WeeklyBacktest] Scoring complete: ${result.totalScoresWritten} scores written`);
        }
        health.lastSuccess = true;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[WeeklyBacktest] Fatal error: ${error.message}`);
        health.errors.push(`Fatal: ${error.message}`);
    }
    // 4. Update health status
    health.duration = Date.now() - startTime;
    await updateHealthStatus(health);
    firebase_functions_1.logger.info(`[WeeklyBacktest] Complete in ${health.duration}ms`);
});
// ============================================================
// MANUAL TRIGGER
// ============================================================
/**
 * Manual trigger for backtest (for testing and catch-up).
 *
 * POST /manualBacktest
 * Body: { region?: string } - optional region filter
 */
exports.manualBacktest = (0, https_1.onRequest)({
    memory: '512MiB',
    timeoutSeconds: 540,
    cors: true,
}, async (req, res) => {
    var _a;
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    firebase_functions_1.logger.info('[ManualBacktest] Starting manual backtest');
    const startTime = Date.now();
    try {
        const regionFilter = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region) || req.query.region;
        // Find resolved markets
        let resolvedMarkets = await (0, resolve_market_1.findAllResolvedMarkets)();
        // Apply region filter if specified
        if (regionFilter) {
            resolvedMarkets = resolvedMarkets.filter(m => m.region === regionFilter);
            firebase_functions_1.logger.info(`[ManualBacktest] Filtered to ${resolvedMarkets.length} markets in ${regionFilter}`);
        }
        // Filter to unscored
        const needsScoring = [];
        for (const market of resolvedMarkets) {
            const fullyScored = await (0, score_resolved_market_1.isMarketFullyScored)(market.region, market.marketId);
            if (!fullyScored) {
                needsScoring.push(market);
            }
        }
        firebase_functions_1.logger.info(`[ManualBacktest] ${needsScoring.length} markets need scoring`);
        // Score
        let result = null;
        if (needsScoring.length > 0) {
            result = await (0, score_resolved_market_1.scoreAllResolvedMarkets)(needsScoring);
        }
        const duration = Date.now() - startTime;
        res.json({
            ok: true,
            marketsScanned: resolvedMarkets.length,
            marketsNeedingScoring: needsScoring.length,
            scoresWritten: (result === null || result === void 0 ? void 0 : result.totalScoresWritten) || 0,
            scoresSkipped: (result === null || result === void 0 ? void 0 : result.totalScoresSkipped) || 0,
            errors: (result === null || result === void 0 ? void 0 : result.errors.slice(0, 10)) || [],
            duration,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ManualBacktest] Error: ${error.message}`);
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});
// ============================================================
// HEALTH STATUS
// ============================================================
/**
 * Update backtest health status in Firebase.
 */
async function updateHealthStatus(health) {
    try {
        const db = admin.database();
        // Update current status
        await db.ref('system/backtest/status').set(health);
        // Append to history (keep last 30 runs)
        const historyRef = db.ref('system/backtest/history');
        await historyRef.push(Object.assign(Object.assign({}, health), { timestamp: Date.now() }));
        // Prune old history
        const historySnap = await historyRef.orderByChild('timestamp').once('value');
        const history = historySnap.val();
        if (history) {
            const keys = Object.keys(history);
            if (keys.length > 30) {
                // Delete oldest entries
                const toDelete = keys.slice(0, keys.length - 30);
                const updates = {};
                for (const key of toDelete) {
                    updates[key] = null;
                }
                await historyRef.update(updates);
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[WeeklyBacktest] Failed to update health: ${error.message}`);
    }
}
/**
 * Get backtest health status.
 */
exports.getBacktestStatus = (0, https_1.onRequest)({
    memory: '128MiB',
    timeoutSeconds: 30,
    cors: true,
}, async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const db = admin.database();
        const snapshot = await db.ref('system/backtest/status').once('value');
        const status = snapshot.val();
        if (!status) {
            res.json({
                ok: true,
                status: 'never_run',
                message: 'Backtest has never been run',
            });
            return;
        }
        res.json(Object.assign({ ok: true }, status));
    }
    catch (error) {
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});
// ============================================================
// AGGREGATION ENDPOINT
// ============================================================
/**
 * Get aggregate Brier statistics.
 *
 * This is a read-only endpoint for monitoring model performance.
 */
exports.getBrierStats = (0, https_1.onRequest)({
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true,
}, async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const db = admin.database();
        const regionFilter = req.query.region;
        // Load all Brier scores
        let path = 'brier_scores';
        if (regionFilter) {
            path = `brier_scores/${regionFilter}`;
        }
        const snapshot = await db.ref(path).once('value');
        const data = snapshot.val();
        if (!data) {
            res.json({
                ok: true,
                count: 0,
                meanBrier: null,
                message: 'No scores found',
            });
            return;
        }
        // Collect all scores
        const scores = [];
        const byRegion = {};
        const byOutcome = { yes: [], no: [] };
        // Handle region-specific or all-regions query
        const regionsData = regionFilter ? { [regionFilter]: data } : data;
        for (const [region, markets] of Object.entries(regionsData)) {
            if (!byRegion[region])
                byRegion[region] = [];
            for (const [marketId, hashes] of Object.entries(markets)) {
                for (const [hash, result] of Object.entries(hashes)) {
                    const score = result.brierScore;
                    const outcome = result.outcome;
                    if (typeof score === 'number') {
                        scores.push(score);
                        byRegion[region].push(score);
                        if (outcome === 1)
                            byOutcome.yes.push(score);
                        else if (outcome === 0)
                            byOutcome.no.push(score);
                    }
                }
            }
        }
        // Compute aggregates
        const mean = (arr) => arr.length > 0
            ? arr.reduce((a, b) => a + b, 0) / arr.length
            : null;
        res.json({
            ok: true,
            count: scores.length,
            meanBrier: mean(scores),
            byRegion: Object.fromEntries(Object.entries(byRegion).map(([r, s]) => [r, { count: s.length, mean: mean(s) }])),
            byOutcome: {
                yes: { count: byOutcome.yes.length, mean: mean(byOutcome.yes) },
                no: { count: byOutcome.no.length, mean: mean(byOutcome.no) },
            },
        });
    }
    catch (error) {
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});
//# sourceMappingURL=scheduled-backtest.js.map