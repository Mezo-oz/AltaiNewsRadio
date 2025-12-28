/**
 * Resolution Types (V1.1)
 *
 * Path: /resolutions/{resolutionId}
 *
 * INVARIANT: Resolutions are append-only and immutable.
 * Corrections create new records with `supersedes` pointer.
 */
export type ResolutionOutcome = "YES" | "NO" | "VOID";
export type ResolutionSource = "polymarket" | "manual" | "oracle";
export interface ResolutionEvent {
    resolutionId: string;
    marketId: string;
    region: string;
    outcome: ResolutionOutcome;
    outcomeNumeric: 1 | 0 | null;
    resolvedAt: string;
    ingestedAt: string;
    effectiveAt: string;
    source: ResolutionSource;
    systemVersion: string;
    runContextId: string;
    sourceUrl?: string;
    sourceRaw?: unknown;
    resolvedBy?: string;
    supersedes?: string;
    supersededAt?: string;
    voidReason?: string;
}
export interface IngestResolutionParams {
    marketId: string;
    region: string;
    outcome: ResolutionOutcome;
    resolvedAt: string;
    source: ResolutionSource;
    sourceUrl?: string;
    sourceRaw?: unknown;
    resolvedBy?: string;
}
export interface IngestResolutionResult {
    success: boolean;
    resolutionId?: string;
    reason?: string;
    alreadyResolved?: boolean;
}
/**
 * Compute deterministic resolution ID
 *
 * Properties:
 * - Same resolution always produces same ID
 * - Different outcomes produce different IDs
 * - Re-ingesting same resolution is no-op
 */
export declare function computeResolutionId(marketId: string, outcome: ResolutionOutcome, resolvedAt: string): string;
/**
 * Convert outcome string to numeric value for scoring
 */
export declare function outcomeToNumeric(outcome: ResolutionOutcome): 1 | 0 | null;
//# sourceMappingURL=types.d.ts.map