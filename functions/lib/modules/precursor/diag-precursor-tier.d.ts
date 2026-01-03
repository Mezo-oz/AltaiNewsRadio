/**
 * Precursor Tier Diagnostic Endpoint
 *
 * Provides a LIGHTWEIGHT diagnostic endpoint for testing precursor tier
 * classification without running a full assessment.
 *
 * POST /diagPrecursorTier
 * Body: { region, marketId }
 * Returns: tier, signals, bounds, reason
 *
 * OPTIMIZATION: This endpoint is designed to be fast and low-memory:
 * - NO full article text loading (truncated to 500 chars)
 * - NO belief-layer computation
 * - Capped at 50 packets max
 * - Uses same data paths as deepAssessV4 (osint_packets)
 *
 * @version 1.2 - Fixed data path to match deepAssessV4
 */
export declare const diagPrecursorTier: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=diag-precursor-tier.d.ts.map