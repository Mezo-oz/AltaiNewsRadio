/**
 * Monitoring & Alerting
 *
 * Structured logs for:
 * - Rate limit blocks
 * - Auth failures
 * - Premium gating
 * - LLM calls (counts + cost estimates)
 *
 * Alerts via Discord for:
 * - Request spikes
 * - Error spikes
 * - LLM spend thresholds
 */
export declare function logRateLimit(params: {
    policy: string;
    identifier: string;
    blocked: boolean;
    remaining: number;
}): void;
export declare function logAuthFailure(params: {
    reason: string;
    endpoint: string;
    uid?: string;
}): void;
export declare function logAuthSuccess(params: {
    uid: string;
    endpoint: string;
}): void;
export declare function logPremiumGate(params: {
    uid: string;
    allowed: boolean;
    endpoint: string;
}): void;
export declare function logLLMCall(params: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
    success: boolean;
    uid?: string;
    endpoint: string;
}): void;
export declare function logError(params: {
    errorCode: string;
    errorMessage: string;
    endpoint: string;
    stack?: string;
}): void;
/**
 * Get daily cost summary
 */
export declare function getDailyCost(date?: string): Promise<{
    llmCost: number;
    llmCalls: number;
    errors: number;
} | null>;
/**
 * Check and alert on thresholds
 * Run this periodically (e.g., every hour)
 */
export declare function checkAlertThresholds(): Promise<void>;
/**
 * Alert on immediate critical errors
 */
export declare function alertCriticalError(errorCode: string, message: string, context?: object): Promise<void>;
/**
 * Alert on security events
 */
export declare function alertSecurityEvent(eventType: string, details: object): Promise<void>;
//# sourceMappingURL=monitoring.d.ts.map