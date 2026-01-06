/**
 * Daily assessment scheduler (07:00 UTC)
 *
 * V1 Hardening: Uses markets/ collection with eligibility gating.
 * Ineligible markets write skip records to assessment_skips/{marketId}/{timestamp}
 */
export declare const scheduledAssessmentIngestion: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=scheduledAssessmentIngestion.d.ts.map