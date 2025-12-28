/**
 * Telemetry Module
 *
 * Production observability for AIE:
 * - Ingestion metrics
 * - LLM latency tracking
 * - Error rates
 * - Volume tracking
 * - Drift detection
 * - Quality histograms
 */
/**
 * Record a single metric point
 */
export declare function recordMetric(category: string, name: string, value: number, labels?: Record<string, string>): Promise<void>;
/**
 * Record ingestion event
 */
export declare function recordIngestion(region: string, source: string, sourceType: string, success: boolean, latencyMs: number, quality?: number): Promise<void>;
/**
 * Record assessment event
 */
export declare function recordAssessment(region: string, marketId: string, success: boolean, latencyMs: number, probability?: number, confidence?: string): Promise<void>;
/**
 * Record LLM API call
 */
export declare function recordLLMCall(model: string, success: boolean, latencyMs: number, inputTokens?: number, outputTokens?: number): Promise<void>;
/**
 * Get current telemetry dashboard data
 */
export declare const getTelemetryDashboard: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get detailed metrics for a specific category
 */
export declare const getMetrics: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get ingestion histogram by source
 */
export declare const getIngestionHistogram: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Check for metric drift / anomalies
 */
export declare const checkDrift: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Hourly metrics aggregation and cleanup
 */
export declare const hourlyMetricsRollup: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Daily drift check
 */
export declare const dailyDriftCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=telemetry.d.ts.map