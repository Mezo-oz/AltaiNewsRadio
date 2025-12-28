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
const crypto = __importStar(require("crypto"));
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
function sha256(input) {
    return crypto.createHash('sha256').update(input).digest('hex');
}
/**
 * Write daily Telegram attestation
 *
 * FIXED: Now reads from correct MTProto paths:
 * - system/ingestion/lastRunByCategory/telegram_mtproto (heartbeat)
 * - system/mtproto/usage/{YYYY-MM-DD} (daily totals)
 */
async function writeTelegramDailyAttestation() {
    const db = (0, utils_1.getDb)();
    const today = new Date().toISOString().split('T')[0];
    const now = Date.now();
    // ─────────────────────────────────────────────
    // READ FROM CORRECT PATHS (MTProto)
    // ─────────────────────────────────────────────
    // Heartbeat from scheduler
    const heartbeatSnap = await db
        .ref('system/ingestion/lastRunByCategory/telegram_mtproto')
        .once('value');
    const heartbeat = heartbeatSnap.val();
    // Daily usage totals
    const usageSnap = await db
        .ref(`system/mtproto/usage/${today}`)
        .once('value');
    const usage = usageSnap.val() || { totalArticles: 0, runs: 0 };
    // Channel count from registry (for channelsEnqueued)
    const channelSnap = await db
        .ref('mtproto_snapshots/telegram')
        .once('value');
    const channelData = channelSnap.val() || {};
    const channelsEnqueued = Object.keys(channelData).length;
    // Count channels that actually produced content today
    let channelsSeen = 0;
    for (const [channel, requests] of Object.entries(channelData)) {
        for (const snapshot of Object.values(requests || {})) {
            if (snapshot.ingestedAt && snapshot.ingestedCount > 0) {
                const ingestedDate = new Date(snapshot.ingestedAt).toISOString().split('T')[0];
                if (ingestedDate === today) {
                    channelsSeen++;
                    break; // Count channel once
                }
            }
        }
    }
    const articlesIngested = usage.totalArticles || 0;
    // ─────────────────────────────────────────────
    // BUILD ATTESTATION
    // ─────────────────────────────────────────────
    const attestationInput = {
        date: today,
        method: (heartbeat === null || heartbeat === void 0 ? void 0 : heartbeat.method) || 'mtproto_primary',
        runner: 'scheduledMtprotoIngestion',
        channelsEnqueued,
        channelsSeen,
        articlesIngested
    };
    const hash = sha256(JSON.stringify(attestationInput));
    // ─────────────────────────────────────────────
    // CORRECT STATUS LOGIC
    // ─────────────────────────────────────────────
    let status;
    if (articlesIngested > 0) {
        status = 'success';
    }
    else if (channelsSeen > 0) {
        status = 'low_coverage';
    }
    else {
        status = 'failed';
    }
    // ─────────────────────────────────────────────
    // WRITE ATTESTATION
    // ─────────────────────────────────────────────
    await db
        .ref(`system/attestations/telegram/${today}`)
        .set(Object.assign(Object.assign({}, attestationInput), { hash: `sha256:${hash}`, status, generatedAt: now }));
    firebase_functions_1.logger.info('[Attestation:Telegram] Written', {
        date: today,
        status,
        articlesIngested,
        channelsSeen,
        channelsEnqueued,
        hash: hash.slice(0, 12)
    });
}
//# sourceMappingURL=telegramAttestation.js.map