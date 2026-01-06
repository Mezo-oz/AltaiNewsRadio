"use strict";
/**
 * SCHEDULER CURSOR
 *
 * FIX #6: Persistent cursor for cost ceiling.
 * Manages state across scheduler runs.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMaxMarketsPerRun = getMaxMarketsPerRun;
exports.getCursor = getCursor;
exports.saveCursor = saveCursor;
exports.resetCursor = resetCursor;
exports.getActiveMarkets = getActiveMarkets;
exports.getNextBatch = getNextBatch;
exports.getSchedulerProgress = getSchedulerProgress;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const config_1 = require("../core/config");
// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════
const DEFAULT_MAX_MARKETS_PER_RUN = 20;
async function getMaxMarketsPerRun() {
    var _a;
    try {
        const config = await (0, config_1.getConfig)();
        return (_a = config.maxMarketsPerRun) !== null && _a !== void 0 ? _a : DEFAULT_MAX_MARKETS_PER_RUN;
    }
    catch (_b) {
        return DEFAULT_MAX_MARKETS_PER_RUN;
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// CURSOR MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════════
async function getCursor() {
    const db = (0, utils_1.getDb)();
    try {
        const snap = await db.ref('assessment_scheduler_cursor').once('value');
        return snap.exists() ? snap.val() : null;
    }
    catch (_a) {
        return null;
    }
}
async function saveCursor(cursor) {
    const db = (0, utils_1.getDb)();
    await db.ref('assessment_scheduler_cursor').set(cursor);
}
async function resetCursor() {
    const db = (0, utils_1.getDb)();
    await db.ref('assessment_scheduler_cursor').remove();
}
// ═══════════════════════════════════════════════════════════════════════════════
// MARKET LOADER
// ═══════════════════════════════════════════════════════════════════════════════
async function getActiveMarkets() {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref('markets')
            .orderByChild('active')
            .equalTo(true)
            .once('value');
        if (!snapshot.exists())
            return [];
        const markets = [];
        snapshot.forEach((child) => {
            markets.push(Object.assign({ marketId: child.key }, child.val()));
        });
        // Sort by marketId for deterministic cursor-based pagination
        markets.sort((a, b) => a.marketId.localeCompare(b.marketId));
        return markets;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Scheduler] Failed to load markets: ${error.message}`);
        return [];
    }
}
/**
 * Get next batch of markets starting from cursor.
 */
async function getNextBatch(allMarkets, cursor, maxPerRun) {
    if (!cursor) {
        // Start from beginning
        return {
            markets: allMarkets.slice(0, maxPerRun),
            isNewCycle: true
        };
    }
    // Find position after cursor
    const cursorIndex = allMarkets.findIndex(m => m.marketId === cursor.lastMarketId);
    if (cursorIndex === -1 || cursorIndex >= allMarkets.length - 1) {
        // Cursor not found or at end - start new cycle
        return {
            markets: allMarkets.slice(0, maxPerRun),
            isNewCycle: true
        };
    }
    // Continue from cursor position
    const startIndex = cursorIndex + 1;
    return {
        markets: allMarkets.slice(startIndex, startIndex + maxPerRun),
        isNewCycle: false
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// STATUS
// ═══════════════════════════════════════════════════════════════════════════════
async function getSchedulerProgress() {
    const cursor = await getCursor();
    const allMarkets = await getActiveMarkets();
    const maxPerRun = await getMaxMarketsPerRun();
    let progress = 0;
    if (cursor && allMarkets.length > 0) {
        const cursorIndex = allMarkets.findIndex(m => m.marketId === cursor.lastMarketId);
        progress = cursorIndex >= 0 ? Math.round((cursorIndex + 1) / allMarkets.length * 100) : 0;
    }
    return {
        cursor,
        totalMarkets: allMarkets.length,
        maxMarketsPerRun: maxPerRun,
        cycleProgress: `${progress}%`,
        estimatedCycleRuns: Math.ceil(allMarkets.length / maxPerRun)
    };
}
//# sourceMappingURL=scheduler-cursor.js.map