"use strict";
/**
 * Resolution Types (V1.1)
 *
 * Path: /resolutions/{resolutionId}
 *
 * INVARIANT: Resolutions are append-only and immutable.
 * Corrections create new records with `supersedes` pointer.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeResolutionId = computeResolutionId;
exports.outcomeToNumeric = outcomeToNumeric;
const crypto_1 = require("crypto");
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
function computeResolutionId(marketId, outcome, resolvedAt) {
    const input = `${marketId}|${outcome}|${resolvedAt}`;
    return (0, crypto_1.createHash)("sha256").update(input).digest("hex");
}
/**
 * Convert outcome string to numeric value for scoring
 */
function outcomeToNumeric(outcome) {
    switch (outcome) {
        case "YES": return 1;
        case "NO": return 0;
        case "VOID": return null;
    }
}
//# sourceMappingURL=types.js.map