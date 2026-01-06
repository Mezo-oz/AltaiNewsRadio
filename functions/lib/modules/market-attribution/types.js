"use strict";
/**
 * MARKET SIGNAL ATTRIBUTION - TYPE DEFINITIONS
 *
 * Direction-only market signal attribution for Polymarket Builders Program.
 *
 * Altai's assessments are calibrated against historical outcomes and
 * updated as new OSINT becomes available.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ HARD CONSTRAINTS - VIOLATIONS ARE FORBIDDEN
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * ❌ NO trade sizing
 * ❌ NO trading language (buy, sell, undervalued, overvalued, alpha, edge)
 * ❌ NO execution logic
 * ❌ NO custody
 * ❌ NO timing recommendations
 * ❌ NO portfolio optimization
 *
 * Altai provides beliefs, not instructions.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.FORBIDDEN_TERMS = exports.ACTION_LABEL = exports.SOURCE_ATTRIBUTION = exports.DISCLAIMER_TEXT = exports.BUILDER_TAG = void 0;
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Builder tag for Polymarket attribution.
 */
exports.BUILDER_TAG = 'altai-intelligence';
/**
 * Mandatory disclaimer text.
 * Short, non-legalistic.
 */
exports.DISCLAIMER_TEXT = 'Altai provides probabilistic assessments based on open-source intelligence. ' +
    'Users independently decide how to act on Polymarket.';
/**
 * Mandatory source attribution.
 */
exports.SOURCE_ATTRIBUTION = 'Based on OSINT-driven analysis';
/**
 * Mandatory action label for Polymarket handoff.
 */
exports.ACTION_LABEL = 'View on Polymarket (via Altai)';
// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN TERMS (COMPILE-TIME GUARD)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Terms that MUST NOT appear in any user-facing text.
 *
 * This list is used by validation functions to reject
 * any content containing trading language.
 */
exports.FORBIDDEN_TERMS = [
    'buy',
    'sell',
    'trade',
    'bet',
    'undervalued',
    'overvalued',
    'alpha',
    'edge',
    'expected return',
    'profit',
    'loss',
    'position',
    'execute',
    'order',
    'size',
    'stake',
    'wager',
    'long',
    'short',
    'entry',
    'exit',
    'target',
    'stop',
    'limit'
];
//# sourceMappingURL=types.js.map