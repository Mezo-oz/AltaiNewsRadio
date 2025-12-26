"use strict";
/**
 * Resolution Ingestion (V1.1)
 *
 * Core function that:
 * 1. Validates market exists and is not already resolved
 * 2. Creates deterministic resolutionId
 * 3. Creates RunContext for this resolution
 * 4. Reads current probability from market
 * 5. Writes ResolutionEvent to /resolutions/{id}
 * 6. Writes resolution snapshot via snapshotWriterV1
 * 7. Updates market status
 *
 * INVARIANTS:
 * - Append-only writes
 * - Idempotent (duplicate resolution = no-op)
 * - Does NOT mutate beliefs
 */
var _a, _b;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestResolution = ingestResolution;
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const snapshottingV1_1 = require("../../snapshottingV1");
const runContext_1 = require("../../snapshottingV1/runContext");
const flag_1 = require("../../snapshottingV1/flag");
const types_1 = require("./types");
// System version for audit trail
const SYSTEM_VERSION = (_b = (_a = process.env.AIE_VERSION) !== null && _a !== void 0 ? _a : process.env.GIT_SHA) !== null && _b !== void 0 ? _b : "dev";
/**
 * Ingest a market resolution
 *
 * This is the ONLY place where resolutions should be recorded.
 */
async function ingestResolution(params) {
    var _a, _b, _c;
    const db = (0, utils_1.getDb)();
    const { marketId, region, outcome, resolvedAt, source, sourceUrl, sourceRaw, resolvedBy, } = params;
    // ════════════════════════════════════════════════════════════
    // 1. VALIDATE MARKET EXISTS
    // ════════════════════════════════════════════════════════════
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once("value");
    if (!marketSnap.exists()) {
        firebase_functions_1.logger.warn(`[Resolution] Market not found: ${region}/${marketId}`);
        return { success: false, reason: "market_not_found" };
    }
    const market = marketSnap.val();
    // ════════════════════════════════════════════════════════════
    // 2. CHECK IF ALREADY RESOLVED
    // ════════════════════════════════════════════════════════════
    // Check both new status.state and legacy resolved field
    const isAlreadyResolved = ((_a = market.status) === null || _a === void 0 ? void 0 : _a.state) === "RESOLVED" ||
        ((_b = market.status) === null || _b === void 0 ? void 0 : _b.state) === "VOID" ||
        market.resolved === true;
    if (isAlreadyResolved) {
        firebase_functions_1.logger.info(`[Resolution] Market already resolved: ${marketId}`);
        return {
            success: true,
            reason: "already_resolved",
            alreadyResolved: true,
            resolutionId: (_c = market.status) === null || _c === void 0 ? void 0 : _c.resolutionId
        };
    }
    // ════════════════════════════════════════════════════════════
    // 3. GENERATE DETERMINISTIC RESOLUTION ID
    // ════════════════════════════════════════════════════════════
    const resolutionId = (0, types_1.computeResolutionId)(marketId, outcome, resolvedAt);
    // Check if this exact resolution already exists (idempotency)
    const existingSnap = await db.ref(`resolutions/${resolutionId}`).once("value");
    if (existingSnap.exists()) {
        firebase_functions_1.logger.info(`[Resolution] Resolution already ingested: ${resolutionId}`);
        return { success: true, resolutionId, reason: "already_ingested" };
    }
    // ════════════════════════════════════════════════════════════
    // 4. CREATE RUN CONTEXT
    // ════════════════════════════════════════════════════════════
    const runContext = (0, runContext_1.buildRunContextV1)({
        runType: "RESOLUTION", // Not RESOLUTION_INGEST
        region,
        systemVersion: SYSTEM_VERSION,
        gates: {
            passed: true, // Resolution is authoritative, gates don't apply
            killSwitch: { passed: true },
            temporalCoverage: { passed: true },
            canonicalCompleteness: { passed: true },
            ingestionHealth: { passed: true },
            duplicateEcho: { passed: true },
            gateEngineVersion: "1.0.0"
        }
    });
    if (flag_1.ENABLE_PROBABILITY_SNAPSHOT_V1) {
        await snapshottingV1_1.snapshotWriterV1.writeRunContext(runContext);
    }
    // ════════════════════════════════════════════════════════════
    // 5. READ CURRENT BELIEF PROBABILITY (authoritative)
    // ════════════════════════════════════════════════════════════
    // CRITICAL: Read from probability field directly, NOT from outcomes
    // outcomes[].price = market price (Polymarket)
    // probability = AIE belief (what we're snapshotting)
    const probSnap = await db
        .ref(`polymarketMarkets/${region}/${marketId}/probability`)
        .once("value");
    const probabilityNormalized = typeof probSnap.val() === "number"
        ? probSnap.val()
        : 50; // Fallback only if no belief exists
    const now = new Date().toISOString();
    // ════════════════════════════════════════════════════════════
    // 6. WRITE RESOLUTION EVENT
    // ════════════════════════════════════════════════════════════
    const event = Object.assign(Object.assign(Object.assign(Object.assign({ resolutionId,
        marketId,
        region,
        outcome, outcomeNumeric: (0, types_1.outcomeToNumeric)(outcome), resolvedAt, ingestedAt: now, effectiveAt: resolvedAt, source, systemVersion: SYSTEM_VERSION, runContextId: runContext.runContextId }, (sourceUrl ? { sourceUrl } : {})), (sourceRaw ? { sourceRaw } : {})), (resolvedBy ? { resolvedBy } : {})), (outcome === "VOID" ? { voidReason: "market_voided" } : {}));
    await db.ref(`resolutions/${resolutionId}`).set(event);
    firebase_functions_1.logger.info(`[Resolution] Created resolution: ${resolutionId} (${outcome})`);
    // ════════════════════════════════════════════════════════════
    // 7. WRITE RESOLUTION SNAPSHOT (if not VOID)
    // ════════════════════════════════════════════════════════════
    if (outcome !== "VOID" && flag_1.ENABLE_PROBABILITY_SNAPSHOT_V1) {
        await snapshottingV1_1.snapshotWriterV1.writeResolution({
            marketId,
            region,
            probabilityAtResolution: probabilityNormalized,
            effectiveAt: resolvedAt,
            evidence: {
                packetIds: [],
                indicatorIds: [],
                resolutionIds: [resolutionId]
            },
            runContextId: runContext.runContextId,
            systemVersion: SYSTEM_VERSION,
            learningMode: "OFF",
            mlMode: "OFF",
            reason: `resolution_${source}`
        });
        firebase_functions_1.logger.info(`[Resolution] Created resolution snapshot for ${marketId}`);
    }
    // ════════════════════════════════════════════════════════════
    // 8. UPDATE MARKET STATUS (dual-write for compatibility)
    // ════════════════════════════════════════════════════════════
    // NOTE: We do NOT set active=false or tracked=false here
    // That's operational config, not resolution state
    const marketUpdate = Object.assign(Object.assign({ 
        // Canonical status block
        status: Object.assign(Object.assign({ state: outcome === "VOID" ? "VOID" : "RESOLVED", resolvedAt: resolvedAt, // Ground-truth resolution time, NOT ingestion time
            resolutionId }, (outcome !== "VOID" && { outcome })), (outcome === "VOID" && { voidReason: "market_voided" })), 
        // Timestamp
        lastUpdated: now, 
        // Legacy fields (deprecated but maintained for UI compatibility)
        resolved: true }, (outcome !== "VOID" && { resolution: outcome })), { resolvedAt: Date.parse(resolvedAt) // Legacy uses milliseconds
     });
    await db.ref(`polymarketMarkets/${region}/${marketId}`).update(marketUpdate);
    firebase_functions_1.logger.info(`[Resolution] Updated market status: ${region}/${marketId}`);
    // ════════════════════════════════════════════════════════════
    // 9. LEGACY: STORE IN RESOLVED_MARKETS (deprecated, remove in V2)
    // ════════════════════════════════════════════════════════════
    // WARNING: This is legacy entropy. The canonical source is /resolutions/{id}.
    // Only kept for existing consumers that haven't migrated.
    // TODO: Remove this write once all consumers read from /resolutions/
    await db.ref(`resolved_markets/${marketId}`).set(Object.assign(Object.assign({}, market), { resolved: true, resolution: outcome, resolvedAt: Date.parse(resolvedAt), resolutionId,
        region,
        source, _deprecated: true, _canonicalPath: `/resolutions/${resolutionId}` }));
    return { success: true, resolutionId };
}
//# sourceMappingURL=ingestResolution.js.map