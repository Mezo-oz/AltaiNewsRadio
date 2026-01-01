/**
 * Non-Canonical Sink Detector (MEMORY-SAFE v4.2 — DELTA-BASED ALERTS)
 *
 * CRITICAL: This version uses ZERO snap.val() calls on large trees.
 * All iteration is streaming via snap.forEach() and snap.numChildren().
 *
 * v4.2 CHANGES:
 * - Delta-based alerting (only alert on NEW violations)
 * - Severity thresholds (WARNING vs CRITICAL)
 * - 30-minute window for "recent" (not 24h)
 * - Clear separation of recent vs legacy/sampled data in messages
 *
 * Allowed paths ONLY:
 * - osint_packets/telegram (bad sink)
 * - osint_packets/{region}/packets (nested bad sink)
 *
 * FORBIDDEN:
 * - osint_packets/{region} directly (contains mixed nodes, will OOM)
 * - snap.val() anywhere on large trees
 * - Object.keys(), JSON.stringify, spread operators
 *
 * @version 4.2.0 - Delta-based alerts + severity
 */
export declare const injectBadSinkTest: import("firebase-functions/v2/https").HttpsFunction;
export declare const nonCanonicalSinkDetector: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * GET /checkBadSinks
 *
 * MEMORY-SAFE GUARANTEES:
 * - ZERO snap.val() on large trees
 * - ZERO Object.keys() or JSON materialization
 * - ONLY reads: osint_packets/telegram, osint_packets/{region}/packets
 * - NEVER reads osint_packets/{region} directly
 * - All iteration via snap.forEach()
 * - Runs reliably in 256MiB
 */
export declare const checkBadSinks: import("firebase-functions/v2/https").HttpsFunction;
/**
 * GET /migrationStatus
 * Quick check — only counts nested /packets paths
 * Does NOT read canonical paths (to avoid mixed node issues)
 */
export declare const migrationStatus: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=nonCanonicalSinkDetector.d.ts.map