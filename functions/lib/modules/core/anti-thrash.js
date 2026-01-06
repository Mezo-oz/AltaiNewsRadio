"use strict";
/**
 * ANTI-THRASH GUARDS
 *
 * FIX #3: Debounce proposal emission and skip retries.
 * Prevents OSINT bursts from spiking costs.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.canEmitProposal = canEmitProposal;
exports.recordProposalEmission = recordProposalEmission;
exports.getPacketEmissionStats = getPacketEmissionStats;
exports.canTriggerSkipRetry = canTriggerSkipRetry;
exports.recordSkipRetryTrigger = recordSkipRetryTrigger;
exports.clearSkipRetryLock = clearSkipRetryLock;
exports.detectBurst = detectBurst;
exports.getBurstStats = getBurstStats;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const config_1 = require("../core/config");
const DEFAULT_THROTTLE = {
    maxProposalsPerPacket: 3,
    skipRetryDebounceMinutes: 15,
    proposalEmissionDebounceSeconds: 5
};
async function getThrottleConfig() {
    var _a, _b, _c;
    try {
        const config = await (0, config_1.getConfig)();
        return {
            maxProposalsPerPacket: (_a = config.maxProposalsPerPacket) !== null && _a !== void 0 ? _a : DEFAULT_THROTTLE.maxProposalsPerPacket,
            skipRetryDebounceMinutes: (_b = config.skipRetryDebounceMinutes) !== null && _b !== void 0 ? _b : DEFAULT_THROTTLE.skipRetryDebounceMinutes,
            proposalEmissionDebounceSeconds: (_c = config.proposalEmissionDebounceSeconds) !== null && _c !== void 0 ? _c : DEFAULT_THROTTLE.proposalEmissionDebounceSeconds
        };
    }
    catch (_d) {
        return DEFAULT_THROTTLE;
    }
}
const packetEmissionCache = new Map();
/**
 * Check if we can emit another proposal for this packet.
 * Returns false if cap reached.
 */
async function canEmitProposal(packetId) {
    const config = await getThrottleConfig();
    const tracker = packetEmissionCache.get(packetId);
    if (!tracker) {
        // First proposal for this packet
        packetEmissionCache.set(packetId, {
            packetId,
            proposalCount: 0,
            firstEmissionAt: new Date().toISOString()
        });
        return true;
    }
    if (tracker.proposalCount >= config.maxProposalsPerPacket) {
        firebase_functions_1.logger.warn(`[AntiThrash] Proposal cap reached for packet ${packetId}: ${tracker.proposalCount}/${config.maxProposalsPerPacket}`);
        return false;
    }
    return true;
}
/**
 * Record that a proposal was emitted for this packet.
 */
function recordProposalEmission(packetId) {
    const tracker = packetEmissionCache.get(packetId);
    if (tracker) {
        tracker.proposalCount++;
    }
    else {
        packetEmissionCache.set(packetId, {
            packetId,
            proposalCount: 1,
            firstEmissionAt: new Date().toISOString()
        });
    }
    // Clean old entries (older than 1 hour)
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    for (const [id, t] of packetEmissionCache.entries()) {
        if (new Date(t.firstEmissionAt).getTime() < oneHourAgo) {
            packetEmissionCache.delete(id);
        }
    }
}
/**
 * Get emission stats for a packet.
 */
function getPacketEmissionStats(packetId) {
    var _a;
    const tracker = packetEmissionCache.get(packetId);
    const count = (_a = tracker === null || tracker === void 0 ? void 0 : tracker.proposalCount) !== null && _a !== void 0 ? _a : 0;
    return {
        count,
        capped: count >= DEFAULT_THROTTLE.maxProposalsPerPacket
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// SKIP RETRY DEBOUNCE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Check if skip retry is allowed for this country.
 * Uses RTDB lock with TTL.
 */
async function canTriggerSkipRetry(country) {
    const config = await getThrottleConfig();
    const db = (0, utils_1.getDb)();
    const lockRef = db.ref(`skip_retry_locks/${country}`);
    try {
        const snap = await lockRef.once('value');
        if (snap.exists()) {
            const lastTrigger = snap.val().triggeredAt;
            const elapsed = Date.now() - new Date(lastTrigger).getTime();
            const debounceMs = config.skipRetryDebounceMinutes * 60 * 1000;
            if (elapsed < debounceMs) {
                const remainingMinutes = Math.ceil((debounceMs - elapsed) / 60000);
                firebase_functions_1.logger.info(`[AntiThrash] Skip retry debounced for ${country}: ${remainingMinutes}m remaining`);
                return false;
            }
        }
        return true;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AntiThrash] Lock check failed: ${error.message}`);
        return true; // Allow on error to avoid blocking
    }
}
/**
 * Record that skip retry was triggered for this country.
 */
async function recordSkipRetryTrigger(country) {
    const db = (0, utils_1.getDb)();
    try {
        await db.ref(`skip_retry_locks/${country}`).set({
            triggeredAt: new Date().toISOString(),
            country
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AntiThrash] Lock write failed: ${error.message}`);
    }
}
/**
 * Clear skip retry lock (for testing or manual override).
 */
async function clearSkipRetryLock(country) {
    const db = (0, utils_1.getDb)();
    await db.ref(`skip_retry_locks/${country}`).remove();
}
const burstWindows = new Map();
const burstWarningLog = new Map(); // Last warning timestamp per country
const BURST_WINDOW_MS = 60 * 1000; // 1 minute
const BURST_THRESHOLD = 50; // packets per minute
const BURST_WARNING_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes between warnings
/**
 * Detect if we're in a burst for this country.
 * Warnings are rate-limited to prevent log/Slack spam.
 */
function detectBurst(country) {
    const now = Date.now();
    const window = burstWindows.get(country);
    if (!window || (now - window.windowStart) > BURST_WINDOW_MS) {
        // New window
        burstWindows.set(country, {
            country,
            packetCount: 1,
            windowStart: now
        });
        return false;
    }
    window.packetCount++;
    if (window.packetCount > BURST_THRESHOLD) {
        // Rate-limit warnings
        const lastWarning = burstWarningLog.get(country) || 0;
        if (now - lastWarning > BURST_WARNING_COOLDOWN_MS) {
            firebase_functions_1.logger.warn(`[AntiThrash] Burst detected for ${country}: ${window.packetCount} packets/minute`);
            burstWarningLog.set(country, now);
        }
        return true;
    }
    return false;
}
/**
 * Get current burst stats.
 */
function getBurstStats() {
    const now = Date.now();
    const stats = [];
    for (const [country, window] of burstWindows.entries()) {
        const elapsed = (now - window.windowStart) / 1000;
        const rate = elapsed > 0 ? (window.packetCount / elapsed) * 60 : 0;
        stats.push({ country, rate: Math.round(rate) });
    }
    return stats.sort((a, b) => b.rate - a.rate);
}
//# sourceMappingURL=anti-thrash.js.map