/**
 * Auto-Update Module Index
 * Exports all auto-update functionality
 */

// Schemas
export * from './schemas';

// Patch utilities
export * from './patch-utils';

// News fetching
export * from './news-fetcher';

// Change detection
export * from './change-detector';

// Integrity check
export { runIntegrityCheck } from './integrity-check';

// Main orchestrator functions
export {
  autoUpdateWorldModel,
  manualUpdateCheck,
  getPendingPatches,
  reviewPatchBatch,
  getUpdateHistory,
  checkDataIntegrity,
} from './orchestrator';
