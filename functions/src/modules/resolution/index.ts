/**
 * Resolution Module (V1.1)
 * 
 * Handles market resolution ingestion and polling.
 * 
 * INVARIANTS:
 * - Resolutions are append-only
 * - Resolutions are idempotent
 * - Resolutions never mutate beliefs
 */

// Core function
export { ingestResolution } from "./ingestResolution";

// Scheduled + HTTP endpoints
export {
  scheduledResolutionPoll,
  pollResolutionsManual,
  resolveMarketManual
} from "./pollPolymarketResolutions";

// Types
export type {
  ResolutionEvent,
  ResolutionOutcome,
  ResolutionSource,
  IngestResolutionParams,
  IngestResolutionResult
} from "./types";

export {
  computeResolutionId,
  outcomeToNumeric
} from "./types";

