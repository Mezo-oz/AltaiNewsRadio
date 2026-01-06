"use strict";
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
exports.writeTelegramDailyAttestation = writeTelegramDailyAttestation;
exports.alertIfFailed = alertIfFailed;
const crypto = __importStar(require("crypto"));
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const discord_1 = require("../../alerts/discord");
function sha256(input) {
    return crypto.createHash('sha256').update(input).digest('hex');
}
/**
 * Write daily Telegram attestation
 *
 * Reads from MTProto forwarder output paths:
 * - system/mtproto/usage/{YYYY-MM-DD}         → daily totals (articlesIngested)
 * - system/mtproto/lastRequestByChannel       → per-channel last activity (channelsSeen)
 * - system/mtproto/channels                   → registered channel list (channelsEnqueued)
 *
 * STATUS LOGIC (MTProto-aware):
 * - success:      articlesIngested > 0
 * - low_coverage: forwarder activity detected but no articles yet
 * - failed:       no indication that forwarder ran at all
 *
 * NOTE:
 * MTProto is asynchronous. A run with 0 articles is NORMAL and must NOT
 * be classified as a failure if channels were enqueued or checked.
 */
async function writeTelegramDailyAttestation() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
    const db = (0, utils_1.getDb)();
    const today = new Date().toISOString().split('T')[0];
    const now = Date.now();
    // ─────────────────────────────────────────────
    // 1. ARTICLES INGESTED (daily usage totals)
    // ─────────────────────────────────────────────
    const usageSnap = await db
        .ref(`system/mtproto/usage/${today}`)
        .once('value');
    const usage = usageSnap.val() || {};
    const articlesIngested = (_d = (_c = (_b = (_a = usage.totalArticles) !== null && _a !== void 0 ? _a : usage.messagesForwarded) !== null && _b !== void 0 ? _b : usage.articlesIngested) !== null && _c !== void 0 ? _c : usage.count) !== null && _d !== void 0 ? _d : 0;
    // ─────────────────────────────────────────────
    // 2. CHANNELS ENQUEUED (registered channels)
    // ─────────────────────────────────────────────
    let channelsEnqueued = 0;
    const channelListSnap = await db
        .ref('system/mtproto/channels')
        .once('value');
    const channelList = channelListSnap.val();
    if (channelList) {
        channelsEnqueued = Array.isArray(channelList)
            ? channelList.length
            : Object.keys(channelList).length;
    }
    else {
        // Fallback: snapshot registry
        const snapshotSnap = await db
            .ref('mtproto_snapshots/telegram')
            .once('value');
        const snapshotData = snapshotSnap.val();
        if (snapshotData) {
            channelsEnqueued = Object.keys(snapshotData).length;
        }
    }
    // ─────────────────────────────────────────────
    // 3. CHANNELS SEEN (activity today)
    // ─────────────────────────────────────────────
    let channelsSeen = 0;
    const lastRequestSnap = await db
        .ref('system/mtproto/lastRequestByChannel')
        .once('value');
    const lastRequestData = lastRequestSnap.val() || {};
    for (const [_channel, data] of Object.entries(lastRequestData)) {
        if (!data)
            continue;
        const lastChecked = (_g = (_f = (_e = data.lastChecked) !== null && _e !== void 0 ? _e : data.lastRequest) !== null && _f !== void 0 ? _f : data.timestamp) !== null && _g !== void 0 ? _g : data.at;
        if (!lastChecked)
            continue;
        const checkedDate = new Date(lastChecked).toISOString().split('T')[0];
        if (checkedDate === today) {
            channelsSeen++;
        }
    }
    // Fallback: forwarder ran but per-channel data missing
    if (channelsSeen === 0 && usage.runs > 0) {
        channelsSeen =
            (_j = (_h = usage.channelsSeen) !== null && _h !== void 0 ? _h : usage.channelsChecked) !== null && _j !== void 0 ? _j : channelsEnqueued;
    }
    // Second fallback: snapshot timestamps
    if (channelsSeen === 0) {
        const snapshotSnap = await db
            .ref('mtproto_snapshots/telegram')
            .once('value');
        const snapshotData = snapshotSnap.val() || {};
        for (const [_channel, requests] of Object.entries(snapshotData)) {
            if (!requests)
                continue;
            for (const snapshot of Object.values(requests)) {
                if (!snapshot)
                    continue;
                const timestamp = (_m = (_l = (_k = snapshot.ingestedAt) !== null && _k !== void 0 ? _k : snapshot.fetchedAt) !== null && _l !== void 0 ? _l : snapshot.timestamp) !== null && _m !== void 0 ? _m : snapshot.at;
                if (!timestamp)
                    continue;
                const snapshotDate = new Date(timestamp).toISOString().split('T')[0];
                if (snapshotDate === today) {
                    channelsSeen++;
                    break;
                }
            }
        }
    }
    // ─────────────────────────────────────────────
    // 4. BUILD ATTESTATION INPUT (DETERMINISTIC)
    // ─────────────────────────────────────────────
    const attestationInput = {
        articlesIngested,
        channelsEnqueued,
        channelsSeen,
        date: today,
        method: 'telegram_mtproto',
        runner: 'firebase',
    };
    const sortedInput = Object.keys(attestationInput)
        .sort()
        .reduce((acc, key) => {
        acc[key] = attestationInput[key];
        return acc;
    }, {});
    const hash = sha256(JSON.stringify(sortedInput));
    // ─────────────────────────────────────────────
    // 5. STATUS CLASSIFICATION (FIXED)
    // ─────────────────────────────────────────────
    let status;
    if (articlesIngested > 0) {
        status = 'success';
    }
    else if (channelsSeen > 0 || channelsEnqueued > 0) {
        // MTProto async lag — expected, not a failure
        status = 'low_coverage';
    }
    else {
        // No signal that the forwarder ran at all
        status = 'failed';
    }
    // ─────────────────────────────────────────────
    // 6. WRITE ATTESTATION
    // ─────────────────────────────────────────────
    // ═══════════════════════════════════════════════════════════════════════════════
    // V1 DISABLED: Non-authoritative Telegram attestation writer
    // ═══════════════════════════════════════════════════════════════════════════════
    // This Cloud Function is NOT authoritative for Telegram ingestion metrics.
    // The RPi MTProto pipeline ingests Telegram data but writes to different paths.
    // Writing zeros or inferred values here is misleading.
    //
    // Telegram health is visible via heartbeats only until a proper
    // RPi-driven delta attestation is implemented.
    // ═══════════════════════════════════════════════════════════════════════════════
    const attestation = Object.assign(Object.assign({}, attestationInput), { generatedAt: now, hash: `sha256:${hash}`, status });
    // V1 DISABLED: Do not write non-authoritative attestation
    // await db
    //   .ref(`system/attestations/telegram/${today}`)
    //   .set(attestation);
    firebase_functions_1.logger.info('[Attestation:Telegram] SKIPPED (V1: non-authoritative writer disabled)', {
        date: today,
        status,
        articlesIngested,
        channelsSeen,
        channelsEnqueued,
        hash: hash.slice(0, 12),
    });
    // V1 DISABLED: Do not alert on non-authoritative data
    // await alertIfFailed('telegram', today, status);
    return attestation;
}
async function alertIfFailed(source, date, status) {
    if (status !== 'failed')
        return;
    const db = (0, utils_1.getDb)();
    const cfg = (await db.ref('system/alerts/discord').once('value')).val();
    if (!(cfg === null || cfg === void 0 ? void 0 : cfg.enabled) || !cfg.webhookUrl)
        return;
    const msg = [
        '🚨 **INGESTION FAILURE**',
        `Source: **${source}**`,
        `Date: **${date}**`,
        'Check Ops Monitor for details.',
    ].join('\n');
    await (0, discord_1.sendDiscord)(cfg.webhookUrl, msg);
}
//# sourceMappingURL=telegramAttestation.js.map