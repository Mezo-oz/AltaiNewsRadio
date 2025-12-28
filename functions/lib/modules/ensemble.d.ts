/**
 * Ensemble Module
 *
 * Multi-model forecasting system combining 3 LLMs and 4 algorithmic models.
 */
/**
 * Get ensemble forecast for a market
 */
export declare const getEnsembleForecast: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Generate ensemble forecasts for all active markets (daily scheduled)
 */
export declare const generateEnsemblesDaily: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual trigger for ensemble generation
 */
export declare const generateEnsemblesNow: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get ensemble weights
 */
export declare const getEnsembleWeights: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Set ensemble weights (admin only)
 */
export declare const setEnsembleWeights: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get ensemble statistics
 */
export declare const getEnsembleStats: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=ensemble.d.ts.map