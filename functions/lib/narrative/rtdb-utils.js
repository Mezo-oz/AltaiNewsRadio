"use strict";
/**
 * RTDB UTILITIES — Write Hygiene
 *
 * Firebase RTDB does not allow undefined values anywhere in write payloads.
 * These utilities ensure clean serialization before all .set() and .update() calls.
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripUndefinedDeep = stripUndefinedDeep;
exports.default = stripUndefinedDeep;
exports.safeArray = safeArray;
exports.safeObject = safeObject;
exports.safeString = safeString;
exports.safeNumber = safeNumber;
exports.buildArtifactEnvelope = buildArtifactEnvelope;
exports.buildAuditRecord = buildAuditRecord;
exports.buildTelemetryEntry = buildTelemetryEntry;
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
function stripUndefinedDeep(obj) {
    if (Array.isArray(obj)) {
        return obj.map(stripUndefinedDeep);
    }
    if (obj && typeof obj === 'object' && !(obj instanceof Date)) {
        const cleaned = {};
        for (const [key, value] of Object.entries(obj)) {
            if (value === undefined)
                continue; // DROP key entirely
            cleaned[key] = stripUndefinedDeep(value);
        }
        return cleaned;
    }
    return obj;
}
// ═══════════════════════════════════════════════════════════════════════════════
// SAFE DEFAULTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Ensures a value is never undefined - returns empty array if undefined/null
 */
function safeArray(arr) {
    return arr !== null && arr !== void 0 ? arr : [];
}
/**
 * Ensures a value is never undefined - returns empty object if undefined/null
 */
function safeObject(obj) {
    return obj !== null && obj !== void 0 ? obj : {};
}
/**
 * Ensures a string is never undefined - returns empty string if undefined/null
 */
function safeString(str) {
    return str !== null && str !== void 0 ? str : '';
}
/**
 * Ensures a number is never undefined - returns 0 if undefined/null
 */
function safeNumber(num) {
    return num !== null && num !== void 0 ? num : 0;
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
function buildArtifactEnvelope(params) {
    // Start with required fields only
    const envelope = {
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
function buildAuditRecord(params) {
    var _a, _b, _c, _d, _e, _f, _g;
    return stripUndefinedDeep(Object.assign({ runId: params.runId, marketId: params.marketId, region: params.region, eventClass: params.eventClass, startedAt: params.startedAt, completedAt: params.completedAt, success: params.success, stages: params.stages, 
        // Safe defaults - empty arrays/objects, never undefined
        providersUsed: (_a = params.providersUsed) !== null && _a !== void 0 ? _a : [], providerCounts: (_b = params.providerCounts) !== null && _b !== void 0 ? _b : {}, artifactsRetrieved: (_c = params.artifactsRetrieved) !== null && _c !== void 0 ? _c : 0, artifactsFailed: (_d = params.artifactsFailed) !== null && _d !== void 0 ? _d : 0, narrativeViolations: (_e = params.narrativeViolations) !== null && _e !== void 0 ? _e : [], validationWarnings: (_f = params.validationWarnings) !== null && _f !== void 0 ? _f : [], retrievalErrors: (_g = params.retrievalErrors) !== null && _g !== void 0 ? _g : [] }, (params.error ? { error: params.error } : {})));
}
// ═══════════════════════════════════════════════════════════════════════════════
// TELEMETRY BUILDER
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Build a telemetry/log entry with safe defaults.
 */
function buildTelemetryEntry(params) {
    const entry = {
        timestamp: params.timestamp,
        operation: params.operation,
        success: params.success,
        durationMs: params.durationMs
    };
    // Only add optional fields if they have values
    if (params.artifactType)
        entry.artifactType = params.artifactType;
    if (params.provider)
        entry.provider = params.provider;
    if (params.error)
        entry.error = params.error;
    if (params.warnings && params.warnings.length > 0) {
        entry.warnings = params.warnings;
    }
    if (params.metadata && Object.keys(params.metadata).length > 0) {
        entry.metadata = stripUndefinedDeep(params.metadata);
    }
    return entry;
}
//# sourceMappingURL=rtdb-utils.js.map