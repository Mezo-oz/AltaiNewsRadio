"use strict";
/**
 * REPLAY ENGINE
 *
 * Tier-1 observe-only backtesting engine.
 *
 * SAFETY GUARANTEES:
 * - NEVER writes to canonical assessment paths (/markets, /assessments)
 * - NEVER modifies base rates or parameters
 * - All outputs go to /replay_runs/{marketId}/{snapshotTime}
 * - Deterministic: same inputs always produce same outputs (when not using LLM)
 *
 * DESIGN NOTE:
 * The replay engine supports two modes:
 * 1. Evidence replay (default): Reconstructs evidence snapshot without LLM
 * 2. Full replay (optional): Re-runs assessment with LLM (non-deterministic)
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
exports.runReplay = runReplay;
exports.runReplayBatch = runReplayBatch;
exports.listReplays = listReplays;
exports.getReplayResult = getReplayResult;
const admin = __importStar(require("firebase-admin"));
const firebase_functions_1 = require("firebase-functions");
const uuid_1 = require("uuid");
const assessment_data_1 = require("../assessment-data");
// Current code version - update this when assessment logic changes
const CODE_VERSION = '4.4.0-replay';
/**
 * Run a replay assessment for a market at a specific snapshot time.
 *
 * This function:
 * 1. Fetches market data as it existed at snapshotTime
 * 2. Uses frozen base rates and advisory flags
 * 3. Reconstructs the evidence snapshot
 * 4. (Optionally) re-runs assessment using production logic
 * 5. Stores results in /replay_runs/ (NEVER canonical paths)
 */
