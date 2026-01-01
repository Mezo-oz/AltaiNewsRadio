/**
 * RTDB UTILITIES — Write Hygiene
 * 
 * Firebase RTDB does not allow undefined values anywhere in write payloads.
 * These utilities ensure clean serialization before all .set() and .update() calls.
 * 
 * @version 1.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// STRIP UNDEFINED DEEP
// ═══════════════════════════════════════════════════════════════════════════════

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
export function stripUndefinedDeep<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map(stripUndefinedDeep) as T;
  }
  
  if (obj && typeof obj === 'object' && !(obj instanceof Date)) {
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value === undefined) continue; // DROP key entirely
      cleaned[key] = stripUndefinedDeep(value);
    }
    return cleaned as T;
  }
  
  return obj;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SAFE DEFAULTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ensures a value is never undefined - returns empty array if undefined/null
 */
export function safeArray<T>(arr: T[] | undefined | null): T[] {
  return arr ?? [];
}

/**
 * Ensures a value is never undefined - returns empty object if undefined/null
 */
export function safeObject<T extends Record<string, unknown>>(obj: T | undefined | null): T {
  return obj ?? ({} as T);
}

/**
 * Ensures a string is never undefined - returns empty string if undefined/null
 */
export function safeString(str: string | undefined | null): string {
  return str ?? '';
}

/**
 * Ensures a number is never undefined - returns 0 if undefined/null
 */
export function safeNumber(num: number | undefined | null): number {
  return num ?? 0;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT ENVELOPE BUILDER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Build an artifact envelope without undefined values.
 * Only includes optional fields when they have valid values.
 * 
 * CRITICAL: Global artifacts MUST NOT contain region or marketId.
 */
export function buildArtifactEnvelope(params: {
  artifactType: string;
  scope: 'global' | 'market';
  asOf: string;
  retrievedAt: string;
  ttlDays: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  source: Record<string, unknown>;
  extraction: Record<string, unknown>;
  value: unknown;
  // Optional - only for market scope
  region?: string;
  marketId?: string;
  // Optional metadata
  uiBadge?: Record<string, unknown>;
}): Record<string, unknown> {
  // Start with required fields only
  const envelope: Record<string, unknown> = {
    artifactType: params.artifactType,
    scope: params.scope,
    asOf: params.asOf,
    retrievedAt: params.retrievedAt,
    ttlDays: params.ttlDays,
    confidence: params.confidence,
    source: stripUndefinedDeep(params.source),
    extraction: stripUndefinedDeep(params.extraction),
    value: stripUndefinedDeep(params.value)
  };
  
  // CRITICAL: Only add region/marketId for market scope
  if (params.scope === 'market') {
    if (params.region) {
      envelope.region = params.region;
    }
    if (params.marketId) {
      envelope.marketId = params.marketId;
    }
  }
  // Global scope: NO region, NO marketId - they must not exist at all
  
  // Add optional metadata only if present
  if (params.uiBadge) {
    envelope.uiBadge = stripUndefinedDeep(params.uiBadge);
  }
  
  return envelope;
}

// ═══════════════════════════════════════════════════════════════════════════════
// AUDIT RECORD BUILDER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Build an audit record with safe defaults - never undefined.
 */
export function buildAuditRecord(params: {
  runId: string;
  marketId: string;
  region: string;
  eventClass: string;
  startedAt: string;
  completedAt: string;
  success: boolean;
  stages: Record<string, unknown>;
  // Optional with safe defaults
  providersUsed?: string[];
  providerCounts?: Record<string, number>;
  artifactsRetrieved?: number;
  artifactsFailed?: number;
  narrativeViolations?: string[];
  validationWarnings?: string[];
  retrievalErrors?: string[];
  error?: string;
}): Record<string, unknown> {
  return stripUndefinedDeep({
    runId: params.runId,
    marketId: params.marketId,
    region: params.region,
    eventClass: params.eventClass,
    startedAt: params.startedAt,
    completedAt: params.completedAt,
    success: params.success,
    stages: params.stages,
    // Safe defaults - empty arrays/objects, never undefined
    providersUsed: params.providersUsed ?? [],
    providerCounts: params.providerCounts ?? {},
    artifactsRetrieved: params.artifactsRetrieved ?? 0,
    artifactsFailed: params.artifactsFailed ?? 0,
    narrativeViolations: params.narrativeViolations ?? [],
    validationWarnings: params.validationWarnings ?? [],
    retrievalErrors: params.retrievalErrors ?? [],
    // Only include error if present
    ...(params.error ? { error: params.error } : {})
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// TELEMETRY BUILDER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Build a telemetry/log entry with safe defaults.
 */
export function buildTelemetryEntry(params: {
  timestamp: string;
  operation: string;
  success: boolean;
  durationMs: number;
  // Optional fields
  artifactType?: string;
  provider?: string;
  error?: string;
  warnings?: string[];
  metadata?: Record<string, unknown>;
}): Record<string, unknown> {
  const entry: Record<string, unknown> = {
    timestamp: params.timestamp,
    operation: params.operation,
    success: params.success,
    durationMs: params.durationMs
  };
  
  // Only add optional fields if they have values
  if (params.artifactType) entry.artifactType = params.artifactType;
  if (params.provider) entry.provider = params.provider;
  if (params.error) entry.error = params.error;
  if (params.warnings && params.warnings.length > 0) {
    entry.warnings = params.warnings;
  }
  if (params.metadata && Object.keys(params.metadata).length > 0) {
    entry.metadata = stripUndefinedDeep(params.metadata);
  }
  
  return entry;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  stripUndefinedDeep as default
};
