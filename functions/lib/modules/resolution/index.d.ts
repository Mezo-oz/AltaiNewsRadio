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
export { ingestResolution } from "./ingestResolution";
export { scheduledResolutionPoll, pollResolutionsManual, resolveMarketManual } from "./pollPolymarketResolutions";
export type { ResolutionEvent, ResolutionOutcome, ResolutionSource, IngestResolutionParams, IngestResolutionResult } from "./types";
export { computeResolutionId, outcomeToNumeric } from "./types";
//# sourceMappingURL=index.d.ts.map