"use strict";
/**
 * ASSESSMENT HARDENING - ELIGIBILITY TYPES
 *
 * Types for assessment eligibility and cost gating.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ELIGIBILITY_THRESHOLDS = exports.DEFAULT_ASSESSMENT_POLICY = void 0;
exports.getFallbackCountKey = getFallbackCountKey;
exports.getFallbackCountPath = getFallbackCountPath;
exports.DEFAULT_ASSESSMENT_POLICY = {
    minEvidenceMassToAssess: 0.25,
    maxFallbackAssessmentsPerWeek: 1,
    allowFallback: true,
    minHoursBetweenAssessments: 6,
    minSourceDiversity: 0.2
};
// ═══════════════════════════════════════════════════════════════════════════════
// THRESHOLDS
// ═══════════════════════════════════════════════════════════════════════════════
exports.ELIGIBILITY_THRESHOLDS = {
    MIN_EVIDENCE_MASS: 0.25,
    MIN_EVIDENCE_MASS_TRIAGE: 0.10,
    MIN_SOURCE_DIVERSITY: 0.2,
    MAX_DAYS_STALE: 7,
    MIN_RECENT_PACKETS: 2,
    RECENT_WINDOW_HOURS: 72
};
// ═══════════════════════════════════════════════════════════════════════════════
// FALLBACK ENFORCEMENT
// ═══════════════════════════════════════════════════════════════════════════════
function getFallbackCountKey(marketId, date = new Date()) {
    const year = date.getFullYear();
    const oneJan = new Date(year, 0, 1);
    const numberOfDays = Math.floor((date.getTime() - oneJan.getTime()) / (24 * 60 * 60 * 1000));
    const weekNumber = Math.ceil((numberOfDays + oneJan.getDay() + 1) / 7);
    const weekStr = weekNumber.toString().padStart(2, '0');
    return `${marketId}:${year}-W${weekStr}`;
}
function getFallbackCountPath(weekKey) {
    return `fallback_counts/${weekKey.replace(':', '/')}`;
}
//# sourceMappingURL=types-eligibility.js.map