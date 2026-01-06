/**
 * OSINT Ingestion Stats Endpoint
 *
 * Purpose: Report how many new OSINT packets were ingested within a given time window.
 *
 * Used for:
 * - Smoke testing
 * - Pipeline health checks
 * - Discord alerts
 * - Operational visibility
 *
 * This is a read-only observability endpoint that does not affect forecasting logic.
 *
 * @version 1.0.0
 */
export declare const getOsintIngestionStats: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=getOsintIngestionStats.d.ts.map