"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledHealthCheck = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const context_1 = require("../context");
const logging_1 = require("../shared/logging");
// NOTE:
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// Unified Telegram ingestion is intentionally disabled.
/**
 * Scheduled health check - runs after all ingestion completes (8 AM UTC)
 */
exports.scheduledHealthCheck = (0, scheduler_1.onSchedule)({ schedule: '0 8 * * *', timeZone: 'UTC', memory: '256MiB', timeoutSeconds: 60 }, async () => {
    context_1.logger.info('[HealthCheck] Running daily health check...');
    const db = (0, context_1.getDb)();
    const now = Date.now();
    const categories = ['wire', 'news', 'analysis', 'telegram'];
    const failingCategories = [];
    // Check each category
    for (const category of categories) {
        const snap = await db.ref(`system/ingestion/lastRunByCategory/${category}`).once('value');
        const data = snap.val();
        if (!data) {
            failingCategories.push(category);
            continue;
        }
        const isStale = (now - data.timestamp) > (data.staleAfterMs || 28 * 60 * 60 * 1000);
        const isFailed = data.status === 'failed' || data.status === 'low_coverage';
        if (isStale || isFailed) {
            failingCategories.push(category);
        }
    }
    // Check tier1 presence - use category heartbeats
    let tier1Present = false;
    const wireSnap = await db.ref('system/ingestion/lastRunByCategory/wire').once('value');
    const analysisSnap = await db.ref('system/ingestion/lastRunByCategory/analysis').once('value');
    const wireData = wireSnap.val();
    const analysisData = analysisSnap.val();
    // Wire (Reuters, AP) or Analysis (ISW) with fresh, successful run = tier1 present
    const wireOk = wireData &&
        wireData.status === 'success' &&
        wireData.articlesIngested > 0 &&
        (now - wireData.timestamp) < (wireData.staleAfterMs || 28 * 60 * 60 * 1000);
    const analysisOk = analysisData &&
        analysisData.status === 'success' &&
        analysisData.articlesIngested > 0 &&
        (now - analysisData.timestamp) < (analysisData.staleAfterMs || 28 * 60 * 60 * 1000);
    tier1Present = wireOk || analysisOk;
    if (!tier1Present) {
        failingCategories.push('tier1_missing');
    }
    const healthy = failingCategories.length === 0;
    // Write summary
    const summary = {
        healthy,
        timestamp: now,
        failingCategories,
        tier1Present
    };
    await db.ref('system/ingestion/healthSummary/latest').set(summary);
    await db.ref(`system/ingestion/healthSummary/history/${new Date().toISOString().split('T')[0]}`).set(summary);
    if (!healthy) {
        context_1.logger.error(`[HealthCheck] SYSTEM UNHEALTHY: ${failingCategories.join(', ')}`);
        await (0, logging_1.alertIngestionFailure)('system', 'health_check_failed', { failingCategories });
    }
    else {
        context_1.logger.info('[HealthCheck] System healthy');
    }
});
//# sourceMappingURL=scheduledHealthCheck.js.map