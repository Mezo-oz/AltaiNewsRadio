/**
 * Daily Ingestion Summary - OSINT Packets Only (MEMORY-SAFE v3)
 *
 * Counts ONLY from osint_packets/{country}/* (canonical path)
 *
 * MEMORY-SAFE: Uses orderByKey().limitToLast(N) — O(1) memory, no index required.
 * Time filtering done client-side on bounded result set.
 *
 * @version 3.0.0 - orderByKey() rewrite (truly memory-safe)
 */
/**
 * Daily summary at 09:00 UTC
 */
export declare const dailyIngestionSummary: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * SLO check every 15 minutes (state-change alerts only)
 */
export declare const sloFreshnessCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * GET /ingestionStats?hours=24
 * MEMORY-SAFE: Uses orderByKey().limitToLast() — no index required
 */
export declare const ingestionStats: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Manual trigger
 */
export declare const triggerDailySummary: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=dailyIngestionSummary.d.ts.map