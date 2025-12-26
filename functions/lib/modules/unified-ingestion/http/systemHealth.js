"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemHealth = void 0;
const https_1 = require("firebase-functions/v2/https");
const context_1 = require("../context");
/**
 * Global health summary - single glance system status
 */
exports.systemHealth = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a;
    if ((0, context_1.handleCors)(res, req.method))
        return;
    const db = (0, context_1.getDb)();
    try {
        const now = Date.now();
        const categories = ['wire', 'news', 'analysis', 'telegram'];
        const failingCategories = [];
        const categoryStatus = {};
        // Check each category
        for (const category of categories) {
            const snap = await db.ref(`system/ingestion/lastRunByCategory/${category}`).once('value');
            const data = snap.val();
            if (!data) {
                failingCategories.push(category);
                categoryStatus[category] = { status: 'never_run', stale: true };
                continue;
            }
            const isStale = (now - data.timestamp) > (data.staleAfterMs || 28 * 60 * 60 * 1000);
            const isFailed = data.status === 'failed' || data.status === 'low_coverage';
            categoryStatus[category] = {
                status: data.status,
                lastRun: data.timestamp,
                ageHours: Math.round((now - data.timestamp) / (1000 * 60 * 60) * 10) / 10,
                stale: isStale,
                articlesIngested: data.articlesIngested
            };
            if (isStale || isFailed) {
                failingCategories.push(category);
            }
        }
        // Check tier1 presence in last 24h
        // Use category heartbeats (wire + analysis) since they contain tier1 sources
        // This is more reliable than looking up by source name which has key format issues
        let tier1Present = false;
        const wireStatus = categoryStatus['wire'];
        const analysisStatus = categoryStatus['analysis'];
        // Wire services (Reuters, AP) are tier1
        if (wireStatus &&
            wireStatus.status === 'success' &&
            !wireStatus.stale &&
            wireStatus.articlesIngested > 0) {
            tier1Present = true;
        }
        // Analysis sources (ISW) are tier1
        if (analysisStatus &&
            analysisStatus.status === 'success' &&
            !analysisStatus.stale &&
            analysisStatus.articlesIngested > 0) {
            tier1Present = true;
        }
        if (!tier1Present) {
            failingCategories.push('tier1_missing');
        }
        // Get last assessment time
        const assessmentSnap = await db.ref('assessmentHistory').limitToLast(1).once('value');
        const lastAssessment = assessmentSnap.val();
        let lastAssessmentTime = null;
        if (lastAssessment) {
            const firstRegion = Object.values(lastAssessment)[0];
            if (firstRegion) {
                const firstMarket = Object.values(firstRegion)[0];
                if (firstMarket) {
                    const assessments = Object.values(firstMarket);
                    if (assessments.length > 0) {
                        lastAssessmentTime = ((_a = assessments[assessments.length - 1]) === null || _a === void 0 ? void 0 : _a.timestamp) || null;
                    }
                }
            }
        }
        // Overall health
        const healthy = failingCategories.length === 0;
        // Write summary for Pi - Firebase doesn't accept null, so omit if not present
        const summary = {
            healthy,
            timestamp: now,
            failingCategories,
            categoryStatus,
            tier1Present
        };
        // Only add lastAssessmentTime if it exists
        if (lastAssessmentTime) {
            summary.lastAssessmentTime = lastAssessmentTime;
        }
        await db.ref('system/ingestion/healthSummary/latest').set(summary);
        res.json(summary);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=systemHealth.js.map