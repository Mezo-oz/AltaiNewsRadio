/**
 * Polymarket Resolution Poller (V1.1)
 *
 * Scheduled job that polls Polymarket API for newly resolved markets.
 * Runs every 30 minutes.
 *
 * This replaces the resolution logic in the old resolutions.ts module.
 */
/**
 * Scheduled resolution poll - runs every 30 minutes
 */
export declare const scheduledResolutionPoll: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual trigger for resolution poll (admin only)
 */
export declare const pollResolutionsManual: import("firebase-functions/v2/https").HttpsFunction;
export declare const resolveMarketManual: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=pollPolymarketResolutions.d.ts.map