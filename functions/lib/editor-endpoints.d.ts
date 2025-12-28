/**
 * Editor Endpoints
 *
 * Admin-only CRUD for map features with audit logging.
 * All mutations go through Cloud Functions - no direct client writes.
 *
 * Data split:
 * - map_features/{id} → public summary (markers)
 * - feature_details/{id} → gated details (text, media, sources)
 * - audit_logs/{autoId} → append-only mutation log
 */
/**
 * Create a new map feature
 *
 * Writes to:
 * - map_features/{id} (public summary)
 * - feature_details/{id} (gated details)
 * - audit_logs (append)
 */
export declare const createFeature: import("firebase-functions/https").HttpsFunction;
/**
 * Update an existing map feature
 *
 * Supports partial updates.
 * Writes diff to audit log.
 */
export declare const updateFeature: import("firebase-functions/https").HttpsFunction;
/**
 * Delete a map feature
 *
 * Removes both map_features and feature_details documents.
 * Records deletion in audit log.
 */
export declare const deleteFeature: import("firebase-functions/https").HttpsFunction;
/**
 * Get feature details (for editor preview)
 * Admin-only to see full data including audit trail
 */
export declare const getFeatureDetails: import("firebase-functions/https").HttpsFunction;
/**
 * List recent audit logs (for admin review)
 */
export declare const getAuditLogs: import("firebase-functions/https").HttpsFunction;
//# sourceMappingURL=editor-endpoints.d.ts.map