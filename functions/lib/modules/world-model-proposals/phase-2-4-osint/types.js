"use strict";
/**
 * PHASE 2.4 - WORLD MODEL PROPOSAL GENERATION FROM SYNTHETIC OSINT
 *
 * Type definitions for the isolated proposal generation pipeline.
 *
 * ⚠️ HARD CONSTRAINTS:
 * - This module is COMPLETELY ISOLATED from assessment logic
 * - No imports from assessments, markets, or promotion modules
 * - Proposals are NEVER auto-applied
 * - Only synthetic OSINT packets are processed
 *
 * @version 2.4.0
 * @phase 2.4
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PHASE_24_VERSION = exports.PHASE_24_STORAGE_PATH = void 0;
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Storage path for Phase 2.4 generated proposals.
 * HARD BOUNDARY - no writes elsewhere.
 */
exports.PHASE_24_STORAGE_PATH = 'world_model_proposals_generated';
/**
 * Phase identifier.
 */
exports.PHASE_24_VERSION = '2.4';
//# sourceMappingURL=types.js.map