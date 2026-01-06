"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledAssessmentIngestion = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const scheduledAssessmentCore_1 = require("./scheduledAssessmentCore");
/**
 * Daily assessment scheduler (07:00 UTC)
 *
 * V1 Hardening: Uses markets/ collection with eligibility gating.
 * Ineligible markets write skip records to assessment_skips/{marketId}/{timestamp}
 */
exports.scheduledAssessmentIngestion = (0, scheduler_1.onSchedule)({
    schedule: "0 7 * * *",
    timeZone: "UTC",
    memory: "1GiB",
    timeoutSeconds: 540
}, async () => {
    await (0, scheduledAssessmentCore_1.runScheduledAssessment)();
});
//# sourceMappingURL=scheduledAssessmentIngestion.js.map