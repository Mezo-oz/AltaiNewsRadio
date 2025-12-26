/**
 * Resolution Types (V1.1)
 * 
 * Path: /resolutions/{resolutionId}
 * 
 * INVARIANT: Resolutions are append-only and immutable.
 * Corrections create new records with `supersedes` pointer.
 */

import { createHash } from "crypto";

// ============================================================
// RESOLUTION EVENT
// ============================================================

export type ResolutionOutcome = "YES" | "NO" | "VOID";
export type ResolutionSource = "polymarket" | "manual" | "oracle";

export interface ResolutionEvent {
  // ════════════════════════════════════════════════════════════
  // IDENTITY (REQUIRED)
  // ════════════════════════════════════════════════════════════
  resolutionId: string;              // Deterministic: sha256(marketId|outcome|resolvedAt)
  marketId: string;
  region: string;

  // ════════════════════════════════════════════════════════════
  // OUTCOME (REQUIRED)
  // ════════════════════════════════════════════════════════════
  outcome: ResolutionOutcome;
  outcomeNumeric: 1 | 0 | null;      // YES=1, NO=0, VOID=null

  // ════════════════════════════════════════════════════════════
  // TIMESTAMPS (REQUIRED)
  // ════════════════════════════════════════════════════════════
  resolvedAt: string;                // ISO: when real-world outcome determined
  ingestedAt: string;                // ISO: when AIE learned about it
  effectiveAt: string;               // ISO: usually = resolvedAt

  // ════════════════════════════════════════════════════════════
  // PROVENANCE (REQUIRED)
  // ════════════════════════════════════════════════════════════
  source: ResolutionSource;
  systemVersion: string;
  runContextId: string;

  // ════════════════════════════════════════════════════════════
  // PROVENANCE (OPTIONAL)
  // ════════════════════════════════════════════════════════════
  sourceUrl?: string;
  sourceRaw?: unknown; // Raw API response for audit
  resolvedBy?: string;                   // UID if manual

  // ════════════════════════════════════════════════════════════
  // CORRECTION HANDLING (OPTIONAL)
  // ════════════════════════════════════════════════════════════
  supersedes?: string;               // Previous resolutionId if correcting
  supersededAt?: string;             // When this resolution was superseded
  voidReason?: string;               // Reason if outcome is VOID
}

// ============================================================
// INGESTION PARAMS
// ============================================================

export interface IngestResolutionParams {
  marketId: string;
  region: string;
  outcome: ResolutionOutcome;
  resolvedAt: string;        // ISO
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

// ============================================================
// ID GENERATION
// ============================================================

/**
 * Compute deterministic resolution ID
 * 
 * Properties:
 * - Same resolution always produces same ID
 * - Different outcomes produce different IDs
 * - Re-ingesting same resolution is no-op
 */
export function computeResolutionId(
  marketId: string,
  outcome: ResolutionOutcome,
  resolvedAt: string
): string {
  const input = `${marketId}|${outcome}|${resolvedAt}`;
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Convert outcome string to numeric value for scoring
 */
export function outcomeToNumeric(outcome: ResolutionOutcome): 1 | 0 | null {
  switch (outcome) {
    case "YES": return 1;
    case "NO": return 0;
    case "VOID": return null;
  }
}