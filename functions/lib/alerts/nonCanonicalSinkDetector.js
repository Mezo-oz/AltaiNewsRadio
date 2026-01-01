"use strict";
/**
 * Non-Canonical Sink Detector (MEMORY-SAFE v4.2 — DELTA-BASED ALERTS)
 *
 * CRITICAL: This version uses ZERO snap.val() calls on large trees.
 * All iteration is streaming via snap.forEach() and snap.numChildren().
 *
 * v4.2 CHANGES:
 * - Delta-based alerting (only alert on NEW violations)
 * - Severity thresholds (WARNING vs CRITICAL)
 * - 30-minute window for "recent" (not 24h)
 * - Clear separation of recent vs legacy/sampled data in messages
 *
 * Allowed paths ONLY:
 * - osint_packets/telegram (bad sink)
 * - osint_packets/{region}/packets (nested bad sink)
 *
 * FORBIDDEN:
 * - osint_packets/{region} directly (contains mixed nodes, will OOM)
 * - snap.val() anywhere on large trees
 * - Object.keys(), JSON.stringify, spread operators
 *
 * @version 4.2.0 - Delta-based alerts + severity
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
exports.migrationStatus = exports.checkBadSinks = exports.nonCanonicalSinkDetector = exports.injectBadSinkTest = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const discord_1 = require("./discord");
const admin = __importStar(require("firebase-admin"));
if (!admin.apps.length) {
    admin.initializeApp();
}
exports.injectBadSinkTest = (0, https_1.onRequest)(async (_req, res) => {
    const ts = Date.now();
    // Write to global/packets which only has 21 records (guaranteed in sample)
    const key = `zzz-test-${ts}`;
    await admin.database()
        .ref(`osint_packets/global/packets/${key}`)
        .set({
        ts,
        source: "test",
        injected: true
    });
    res.json({ ok: true, ts, key, path: `osint_packets/global/packets/${key}` });
});
// ════════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ════════════════════════════════════════════════════════════════════════════════
const REGIONS_TO_CHECK = [
    'ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'syria', 'lebanon',
    'china', 'taiwan', 'global'
];
const MAX_SAMPLE_SIZE = 200;
const RECENT_WINDOW_MS = 30 * 60 * 1000; // 30 minutes (not 24h!)
// ════════════════════════════════════════════════════════════════════════════════
// ALERT STATE PERSISTENCE (Delta-Based)
// ════════════════════════════════════════════════════════════════════════════════
const ALERT_STATE_PATH = 'system/sinkDetector/alertState';
async function loadAlertState() {
    const db = (0, utils_1.getDb)();
    try {
        const snap = await db.ref(ALERT_STATE_PATH).once('value');
        const state = snap.val();
        if (state && typeof state.lastAlertedRecentBad === 'number') {
            return state;
        }
    }
    catch (_a) {
        // Ignore errors
    }
    return { lastAlertedRecentBad: 0, lastAlertTimestamp: 0 };
}
async function saveAlertState(state) {
    const db = (0, utils_1.getDb)();
    try {
        await db.ref(ALERT_STATE_PATH).set(state);
    }
    catch (error) {
        firebase_functions_1.logger.warn('[SinkDetector] Failed to save alert state:', error.message);
    }
}
/**
 * Determine alert severity based on delta and recent counts
 *
 * - currentRecentBad === 0 → no alert
 * - delta <= 0 → no alert (no NEW violations)
 * - telegramRecent > 0 → always CRITICAL
 * - delta > 2 → CRITICAL
 * - delta > 0 && currentRecentBad <= 2 → WARNING
 */
function determineSeverity(currentRecentBad, delta, telegramRecent) {
    // No recent violations → no alert
    if (currentRecentBad === 0) {
        return 'none';
    }
    // No NEW violations since last check → no alert
    if (delta <= 0) {
        return 'none';
    }
    // Telegram violations are always critical (source used as country = broken)
    if (telegramRecent > 0) {
        return 'critical';
    }
    // Many new violations → critical
    if (delta > 2) {
        return 'critical';
    }
    // Few new violations → warning
    return 'warning';
}
// ════════════════════════════════════════════════════════════════════════════════
// STREAMING HELPERS — ZERO snap.val()
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Extract timestamp from a child snapshot WITHOUT calling .val() on parent
 * Only calls .val() on the individual child being processed (safe — one record)
 */
