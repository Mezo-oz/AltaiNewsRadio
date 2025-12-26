"use strict";
/**
 * Polymarket Resolution Poller (V1.1)
 *
 * Scheduled job that polls Polymarket API for newly resolved markets.
 * Runs every 30 minutes.
 *
 * This replaces the resolution logic in the old resolutions.ts module.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMarketManual = exports.pollResolutionsManual = exports.scheduledResolutionPoll = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const types_1 = require("../../types");
const ingestResolution_1 = require("./ingestResolution");
async function fetchMarketFromPolymarket(marketId) {
    const axios = (0, utils_1.getAxios)();
    try {
        const response = await axios.get(`https://clob.polymarket.com/markets/${marketId}`, {
            timeout: 10000,
            validateStatus: () => true
        });
        if (response.status === 200 && response.data) {
            return response.data;
        }
        return null;
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[ResolutionPoll] Failed to fetch market ${marketId}:`, error);
        return null;
    }
}
function parseOutcome(apiMarket) {
    // Check various fields Polymarket might use
    const resolution = apiMarket.resolution || apiMarket.outcome;
    if (!resolution)
        return null;
    const upper = String(resolution).toUpperCase();
    if (upper === "YES" || upper === "1" || upper === "TRUE")
        return "YES";
    if (upper === "NO" || upper === "0" || upper === "FALSE")
        return "NO";
    if (upper === "VOID" || upper === "CANCELLED" || upper === "CANCELED")
        return "VOID";
    return null;
}
// ============================================================
// POLL LOGIC
// ============================================================
async function pollRegionForResolutions(region) {
    var _a, _b;
    const db = (0, utils_1.getDb)();
    let checked = 0;
    let resolved = 0;
    let errors = 0;
    try {
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once("value");
        const markets = marketsSnap.val() || {};
        for (const [marketId, market] of Object.entries(markets)) {
            // Skip already resolved (check both new and legacy fields)
            if (((_a = market.status) === null || _a === void 0 ? void 0 : _a.state) === "RESOLVED" ||
                ((_b = market.status) === null || _b === void 0 ? void 0 : _b.state) === "VOID" ||
                market.resolved === true) {
                continue;
            }
            // Skip inactive markets
            if (market.active === false) {
                continue;
            }
            checked++;
            try {
                // Fetch current status from Polymarket
                const apiMarket = await fetchMarketFromPolymarket(market.id || marketId);
                if (!apiMarket)
                    continue;
                // Check if resolved
                if (apiMarket.closed || apiMarket.resolved) {
                    const outcome = parseOutcome(apiMarket);
                    if (outcome) {
                        const result = await (0, ingestResolution_1.ingestResolution)({
                            marketId,
                            region,
                            outcome,
                            resolvedAt: new Date().toISOString(),
                            source: "polymarket",
                            sourceUrl: `https://polymarket.com/event/${apiMarket.slug || marketId}`,
                            sourceRaw: apiMarket
                        });
                        if (result.success && !result.alreadyResolved) {
                            resolved++;
                            firebase_functions_1.logger.info(`[ResolutionPoll] Resolved ${marketId} → ${outcome}`);
                        }
                    }
                }
            }
            catch (error) {
                firebase_functions_1.logger.error(`[ResolutionPoll] Error checking market ${marketId}:`, error);
                errors++;
            }
            // Rate limiting: small delay between API calls
            await new Promise(resolve => setTimeout(resolve, 200));
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ResolutionPoll] Error polling region ${region}:`, error);
        errors++;
    }
    return { checked, resolved, errors };
}
async function pollAllRegionsForResolutions() {
    let totalChecked = 0;
    let totalResolved = 0;
    let totalErrors = 0;
    const byRegion = {};
    for (const region of types_1.REGIONS) {
        if (region === "global")
            continue;
        const result = await pollRegionForResolutions(region);
        byRegion[region] = result;
        totalChecked += result.checked;
        totalResolved += result.resolved;
        totalErrors += result.errors;
    }
    return { totalChecked, totalResolved, totalErrors, byRegion };
}
// ============================================================
// SCHEDULED FUNCTION
// ============================================================
/**
 * Scheduled resolution poll - runs every 30 minutes
 */
exports.scheduledResolutionPoll = (0, scheduler_1.onSchedule)({
    schedule: "*/30 * * * *", // Every 30 minutes
    memory: "512MiB",
    timeoutSeconds: 300,
    retryCount: 1
}, async () => {
    firebase_functions_1.logger.info("[ResolutionPoll] Starting scheduled resolution poll");
    const result = await pollAllRegionsForResolutions();
    firebase_functions_1.logger.info(`[ResolutionPoll] Complete: ${result.totalChecked} checked, ${result.totalResolved} resolved, ${result.totalErrors} errors`);
    // Record poll status
    const db = (0, utils_1.getDb)();
    await db.ref("system/lastResolutionPoll").set(Object.assign({ timestamp: Date.now() }, result));
});
// ============================================================
// MANUAL TRIGGER
// ============================================================
/**
 * Manual trigger for resolution poll (admin only)
 */
exports.pollResolutionsManual = (0, https_1.onRequest)({
    cors: true,
    memory: "512MiB",
    timeoutSeconds: 300
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
    }
    try {
        firebase_functions_1.logger.info("[ResolutionPoll] Manual poll triggered by admin");
        const result = await pollAllRegionsForResolutions();
        res.json(Object.assign({ ok: true }, result));
    }
    catch (error) {
        firebase_functions_1.logger.error("[ResolutionPoll] Manual poll error:", error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// SINGLE MARKET RESOLUTION (ADMIN)
// ============================================================
const ADMIN_KEY = process.env.RESOLUTION_ADMIN_KEY || "local-dev";
exports.resolveMarketManual = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    // ===============================
    // 🔒 SIMPLE OPERATOR AUTH (V1)
    // ===============================
    const providedKey = req.headers["x-admin-key"] ||
        ((_a = req.headers["authorization"]) === null || _a === void 0 ? void 0 : _a.replace("Bearer ", ""));
    if (providedKey !== ADMIN_KEY) {
        res.status(401).json({ error: "Unauthorized (admin key required)" });
        return;
    }
    const { marketId, region, outcome, resolvedAt } = req.body || {};
    if (!marketId || !region || !outcome) {
        res.status(400).json({
            error: "marketId, region, outcome required",
        });
        return;
    }
    if (!["YES", "NO", "VOID"].includes(outcome)) {
        res.status(400).json({
            error: "outcome must be YES | NO | VOID",
        });
        return;
    }
    try {
        const result = await (0, ingestResolution_1.ingestResolution)({
            marketId,
            region,
            outcome,
            resolvedAt: resolvedAt || new Date().toISOString(),
            source: "manual",
        });
        res.json(Object.assign({ ok: true }, result));
    }
    catch (err) {
        firebase_functions_1.logger.error("[resolveMarketManual]", err);
        res.status(500).json({
            error: err.message,
        });
    }
});
//# sourceMappingURL=pollPolymarketResolutions.js.map