"use strict";
/**
 * PUBLICATION STATUS
 *
 * FIX #7: Publishing gate for UI vs internal assessments.
 * Some assessments exist internally but don't surface to users.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.decidePublicationStatus = decidePublicationStatus;
exports.setPublicationStatus = setPublicationStatus;
exports.getPublishedAssessments = getPublishedAssessments;
exports.getInternalAssessments = getInternalAssessments;
exports.getPublicationStats = getPublicationStats;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const DEFAULT_PUBLICATION_RULES = {
    minEvidenceMassForPublish: 0.3,
    minSourcesForPublish: 2,
    requireTier1Source: false,
    maxAgeHoursForPublish: 48,
    allowTriagePublish: false,
    allowFallbackPublish: false
};
const RULESET_VERSION = 'v1';
/**
 * Decide publication status for an assessment.
 */
function decidePublicationStatus(context, rules = DEFAULT_PUBLICATION_RULES) {
    const now = new Date().toISOString();
    // Freeze inputs for forensics
    const inputs = {
        rulesetVersion: RULESET_VERSION,
        evidenceMass: context.evidenceMass,
        sourceCount: context.sourceCount,
        hasTier1Source: context.hasTier1Source,
        ageHours: context.ageHours,
        assessmentLevel: context.assessmentLevel
    };
    // Already skipped
    if (context.wasSkipped) {
        return {
            status: 'skipped',
            reason: 'Assessment was skipped due to eligibility',
            decidedAt: now,
            inputs
        };
    }
    // Fallback assessments
    if (context.assessmentLevel === 'fallback' && !rules.allowFallbackPublish) {
        return {
            status: 'internal',
            reason: 'Fallback assessments are internal-only',
            decidedAt: now,
            inputs
        };
    }
    // Triage assessments
    if (context.assessmentLevel === 'triage' && !rules.allowTriagePublish) {
        return {
            status: 'internal',
            reason: 'Triage assessments are internal-only',
            decidedAt: now,
            inputs
        };
    }
    // Evidence mass check
    if (context.evidenceMass < rules.minEvidenceMassForPublish) {
        return {
            status: 'internal',
            reason: `Evidence mass ${context.evidenceMass.toFixed(2)} below threshold ${rules.minEvidenceMassForPublish}`,
            decidedAt: now,
            inputs
        };
    }
    // Source count check
    if (context.sourceCount < rules.minSourcesForPublish) {
        return {
            status: 'internal',
            reason: `Source count ${context.sourceCount} below threshold ${rules.minSourcesForPublish}`,
            decidedAt: now,
            inputs
        };
    }
    // Tier 1 requirement
    if (rules.requireTier1Source && !context.hasTier1Source) {
        return {
            status: 'internal',
            reason: 'No Tier 1 source available',
            decidedAt: now,
            inputs
        };
    }
    // Age check
    if (context.ageHours > rules.maxAgeHoursForPublish) {
        return {
            status: 'internal',
            reason: `Assessment age ${context.ageHours.toFixed(0)}h exceeds max ${rules.maxAgeHoursForPublish}h`,
            decidedAt: now,
            inputs
        };
    }
    // All checks passed
    return {
        status: 'published',
        reason: 'Meets all publication criteria',
        decidedAt: now,
        inputs
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Update publication status for an assessment.
 */
async function setPublicationStatus(marketId, assessmentId, decision) {
    const db = (0, utils_1.getDb)();
    try {
        await db.ref(`assessments/${marketId}/${assessmentId}/publication`).set({
            status: decision.status,
            reason: decision.reason,
            decidedAt: decision.decidedAt,
            publishedAt: decision.status === 'published' ? decision.decidedAt : null,
            // Paper cut #3: Freeze decision inputs
            inputs: decision.inputs || null
        });
        firebase_functions_1.logger.info(`[Publication] ${marketId}/${assessmentId} → ${decision.status}`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Publication] Failed to set status: ${error.message}`);
    }
}
/**
 * Get assessments by publication status.
 */
async function getAssessmentsByStatus(status, marketId) {
    const db = (0, utils_1.getDb)();
    const results = [];
    try {
        const query = marketId ? db.ref(`assessments/${marketId}`) : db.ref('assessments');
        const snap = await query.once('value');
        if (!snap.exists())
            return results;
        const process = (aSnap, mktId) => {
            var _a;
            const pub = (_a = aSnap.val()) === null || _a === void 0 ? void 0 : _a.publication;
            if ((pub === null || pub === void 0 ? void 0 : pub.status) === status) {
                results.push({
                    marketId: mktId,
                    assessmentId: aSnap.key,
                    publicationStatus: status,
                    publicationReason: pub.reason,
                    publishedAt: pub.publishedAt
                });
            }
        };
        if (marketId) {
            snap.forEach((a) => process(a, marketId));
        }
        else {
            snap.forEach((m) => m.forEach((a) => process(a, m.key)));
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Publication] Query failed: ${error.message}`);
    }
    return results;
}
async function getPublishedAssessments(marketId) {
    return getAssessmentsByStatus('published', marketId);
}
async function getInternalAssessments(marketId) {
    return getAssessmentsByStatus('internal', marketId);
}
async function getPublicationStats() {
    const db = (0, utils_1.getDb)();
    const stats = { published: 0, internal: 0, skipped: 0, total: 0 };
    try {
        const snap = await db.ref('assessments').once('value');
        if (!snap.exists())
            return stats;
        snap.forEach((marketSnap) => {
            marketSnap.forEach((assessmentSnap) => {
                var _a;
                const publication = (_a = assessmentSnap.val()) === null || _a === void 0 ? void 0 : _a.publication;
                stats.total++;
                if ((publication === null || publication === void 0 ? void 0 : publication.status) === 'published')
                    stats.published++;
                else if ((publication === null || publication === void 0 ? void 0 : publication.status) === 'internal')
                    stats.internal++;
                else if ((publication === null || publication === void 0 ? void 0 : publication.status) === 'skipped')
                    stats.skipped++;
            });
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Publication] Stats failed: ${error.message}`);
    }
    return stats;
}
//# sourceMappingURL=publication-gate.js.map