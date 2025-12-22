/**
 * USEFULNESS BRIDGE
 * =================
 * 
 * Structural metadata layer for normalized intel.
 * 
 * Usage:
 *   import { attachUsefulness, UsefulnessMetadata } from './usefulness';
 * 
 * Files:
 *   - usefulness.types.ts    → Schema definitions
 *   - usefulness.bridge.ts   → Pure functions
 *   - usefulness.integration.ts → Integration examples
 */

// Types
export {
  UsefulnessMetadata,
  USEFULNESS_DEFAULTS,
  USEFULNESS_THRESHOLDS,
  USEFULNESS_TAGS,
  UsefulnessTag,
  hasUsefulness,
  meetsUsefulnessThreshold,
} from './usefulness.types';

// Bridge functions
export {
  NormalizedIntel,
  IntelWithUsefulness,
  attachUsefulness,
  attachUsefulnessBatch,
  ensureUsefulness,
  markAsApplied,
  updateUsefulness,
  filterByUsefulness,
  hasUsefulIntel,
  getUsefulnessStats,
} from './usefulness.bridge';

// Integration helpers
export {
  normalizeWithUsefulness,
  normalizeBatchWithUsefulness,
  prepareIntelForAssessment,
  shouldAssessBasedOnUsefulness,
  selectUsefulIntel,
} from './usefulness.integration';
