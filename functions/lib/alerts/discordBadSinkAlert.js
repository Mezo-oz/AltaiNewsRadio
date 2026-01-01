"use strict";
/**
 * Discord-Only Bad Sink Alert (Scheduled Sentinel)
 *
 * MEMORY-SAFE: Uses iterator-based RTDB access only.
 * NO snap.val() on large trees. NO JSON materialization.
 *
 * Runs every 30 minutes. Sends Discord alert ONLY if issues detected.
 * Silence is success. Noise means action.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledBadSinkAlert = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const discord_1 = require("./discord");
// ════════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ════════════════════════════════════════════════════════════════════════════════
const REGIONS_TO_CHECK = [
    'ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'syria', 'lebanon',
    'china', 'taiwan', 'global'
];
const MAX_SAMPLE_SIZE = 200;
// Cooldown: don't alert more than once per hour for same condition
const COOLDOWN_MS = 60 * 60 * 1000; // 60 minutes
// ════════════════════════════════════════════════════════════════════════════════
// STREAMING DETECTION — ZERO snap.val() ON LARGE TREES
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Count packets in osint_packets/telegram (bad sink)
 * STREAMING: forEach only, no snap.val() on parent
 */
async function countTelegramBadSink() {
    const db = (0, utils_1.getDb)();
    try {
        const snap = await db.ref('osint_packets/telegram')
            .orderByKey()
            .limitToLast(MAX_SAMPLE_SIZE)
            .once('value');
        if (!snap.exists())
            return 0;
        let count = 0;
        snap.forEach(() => {
            count++;
            return false; // continue
        });
        return count;
    }
    catch (_a) {
        return 0;
    }
}
/**
 * Count packets in osint_packets/{region}/packets (nested bad sink)
 * STREAMING: forEach only, no snap.val() on parent
 */
async function countNestedPackets(region) {
    const db = (0, utils_1.getDb)();
    try {
        const snap = await db.ref(`osint_packets/${region}/packets`)
            .orderByKey()
            .limitToLast(MAX_SAMPLE_SIZE)
            .once('value');
        if (!snap.exists())
            return 0;
        let count = 0;
        snap.forEach(() => {
            count++;
            return false; // continue
        });
        return count;
    }
    catch (_a) {
        return 0;
    }
}
/**
 * Detect bad sinks using streaming iteration only
 * Returns primitive-only summary (no large objects)
 */
async function detectBadSinks() {
    // Check telegram bad sink
    const badTelegramCount = await countTelegramBadSink();
    // Check nested /packets paths
    const regionsWithNestedPackets = [];
    let totalNestedCount = 0;
    for (const region of REGIONS_TO_CHECK) {
        const count = await countNestedPackets(region);
        if (count > 0) {
            regionsWithNestedPackets.push(region);
            totalNestedCount += count;
        }
    }
    return {
        badTelegramCount: Math.min(badTelegramCount, MAX_SAMPLE_SIZE),
        regionsWithNestedPackets,
        totalNestedCount: Math.min(totalNestedCount, MAX_SAMPLE_SIZE * REGIONS_TO_CHECK.length)
    };
}
// ════════════════════════════════════════════════════════════════════════════════
// COOLDOWN CHECK
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Check if we should skip alert due to cooldown
 * Uses simple RTDB timestamp
 */
async function shouldSkipDueToCooldown() {
    const db = (0, utils_1.getDb)();
    try {
        const snap = await db.ref('system/badSinkAlert/lastAlertAt').once('value');
        const lastAlertAt = snap.val();
        if (!lastAlertAt)
            return false;
        const elapsed = Date.now() - lastAlertAt;
        return elapsed < COOLDOWN_MS;
    }
    catch (_a) {
        return false; // On error, allow alert
    }
}
/**
 * Record that we sent an alert (for cooldown)
 */
