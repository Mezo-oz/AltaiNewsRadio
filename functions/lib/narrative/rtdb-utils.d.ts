/**
 * RTDB UTILITIES — Write Hygiene
 *
 * Firebase RTDB does not allow undefined values anywhere in write payloads.
 * These utilities ensure clean serialization before all .set() and .update() calls.
 *
 * @version 1.0
 */
/**
 * Recursively removes all keys with undefined values from an object.
 *
 * - Removes undefined keys entirely (does not convert to null)
 * - Preserves null values
 * - Preserves empty arrays and objects
 * - Safe for deeply nested objects
 * - Safe for arrays containing objects
 *
 * MUST be applied before every RTDB .set() or .update() call.
 *
 * @example
 * // BAD - will fail RTDB write
 * await ref.set({ foo: 'bar', baz: undefined });
 *
 * // GOOD - will succeed
 * await ref.set(stripUndefinedDeep({ foo: 'bar', baz: undefined }));
 * // Results in: { foo: 'bar' }
 */
export declare function stripUndefinedDeep<T>(obj: T): T;
/**
 * Ensures a value is never undefined - returns empty array if undefined/null
 */
export declare function safeArray<T>(arr: T[] | undefined | null): T[];
/**
 * Ensures a value is never undefined - returns empty object if undefined/null
 */
export declare function safeObject<T extends Record<string, unknown>>(obj: T | undefined | null): T;
/**
 * Ensures a string is never undefined - returns empty string if undefined/null
 */
export declare function safeString(str: string | undefined | null): string;
/**
 * Ensures a number is never undefined - returns 0 if undefined/null
 */
export declare function safeNumber(num: number | undefined | null): number;
/**
 * Build an artifact envelope without undefined values.
 * Only includes optional fields when they have valid values.
 *
 * CRITICAL: Global artifacts MUST NOT contain region or marketId.
 */
export declare function buildArtifactEnvelope(params: {
    artifactType: string;
    scope: 'global' | 'market';
    asOf: string;
    retrievedAt: string;
    ttlDays: number;
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    source: Record<string, unknown>;
    extraction: Record<string, unknown>;
    value: unknown;
    region?: string;
    marketId?: string;
    uiBadge?: Record<string, unknown>;
}): Record<string, unknown>;
/**
 * Build an audit record with safe defaults - never undefined.
 */
export declare function buildAuditRecord(params: {
    runId: string;
    marketId: string;
    region: string;
    eventClass: string;
    startedAt: string;
    completedAt: string;
    success: boolean;
    stages: Record<string, unknown>;
    providersUsed?: string[];
    providerCounts?: Record<string, number>;
    artifactsRetrieved?: number;
    artifactsFailed?: number;
    narrativeViolations?: string[];
    validationWarnings?: string[];
    retrievalErrors?: string[];
    error?: string;
}): Record<string, unknown>;
/**
 * Build a telemetry/log entry with safe defaults.
 */
export declare function buildTelemetryEntry(params: {
    timestamp: string;
    operation: string;
    success: boolean;
    durationMs: number;
    artifactType?: string;
    provider?: string;
    error?: string;
    warnings?: string[];
    metadata?: Record<string, unknown>;
}): Record<string, unknown>;
export { stripUndefinedDeep as default };
//# sourceMappingURL=rtdb-utils.d.ts.map