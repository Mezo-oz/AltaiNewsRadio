"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeSkipRecord = writeSkipRecord;
const context_1 = require("../../unified-ingestion/context");
const firebase_functions_1 = require("firebase-functions");
async function writeSkipRecord(marketId, country, eligibility) {
    var _a;
    const db = (0, context_1.getDb)();
    // ✅ RTDB-safe key
    const timestampMs = Date.now().toString();
    const record = {
        status: "skipped",
        marketId,
        country,
        skipReason: eligibility.eligibilityReason,
        eligibility,
        createdAt: new Date(Number(timestampMs)).toISOString(),
        retryable: true,
        retryAfter: (_a = eligibility.retryAfter) !== null && _a !== void 0 ? _a : null
    };
    firebase_functions_1.logger.info(`[AssessmentSkip] Writing skip for ${marketId}: ${eligibility.eligibilityReason}`);
    await db
        .ref(`assessment_skips/${marketId}/${timestampMs}`)
        .set(record);
}
//# sourceMappingURL=skip-writer.js.map