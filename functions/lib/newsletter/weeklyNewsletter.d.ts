/**
 * Weekly Newsletter Scheduler
 *
 * Runs every Monday 09:00 UTC
 * Sends personalized newsletter to opted-in users
 *
 * Features:
 * - Duplicate send prevention (per user per week)
 * - Region filtering
 * - Premium-only assessment content
 * - Delivery logging
 * - Unsubscribe link
 *
 * NO LLM - deterministic content aggregation only
 */
export declare const weeklyNewsletter: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=weeklyNewsletter.d.ts.map