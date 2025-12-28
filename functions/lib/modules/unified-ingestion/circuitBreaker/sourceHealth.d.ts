import type { SourceHealth } from "../core/types";
/**
 * Get source health state from DB
 */
export declare function getSourceHealth(domain: string): Promise<SourceHealth>;
/**
 * Check if source is paused (circuit breaker open)
 */
export declare function isSourcePaused(domain: string): Promise<{
    paused: boolean;
    reason?: string;
    resumesAt?: number;
}>;
/**
 * Record source fetch success - resets circuit breaker
 */
export declare function recordSourceSuccess(domain: string): Promise<void>;
/**
 * Record source fetch failure - may trip circuit breaker
 */
export declare function recordSourceFailure(domain: string, error: string): Promise<{
    tripped: boolean;
    pausedUntil?: number;
}>;
/**
 * Record quarantine event for monitoring
 */
export declare function recordQuarantine(domain: string, reason: string): Promise<void>;
//# sourceMappingURL=sourceHealth.d.ts.map