"use strict";
/**
 * ASSESSMENT HARDENING - SKIP RECORDS
 *
 * Records skipped assessments for ops visibility.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeSkipRecord = writeSkipRecord;
exports.getSkipRecords = getSkipRecords;
exports.countSkipsToday = countSkipsToday;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
// ═══════════════════════════════════════════════════════════════════════════════
// WRITE SKIP RECORD
// ═══════════════════════════════════════════════════════════════════════════════
async function writeSkipRecord(marketId, country, eligibility) {
    try {
        const db = (0, utils_1.getDb)();
        let skipReason = 'LOW_EVIDENCE_MASS';
        if (eligibility.eligibilityReason.includes('No recent')) {
            skipReason = 'NO_RECENT_PACKETS';
        }
        else if (eligibility.eligibilityReason.includes('Single source')) {
            skipReason = 'SINGLE_SOURCE_ONLY';
        }
        else if (eligibility.eligibilityReason.includes('Fallback limit')) {
            skipReason = 'FALLBACK_LIMIT_REACHED';
        }
        else if (eligibility.eligibilityReason.includes('paused')) {
            skipReason = 'MARKET_PAUSED';
        }
        else if (eligibility.eligibilityReason.includes('disabled')) {
            skipReason = 'POLICY_DISABLED';
        }
        const retryable = ['FALLBACK_LIMIT_REACHED', 'NO_RECENT_PACKETS'].includes(skipReason);
        const skipRecord = {
            status: 'skipped',
            skipReason,
            skipReasonDetail: eligibility.eligibilityReason,
            eligibility: eligibility.eligibilityMetrics,
            createdAt: new Date().toISOString(),
            marketId,
            country,
            retryable,
            retryAfter: retryable ? new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString() : undefined
        };
        const path = `assessment_skips/${marketId}/${Date.now()}`;
        await db.ref(path).set(skipRecord);
        firebase_functions_1.logger.info(`[SkipRecords] Written for ${marketId}: ${skipReason}`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[SkipRecords] Failed to write: ${error.message}`);
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// READ SKIP RECORDS
// ═══════════════════════════════════════════════════════════════════════════════
async function getSkipRecords(marketId, limit = 10) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `assessment_skips/${marketId}`;
        const snapshot = await db.ref(path)
            .orderByKey()
            .limitToLast(limit)
            .once('value');
        if (!snapshot.exists())
            return [];
        const records = [];
        snapshot.forEach((child) => {
            records.push(child.val());
        });
        return records.reverse();
    }
    catch (error) {
        firebase_functions_1.logger.error(`[SkipRecords] Failed to get: ${error.message}`);
        return [];
    }
}
async function countSkipsToday(marketId) {
    try {
        const db = (0, utils_1.getDb)();
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const path = `assessment_skips/${marketId}`;
        const snapshot = await db.ref(path)
            .orderByKey()
            .startAt(todayStart.getTime().toString())
            .once('value');
        if (!snapshot.exists())
            return 0;
        let count = 0;
        snapshot.forEach(() => { count++; });
        return count;
    }
    catch (_a) {
        return 0;
    }
}
//# sourceMappingURL=skip-records.js.map