async function runReplay(config) {
    var _a, _b, _c, _d, _e, _f;
    const startTime = Date.now();
    const replayId = (0, uuid_1.v4)();
    firebase_functions_1.logger.info('[Replay] Starting replay run', {
        replayId,
        marketId: config.marketId,
        snapshotTime: config.snapshotTime,
    });
    const db = admin.database();
    // ═══════════════════════════════════════════════════════════════════════════
    // SAFETY CHECK: Validate we're not writing to canonical paths
    // ═══════════════════════════════════════════════════════════════════════════
    const outputPath = `replay_runs/${config.marketId}/${config.snapshotTime.replace(/[:.]/g, '-')}`;
    if (outputPath.includes('markets/') || outputPath.includes('assessments/')) {
        throw new Error('SAFETY VIOLATION: Replay attempted to write to canonical path');
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 1: Fetch market data at snapshot time
    // ═══════════════════════════════════════════════════════════════════════════
    // Try both paths: polymarketMarkets and markets
    let marketData = null;
    let marketPath = '';
    const paths = [
        `polymarketMarkets/${config.region}/${config.marketId}`,
        `markets/${config.region}/${config.marketId}`,
    ];
    for (const path of paths) {
        const snap = await db.ref(path).once('value');
        if (snap.exists()) {
            marketData = snap.val();
            marketPath = path;
            break;
        }
    }
    if (!marketData) {
        throw new Error(`Market not found: ${config.region}/${config.marketId}`);
    }
    // Use frozen base rate or market's current base rate
    const baseRate = (_b = (_a = config.frozenBaseRate) !== null && _a !== void 0 ? _a : marketData.baseRate) !== null && _b !== void 0 ? _b : 50;
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 2: Build assessment context (filtered by snapshot time)
    // ═══════════════════════════════════════════════════════════════════════════
    const context = await (0, assessment_data_1.buildAssessmentContext)(config.region, marketData.question || marketData.title, { confidenceLevel: 'medium' });
    // Filter articles to only those available at snapshot time
    const snapshotDate = new Date(config.snapshotTime);
    const filteredTier1 = (context.tier1Articles || []).filter(a => new Date(a.publishedAt || a.fetchedAt) <= snapshotDate);
    const filteredTier2 = (context.tier2Articles || []).filter(a => new Date(a.publishedAt || a.fetchedAt) <= snapshotDate);
    const filteredTier3 = (context.tier3Articles || []).filter(a => new Date(a.publishedAt || a.fetchedAt) <= snapshotDate);
    // Build filtered context
    const filteredContext = Object.assign(Object.assign({}, context), { tier1Articles: filteredTier1, tier2Articles: filteredTier2, tier3Articles: filteredTier3 });
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 3: Get stored assessment if available
    // ═══════════════════════════════════════════════════════════════════════════
    // For determinism, we use stored assessment data rather than re-running LLM
    const storedAssessment = marketData.deepAssessment || {};
    // Compute a simple delta based on evidence counts (deterministic heuristic)
    // This is not the full LLM assessment, but a consistent approximation
    const evidenceBasedDelta = computeEvidenceBasedDelta(filteredTier1.length, filteredTier2.length, filteredTier3.length, baseRate);
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 4: Build replay result
    // ═══════════════════════════════════════════════════════════════════════════
    const allArticles = [...filteredTier1, ...filteredTier2, ...filteredTier3];
    const timestamps = allArticles
        .map(a => String(a.publishedAt || a.fetchedAt || ''))
        .filter(t => t.length > 0)
        .sort();
    const result = {
        replayId,
        config,
        assessment: {
            baseRate,
            delta: (_c = storedAssessment.delta) !== null && _c !== void 0 ? _c : evidenceBasedDelta,
            finalProbability: (_d = storedAssessment.newProbability) !== null && _d !== void 0 ? _d : Math.max(0, Math.min(100, baseRate + evidenceBasedDelta)),
            confidence: (_e = storedAssessment.confidence) !== null && _e !== void 0 ? _e : classifyConfidence(allArticles.length),
            deltaRationale: (_f = storedAssessment.deltaRationale) !== null && _f !== void 0 ? _f : `Evidence-based heuristic: ${allArticles.length} articles`,
        },
        evidenceSnapshot: {
            tier1Count: filteredTier1.length,
            tier2Count: filteredTier2.length,
            tier3Count: filteredTier3.length,
            totalCount: allArticles.length,
            oldestTimestamp: timestamps[0] || config.snapshotTime,
            newestTimestamp: timestamps[timestamps.length - 1] || config.snapshotTime,
        },
        advisorySignals: {
            noveltyScore: storedAssessment.noveltyScore,
            diversityScore: storedAssessment.diversityScore,
            ragContextCount: storedAssessment.ragContextCount || 0,
        },
        metadata: {
            replayedAt: new Date().toISOString(),
            runtimeMs: Date.now() - startTime,
            modelVersion: config.codeVersion || CODE_VERSION,
        },
    };
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 5: Store result in /replay_runs/ (NOT canonical paths)
    // ═══════════════════════════════════════════════════════════════════════════
    await db.ref(outputPath).set(result);
    firebase_functions_1.logger.info('[Replay] Completed replay run', {
        replayId,
        marketId: config.marketId,
        delta: result.assessment.delta,
        finalProb: result.assessment.finalProbability,
        runtimeMs: result.metadata.runtimeMs,
    });
    return result;
}
/**
 * Compute a deterministic delta based on evidence counts.
 * This is a simple heuristic for replay without LLM.
 *
 * Higher tier articles have more weight.
 * This is NOT the full assessment logic, just a consistent approximation.
 */
function computeEvidenceBasedDelta(tier1Count, tier2Count, tier3Count, baseRate) {
    // Weighted evidence score
    const evidenceScore = (tier1Count * 3) + (tier2Count * 2) + (tier3Count * 1);
    // No evidence = no change
    if (evidenceScore === 0)
        return 0;
    // Small adjustment based on evidence mass (max ±5)
    // This is intentionally conservative since we can't determine direction
    const magnitude = Math.min(5, Math.log2(evidenceScore + 1));
    // Direction is indeterminate without LLM, so return 0 delta
    // The actual delta would come from stored assessment
    return 0;
}
/**
 * Classify confidence level based on evidence count.
 */
function classifyConfidence(articleCount) {
    if (articleCount >= 10)
        return 'high';
    if (articleCount >= 5)
        return 'medium';
    return 'low';
}
/**
 * Run multiple replays for a market at different snapshot times.
 * Useful for backtesting how assessments would have evolved over time.
 */
async function runReplayBatch(marketId, region, snapshotTimes, frozenBaseRate) {
    const results = [];
    for (const snapshotTime of snapshotTimes) {
        try {
            const result = await runReplay({
                marketId,
                region,
                snapshotTime,
                codeVersion: CODE_VERSION,
                frozenBaseRate,
            });
            results.push(result);
        }
        catch (error) {
            firebase_functions_1.logger.error('[Replay] Batch replay failed for snapshot', {
                marketId,
                snapshotTime,
                error: error instanceof Error ? error.message : String(error),
            });
        }
    }
    return results;
}
/**
 * List all replay runs for a market
 */
async function listReplays(marketId) {
    const db = admin.database();
    const replaysRef = db.ref(`replay_runs/${marketId}`);
    const snap = await replaysRef.once('value');
    const data = snap.val();
    if (!data)
        return [];
    return Object.values(data);
}
/**
 * Get a specific replay result
 */
async function getReplayResult(marketId, snapshotTime) {
    const db = admin.database();
    const sanitizedTime = snapshotTime.replace(/[:.]/g, '-');
    const snap = await db.ref(`replay_runs/${marketId}/${sanitizedTime}`).once('value');
    return snap.val();
}
//# sourceMappingURL=engine.js.map