async function recordAlertSent() {
    const db = (0, utils_1.getDb)();
    try {
        await db.ref('system/badSinkAlert/lastAlertAt').set(Date.now());
    }
    catch (error) {
        firebase_functions_1.logger.warn('[BadSinkAlert] Failed to record cooldown:', error.message);
    }
}
// ════════════════════════════════════════════════════════════════════════════════
// DISCORD MESSAGE FORMATTING
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Format Discord alert message
 * Keeps message under 2000 chars, truncates if needed
 */
function formatDiscordMessage(summary) {
    const lines = [
        '🚨 **AIE Ingestion Warning**',
        ''
    ];
    if (summary.badTelegramCount > 0) {
        const suffix = summary.badTelegramCount >= MAX_SAMPLE_SIZE ? '+' : '';
        lines.push(`• Telegram packets in wrong sink: **${summary.badTelegramCount}${suffix}**`);
    }
    if (summary.regionsWithNestedPackets.length > 0) {
        lines.push(`• Regions with legacy /packets writes:`);
        // Truncate if too many regions
        const maxRegions = 10;
        const displayRegions = summary.regionsWithNestedPackets.slice(0, maxRegions);
        for (const region of displayRegions) {
            lines.push(`  – ${region}`);
        }
        if (summary.regionsWithNestedPackets.length > maxRegions) {
            const remaining = summary.regionsWithNestedPackets.length - maxRegions;
            lines.push(`  – +${remaining} more`);
        }
    }
    lines.push('');
    lines.push(`Time: ${new Date().toISOString()}`);
    lines.push('Action: Investigate ingestion sources');
    // Ensure message is under 2000 chars
    const message = lines.join('\n');
    if (message.length > 1900) {
        return message.slice(0, 1900) + '\n...(truncated)';
    }
    return message;
}
// ════════════════════════════════════════════════════════════════════════════════
// SCHEDULED FUNCTION — NO HTTP ENDPOINT
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Scheduled Bad Sink Alert
 *
 * Runs every 30 minutes.
 * Sends Discord alert ONLY if issues detected.
 * Respects 60-minute cooldown between alerts.
 *
 * Silence is success. Noise means action.
 */
exports.scheduledBadSinkAlert = (0, scheduler_1.onSchedule)({
    schedule: 'every 30 minutes',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60
}, async () => {
    const db = (0, utils_1.getDb)();
    try {
        // Detect bad sinks (streaming, memory-safe)
        const summary = await detectBadSinks();
        // Check if any issues detected
        const hasIssues = summary.badTelegramCount > 0 ||
            summary.regionsWithNestedPackets.length > 0;
        if (!hasIssues) {
            // Silence is success — exit without logging
            return;
        }
        // Check cooldown
        const skipDueToCooldown = await shouldSkipDueToCooldown();
        if (skipDueToCooldown) {
            firebase_functions_1.logger.debug('[BadSinkAlert] Skipping due to cooldown');
            return;
        }
        // Get Discord config
        const cfgSnap = await db.ref('system/alerts/discord').once('value');
        const cfg = cfgSnap.val();
        if (!(cfg === null || cfg === void 0 ? void 0 : cfg.enabled) || !cfg.webhookUrl) {
            firebase_functions_1.logger.warn('[BadSinkAlert] Discord not configured');
            return;
        }
        // Format and send alert
        const message = formatDiscordMessage(summary);
        try {
            await (0, discord_1.sendDiscord)(cfg.webhookUrl, message);
            await recordAlertSent();
            firebase_functions_1.logger.info(`[BadSinkAlert] Sent alert: telegram=${summary.badTelegramCount}, nested=${summary.regionsWithNestedPackets.length} regions`);
        }
        catch (discordError) {
            // Log but don't retry — avoid loops
            firebase_functions_1.logger.error('[BadSinkAlert] Discord send failed:', discordError.message);
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('[BadSinkAlert] Detection error:', error.message);
    }
});
//# sourceMappingURL=discordBadSinkAlert.js.map