function getTimestampFromChild(childSnap) {
    var _a, _b, _c, _d;
    // Safe: we're only materializing ONE child at a time, not the entire tree
    const data = childSnap.val();
    if (!data || typeof data !== 'object')
        return 0;
    return (_d = (_c = (_b = (_a = data.ts) !== null && _a !== void 0 ? _a : data.timestamp) !== null && _b !== void 0 ? _b : data.ingestedAt) !== null && _c !== void 0 ? _c : data.fetchedAt) !== null && _d !== void 0 ? _d : 0;
}
/**
 * Check osint_packets/telegram (source used as country — always bad)
 * STREAMING: Uses forEach, never materializes entire snapshot
 */
async function checkTelegramBadSink() {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const cutoff = now - RECENT_WINDOW_MS;
    const result = {
        sampledCount: 0,
        recentCount: 0,
        sampleIds: []
    };
    try {
        const snap = await db.ref('osint_packets/telegram')
            .orderByKey()
            .limitToLast(MAX_SAMPLE_SIZE)
            .once('value');
        if (!snap.exists()) {
            return result;
        }
        // STREAMING: forEach iterates without loading entire tree
        snap.forEach((child) => {
            result.sampledCount++;
            const ts = getTimestampFromChild(child);
            if (ts > cutoff) {
                result.recentCount++;
                if (result.sampleIds.length < 5) {
                    result.sampleIds.push(child.key);
                }
            }
            return false; // continue iteration
        });
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[SinkDetector] Error checking telegram: ${error.message}`);
    }
    return result;
}
/**
 * Check osint_packets/{region}/packets (nested path — legacy bad sink)
 * STREAMING: Uses forEach, never materializes entire snapshot
 *
 * NOTE: We do NOT read osint_packets/{region} directly — only the /packets subtree
 */
async function checkNestedPackets(region) {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const cutoff = now - RECENT_WINDOW_MS;
    const result = {
        sampledCount: 0,
        recentCount: 0,
        sampleIds: []
    };
    try {
        // ONLY read the /packets subtree — NEVER the parent
        const snap = await db.ref(`osint_packets/${region}/packets`)
            .orderByKey()
            .limitToLast(MAX_SAMPLE_SIZE)
            .once('value');
        if (!snap.exists()) {
            return result;
        }
        // STREAMING: forEach iterates without loading entire tree
        snap.forEach((child) => {
            result.sampledCount++;
            const ts = getTimestampFromChild(child);
            if (ts > cutoff) {
                result.recentCount++;
                if (result.sampleIds.length < 3) {
                    result.sampleIds.push(child.key);
                }
            }
            return false; // continue iteration
        });
    }
    catch (error) {
        // Path doesn't exist — that's fine
        firebase_functions_1.logger.debug(`[SinkDetector] No nested packets in ${region}`);
    }
    return result;
}
/**
 * Run full bad sink detection
 * STREAMING: All reads use forEach, zero snap.val() on large trees
 */
async function detectBadSinksStreaming() {
    // Check telegram bad sink
    const telegram = await checkTelegramBadSink();
    // Check nested /packets paths for all regions
    const nestedByRegion = {};
    // Process regions in parallel
    const nestedPromises = REGIONS_TO_CHECK.map(async (region) => {
        const result = await checkNestedPackets(region);
        return { region, result };
    });
    const nestedResults = await Promise.all(nestedPromises);
    for (const { region, result } of nestedResults) {
        if (result.sampledCount > 0) {
            nestedByRegion[region] = result;
        }
    }
    // Aggregate totals (simple addition, no JSON)
    let totalBadSampled = telegram.sampledCount;
    let totalRecentBad = telegram.recentCount;
    for (const region of REGIONS_TO_CHECK) {
        const nested = nestedByRegion[region];
        if (nested) {
            totalBadSampled += nested.sampledCount;
            totalRecentBad += nested.recentCount;
        }
    }
    return {
        telegram,
        nestedByRegion,
        totalBadSampled,
        totalRecentBad,
        hasRecentWrites: totalRecentBad > 0
    };
}
// ════════════════════════════════════════════════════════════════════════════════
// DISCORD ALERT FORMATTING
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Format alert message with clear separation of recent vs legacy data
 */
function formatAlertMessage(result, delta, severity) {
    const emoji = severity === 'critical' ? '🚨' : '⚠️';
    const severityLabel = severity === 'critical' ? 'CRITICAL' : 'WARNING';
    const lines = [
        `${emoji} **Non-Canonical Sink Alert — ${severityLabel}**`,
        '',
        `**New violations since last check:** +${delta}`,
        `**Recent bad writes (last 30 min):** ${result.totalRecentBad}`,
        ''
    ];
    // Recent violations (actionable)
    const recentPaths = [];
    if (result.telegram.recentCount > 0) {
        recentPaths.push(`• \`osint_packets/telegram\`: ${result.telegram.recentCount}`);
    }
    for (const region of REGIONS_TO_CHECK) {
        const nested = result.nestedByRegion[region];
        if (nested && nested.recentCount > 0) {
            recentPaths.push(`• \`osint_packets/${region}/packets\`: ${nested.recentCount}`);
        }
    }
    if (recentPaths.length > 0) {
        lines.push('**Recent violations:**');
        lines.push(...recentPaths);
        lines.push('');
    }
    // Legacy paths (informational only, capped at 5)
    const legacyPaths = [];
    if (result.telegram.sampledCount > 0 && result.telegram.recentCount === 0) {
        legacyPaths.push(`• \`osint_packets/telegram\``);
    }
    for (const region of REGIONS_TO_CHECK) {
        const nested = result.nestedByRegion[region];
        if (nested && nested.sampledCount > 0 && nested.recentCount === 0) {
            if (legacyPaths.length < 5) {
                legacyPaths.push(`• \`osint_packets/${region}/packets\``);
            }
        }
    }
    if (legacyPaths.length > 0) {
        lines.push('**Legacy paths detected (sampled only, not recent):**');
        lines.push(...legacyPaths.slice(0, 5));
        if (legacyPaths.length > 5) {
            lines.push(`• ... and ${legacyPaths.length - 5} more`);
        }
        lines.push('');
    }
    lines.push('**Action:** Investigate recent deploys for path regressions');
    return lines.join('\n');
}
// ════════════════════════════════════════════════════════════════════════════════
// SCHEDULED JOB
// ════════════════════════════════════════════════════════════════════════════════
exports.nonCanonicalSinkDetector = (0, scheduler_1.onSchedule)({
    schedule: '*/15 * * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60
}, async () => {
    firebase_functions_1.logger.info('[SinkDetector] Running (streaming, delta-based alerts)...');
    const db = (0, utils_1.getDb)();
    try {
        const result = await detectBadSinksStreaming();
        // Load previous alert state
        const prevState = await loadAlertState();
        // Compute delta
        const delta = result.totalRecentBad - prevState.lastAlertedRecentBad;
        // Determine severity
        const severity = determineSeverity(result.totalRecentBad, delta, result.telegram.recentCount);
        firebase_functions_1.logger.info(`[SinkDetector] Sampled: ${result.totalBadSampled}, Recent: ${result.totalRecentBad}, Delta: ${delta}, Severity: ${severity}`);
        // Store detection result (no large objects)
        await db.ref('system/sinkDetector/lastRun').set({
            timestamp: Date.now(),
            totalBadSampled: result.totalBadSampled,
            totalRecentBad: result.totalRecentBad,
            hasRecentWrites: result.hasRecentWrites,
            telegramCount: result.telegram.sampledCount,
            telegramRecent: result.telegram.recentCount,
            delta,
            severity
        });
        // Only alert if severity is not 'none' (delta > 0)
        if (severity !== 'none') {
            firebase_functions_1.logger.warn(`[SinkDetector] ALERT: ${delta} new bad writes (severity: ${severity})`);
            const cfgSnap = await db.ref('system/alerts/discord').once('value');
            const cfg = cfgSnap.val();
            if ((cfg === null || cfg === void 0 ? void 0 : cfg.enabled) && cfg.webhookUrl) {
                const message = formatAlertMessage(result, delta, severity);
                await (0, discord_1.sendDiscord)(cfg.webhookUrl, message);
            }
            // Update alert state after sending
            await saveAlertState({
                lastAlertedRecentBad: result.totalRecentBad,
                lastAlertTimestamp: Date.now()
            });
        }
        else if (result.totalRecentBad === 0 && prevState.lastAlertedRecentBad > 0) {
            // Clear state when violations are gone (allows future alerts)
            await saveAlertState({
                lastAlertedRecentBad: 0,
                lastAlertTimestamp: Date.now()
            });
            firebase_functions_1.logger.info('[SinkDetector] Violations cleared, alert state reset');
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('[SinkDetector] Error:', error.message);
    }
});
// ════════════════════════════════════════════════════════════════════════════════
// HTTP ENDPOINT — checkBadSinks (SURGICAL HOTFIX)
// ════════════════════════════════════════════════════════════════════════════════
/**
 * GET /checkBadSinks
 *
 * MEMORY-SAFE GUARANTEES:
 * - ZERO snap.val() on large trees
 * - ZERO Object.keys() or JSON materialization
 * - ONLY reads: osint_packets/telegram, osint_packets/{region}/packets
 * - NEVER reads osint_packets/{region} directly
 * - All iteration via snap.forEach()
 * - Runs reliably in 256MiB
 */
exports.checkBadSinks = (0, https_1.onRequest)({ cors: true, memory: '256MiB', timeoutSeconds: 60 }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const result = await detectBadSinksStreaming();
        // Load alert state for delta info
        const prevState = await loadAlertState();
        const delta = result.totalRecentBad - prevState.lastAlertedRecentBad;
        const severity = determineSeverity(result.totalRecentBad, delta, result.telegram.recentCount);
        // Build response WITHOUT any large object materialization
        // Only primitive values and small arrays
        const badSinks = {};
        if (result.telegram.sampledCount > 0) {
            badSinks['telegram'] = {
                sampledCount: result.telegram.sampledCount,
                recentCount: result.telegram.recentCount
            };
        }
        for (const region of REGIONS_TO_CHECK) {
            const nested = result.nestedByRegion[region];
            if (nested && nested.sampledCount > 0) {
                badSinks[`${region}/packets`] = {
                    sampledCount: nested.sampledCount,
                    recentCount: nested.recentCount
                };
            }
        }
        // Count bad regions (simple loop, no Object.keys on large data)
        let badRegionCount = 0;
        if (result.telegram.sampledCount > 0)
            badRegionCount++;
        for (const region of REGIONS_TO_CHECK) {
            if (((_a = result.nestedByRegion[region]) === null || _a === void 0 ? void 0 : _a.sampledCount) > 0) {
                badRegionCount++;
            }
        }
        res.json({
            memorySafe: true,
            timestamp: new Date().toISOString(),
            alerting: {
                delta,
                severity,
                wouldAlert: severity !== 'none',
                lastAlertedRecentBad: prevState.lastAlertedRecentBad
            },
            badSinks,
            summary: {
                badRegions: badRegionCount,
                totalSampled: result.totalBadSampled,
                recentBad: result.totalRecentBad,
                recentWindowMinutes: 30,
                maxSample: MAX_SAMPLE_SIZE,
                note: 'Counts are sampled; recent = last 30 minutes'
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[checkBadSinks] Error:', error.message);
        res.status(500).json({
            error: error.message,
            memorySafe: true,
            note: 'Error occurred but no OOM'
        });
    }
});
// ════════════════════════════════════════════════════════════════════════════════
// HTTP ENDPOINT — migrationStatus (STREAMING)
// ════════════════════════════════════════════════════════════════════════════════
/**
 * GET /migrationStatus
 * Quick check — only counts nested /packets paths
 * Does NOT read canonical paths (to avoid mixed node issues)
 */
exports.migrationStatus = (0, https_1.onRequest)({ cors: true, memory: '128MiB', timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const nestedCounts = {};
        let totalNested = 0;
        // Only check nested /packets paths
        for (const region of REGIONS_TO_CHECK) {
            const result = await checkNestedPackets(region);
            if (result.sampledCount > 0) {
                nestedCounts[region] = result.sampledCount;
                totalNested += result.sampledCount;
            }
        }
        res.json({
            memorySafe: true,
            timestamp: new Date().toISOString(),
            nested: {
                total: totalNested,
                byRegion: nestedCounts
            },
            maxSample: MAX_SAMPLE_SIZE,
            note: 'Only nested /packets paths checked. Canonical paths not scanned to avoid OOM.',
            recommendation: totalNested === 0
                ? '✅ No data in nested paths'
                : `⚠️ ${totalNested}+ packets in nested /packets paths`
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=nonCanonicalSinkDetector.js.map