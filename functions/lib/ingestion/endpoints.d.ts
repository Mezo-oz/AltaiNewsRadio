/**
 * Ingestion HTTP Endpoints
 *
 * Exposes source registry and intel classification via HTTP.
 */
/**
 * Get source registry info
 * GET: /getSourceRegistry?region=ukraine
 * GET: /getSourceRegistry (returns all regions)
 */
export declare const getSourceRegistry: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Classify and store a single article
 * POST: { region, sourceId, title, url, date, text }
 */
export declare const classifyAndStoreIntel: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Batch classify and store multiple articles
 * POST: { articles: [{ region, sourceId, title, url, date, text }, ...] }
 */
export declare const classifyAndStoreBatch: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get recent intel for a region
 * GET: /getIntel?region=ukraine&limit=20&type=military&since=2024-01-01
 */
export declare const getIntel: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get urgent intel across regions
 * GET: /getUrgentIntel?regions=ukraine,taiwan&minUrgency=high
 */
export declare const getUrgentIntelEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get intel summary for assessment generation
 * GET: /getIntelSummary?region=ukraine&days=7
 */
export declare const getIntelSummary: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Cleanup expired intel packets
 * POST: { region } or { regions: [...] }
 */
export declare const cleanupIntel: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Calculate aggregate reliability for sources
 * POST: { sourceIds: [...] }
 */
export declare const calculateReliability: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=endpoints.d.ts.map