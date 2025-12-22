"use strict";
/**
 * USEFULNESS LAYER - Types
 *
 * Core type definitions for the epistemic hygiene layer.
 *
 * This layer decides what deserves reasoning — not what is true.
 *
 * Mental model:
 * - Scrapers are dumb collectors
 * - Usefulness is decided after ingestion, before reasoning
 * - Junk is tagged, not deleted
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROLE_WEIGHT_MULTIPLIERS = exports.TIER_WEIGHT_MULTIPLIERS = exports.SIGNAL_WEIGHT_MULTIPLIERS = exports.EMBEDDING_THRESHOLD = exports.RELEVANCE_THRESHOLD = exports.USEFULNESS_SCHEMA_VERSION = exports.LOW_VALUE_SIGNALS = exports.HIGH_VALUE_SIGNALS = exports.SIGNAL_TYPES = void 0;
exports.isSignalType = isSignalType;
exports.isUsefulness = isUsefulness;
exports.isUsefulnessContext = isUsefulnessContext;
exports.createIrrelevantUsefulness = createIrrelevantUsefulness;
exports.createContext = createContext;
/**
 * All signal types as array for iteration.
 */
exports.SIGNAL_TYPES = [
    'kinetic_event',
    'military_movement',
    'political_statement',
    'logistics',
    'propaganda',
    'fundraising',
    'opinion',
    'noise',
];
/**
 * High-value signal types (primary intelligence).
 */
exports.HIGH_VALUE_SIGNALS = [
    'kinetic_event',
    'military_movement',
    'political_statement',
    'logistics',
];
/**
 * Low-value signal types (filter candidates).
 */
exports.LOW_VALUE_SIGNALS = [
    'propaganda',
    'fundraising',
    'opinion',
    'noise',
];
// ============================================================
// TYPE GUARDS
// ============================================================
function isSignalType(value) {
    return typeof value === 'string' && exports.SIGNAL_TYPES.includes(value);
}
function isUsefulness(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const u = obj;
    return (u.schemaVersion === exports.USEFULNESS_SCHEMA_VERSION &&
        typeof u.relevanceScore === 'number' &&
        typeof u.isRelevant === 'boolean' &&
        isSignalType(u.signalType) &&
        typeof u.effectiveWeight === 'number');
}
function isUsefulnessContext(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const ctx = obj;
    return typeof ctx.text === 'string' && typeof ctx.source === 'string';
}
// ============================================================
// CONSTANTS
// ============================================================
/**
 * Current schema version for usefulness objects.
 *
 * FREEZE: Increment only on breaking changes.
 * All code must check this before processing.
 */
exports.USEFULNESS_SCHEMA_VERSION = 1;
/**
 * Minimum relevance score to pass the gate.
 */
exports.RELEVANCE_THRESHOLD = 0.3;
/**
 * Minimum effective weight to allow embedding.
 *
 * Embeddings are expensive and influence retrieval density.
 * Very low-weight content pollutes context space.
 */
exports.EMBEDDING_THRESHOLD = 0.15;
/**
 * Weight multipliers by signal type.
 */
exports.SIGNAL_WEIGHT_MULTIPLIERS = {
    kinetic_event: 1.0,
    military_movement: 0.95,
    political_statement: 0.85,
    logistics: 0.80,
    propaganda: 0.15,
    fundraising: 0.05,
    opinion: 0.30,
    noise: 0.0,
};
/**
 * Weight multipliers by source tier.
 */
exports.TIER_WEIGHT_MULTIPLIERS = {
    1: 1.0,
    2: 0.7,
    3: 0.4,
};
/**
 * Weight multipliers by assessment role.
 */
exports.ROLE_WEIGHT_MULTIPLIERS = {
    primary: 1.0,
    supporting: 0.7,
    context: 0.4,
    unknown: 0.5,
};
/**
 * Default usefulness for content that fails relevance gate.
 */
function createIrrelevantUsefulness(reason) {
    return {
        schemaVersion: exports.USEFULNESS_SCHEMA_VERSION,
        relevanceScore: 0,
        isRelevant: false,
        signalType: 'noise',
        effectiveWeight: 0,
        reason,
        computedAt: Date.now(),
    };
}
/**
 * Create a blank usefulness context from minimal inputs.
 */
function createContext(text, source, overrides) {
    return Object.assign({ text,
        source }, overrides);
}
//# sourceMappingURL=types.js.map