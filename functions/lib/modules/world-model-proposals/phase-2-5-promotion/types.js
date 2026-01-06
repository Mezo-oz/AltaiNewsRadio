"use strict";
/**
 * PHASE 2.5 - MANUAL PROMOTION TYPES
 *
 * Type definitions for the manual promotion system.
 *
 * ⚠️ HARD CONSTRAINTS:
 * - NO automatic promotion
 * - NO proposal auto-application
 * - NO assessment triggers
 * - NO Polymarket interaction
 *
 * @version 2.5.0
 * @phase 2.5
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROMOTABLE_STATUSES = exports.PHASE_25_VERSION = exports.PHASE_25_PROMOTION_LOG_PATH = exports.PHASE_24_PROPOSALS_PATH = void 0;
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Storage path for Phase 2.4 proposals (read source).
 */
exports.PHASE_24_PROPOSALS_PATH = 'world_model_proposals_generated';
/**
 * Storage path for promotion audit log.
 */
exports.PHASE_25_PROMOTION_LOG_PATH = 'world_model_promotion_log';
/**
 * Phase identifier.
 */
exports.PHASE_25_VERSION = '2.5';
/**
 * Valid proposal statuses for promotion.
 */
exports.PROMOTABLE_STATUSES = ['pending', 'proposed'];
//# sourceMappingURL=types.js.map