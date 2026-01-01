/**
 * BACKFILL: Add assessmentRole to existing articles
 *
 * Run once to migrate existing articles in Firebase.
 *
 * Usage:
 *   firebase deploy --only functions:backfillAssessmentRole
 *   curl https://backfillassessmentrole-YOUR-PROJECT.cloudfunctions.net/backfillAssessmentRole?key=YOUR_KEY
 */
export declare const backfillAssessmentRole: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Backfill by region index (faster for large datasets)
 */
export declare const backfillAssessmentRoleByRegion: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=backfill-assessment-role.d.ts.map