/**
 * Polymarket Module
 *
 * Handles fetching and updating prediction market data from Polymarket.
 */
/**
 * Refresh Polymarket markets - Scheduled
 */
export declare const refreshPolymarketMarkets: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual trigger for Polymarket refresh
 */
export declare const refreshPolymarketMarkets_manual: import("firebase-functions/v2/https").HttpsFunction;
/**
 * List markets for a region
 */
export declare const listMarketsForRegion: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get single market detail
 */
export declare const getMarketDetail: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get markets with high divergence between AIE and Polymarket
 */
export declare const getMarketsWithDivergence: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=polymarket.d.ts.map