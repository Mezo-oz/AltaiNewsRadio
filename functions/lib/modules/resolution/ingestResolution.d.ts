/**
 * Resolution Ingestion (V1.1)
 *
 * Core function that:
 * 1. Validates market exists and is not already resolved
 * 2. Creates deterministic resolutionId
 * 3. Creates RunContext for this resolution
 * 4. Reads current probability from market
 * 5. Writes ResolutionEvent to /resolutions/{id}
 * 6. Writes resolution snapshot via snapshotWriterV1
 * 7. Updates market status
 *
 * INVARIANTS:
 * - Append-only writes
 * - Idempotent (duplicate resolution = no-op)
 * - Does NOT mutate beliefs
 */
import { IngestResolutionParams, IngestResolutionResult } from "./types";
/**
 * Ingest a market resolution
 *
 * This is the ONLY place where resolutions should be recorded.
 */
export declare function ingestResolution(params: IngestResolutionParams): Promise<IngestResolutionResult>;
//# sourceMappingURL=ingestResolution.d.ts.map