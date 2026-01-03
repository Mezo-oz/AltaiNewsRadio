/**
 * DATA HYGIENE ENDPOINTS
 *
 * HTTP endpoints for running data hygiene tasks:
 * - Market timestamp population
 * - OSINT source normalization backfill
 *
 * These are ONE-TIME or periodic maintenance tasks.
 * They do NOT change model logic.
 *
 * @version 1.0
 */
/**
 * Set endDate on markets that are missing it.
 *
 * POST /hygieneMarketTimestamps
 * Body: { dryRun?: boolean }
 */
export declare const hygieneMarketTimestamps: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Backfill source resolution on recent OSINT packets.
 *
 * POST /hygieneOsintSources
 * Body: { dryRun?: boolean, region?: string, days?: number }
 */
export declare const hygieneOsintSources: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Run both hygiene tasks.
 *
 * POST /runDataHygiene
 * Body: { dryRun?: boolean }
 */
export declare const runDataHygiene: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=hygiene-endpoint.d.ts.map