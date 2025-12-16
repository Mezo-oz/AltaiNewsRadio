"use strict";
/**
 * BACKFILL: Add assessmentRole to existing articles
 *
 * Run once to migrate existing articles in Firebase.
 *
 * Usage:
 *   firebase deploy --only functions:backfillAssessmentRole
 *   curl https://backfillassessmentrole-YOUR-PROJECT.cloudfunctions.net/backfillAssessmentRole?key=YOUR_KEY
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.backfillAssessmentRoleByRegion = exports.backfillAssessmentRole = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
// 🔒 ROLE MAPPING - Same logic as getAssessmentRole() in unified-ingestion.ts
function getDefaultAssessmentRole(sourceType, sourceDomain) {
    // Check specific domains first
    if (sourceDomain) {
        const domain = sourceDomain.toLowerCase();
        // Primary Analysis sources
        if (domain.includes('understandingwar.org') ||
            domain.includes('isw') ||
            domain.includes('criticalthreats.org') ||
            domain.includes('csis.org') ||
            domain.includes('rusi.org') ||
            domain.includes('gov.uk')) {
            return 'primary_analysis';
        }
        // Telegram = confirmation only
        if (domain.includes('t.me') || domain.includes('telegram')) {
            return 'confirmation_only';
        }
        // Market platforms = market context
        if (domain.includes('polymarket') ||
            domain.includes('metaculus') ||
            domain.includes('manifold') ||
            domain.includes('predictit') ||
            domain.includes('kalshi')) {
            return 'market_context';
        }
    }
    // Fall back to sourceType
    switch (sourceType) {
        case 'analysis':
        case 'government':
            return 'primary_analysis';
        case 'wire':
        case 'news':
            return 'primary_reporting';
        case 'telegram':
            return 'confirmation_only';
        default:
            return 'primary_reporting';
    }
}
exports.backfillAssessmentRole = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
}, async (req, res) => {
    // Simple API key check
    const apiKey = req.query.key || req.headers['x-api-key'];
    const expectedKey = process.env.INGESTION_API_KEY || 'backfill-key';
    if (apiKey !== expectedKey) {
        res.status(401).json({ error: 'Unauthorized. Provide ?key=YOUR_KEY' });
        return;
    }
    const db = (0, utils_1.getDb)();
    const dryRun = req.query.dry === 'true';
    const limit = parseInt(req.query.limit) || 1000;
    firebase_functions_1.logger.info(`[Backfill] Starting assessmentRole backfill (dryRun=${dryRun}, limit=${limit})`);
    const stats = {
        scanned: 0,
        updated: 0,
        skipped: 0,
        errors: 0,
        byRole: {},
    };
    try {
        // Get all articles
        const articlesSnap = await db.ref('articles').limitToFirst(limit).once('value');
        if (!articlesSnap.exists()) {
            res.json({ message: 'No articles found', stats });
            return;
        }
        const articles = articlesSnap.val();
        const articleIds = Object.keys(articles);
        firebase_functions_1.logger.info(`[Backfill] Found ${articleIds.length} articles to process`);
        for (const articleId of articleIds) {
            stats.scanned++;
            try {
                const article = articles[articleId];
                // Skip if already has assessmentRole
                if (article.assessmentRole) {
                    stats.skipped++;
                    continue;
                }
                // Determine role based on sourceType and domain
                const role = getDefaultAssessmentRole(article.sourceType || 'news', article.sourceDomain || article.url);
                stats.byRole[role] = (stats.byRole[role] || 0) + 1;
                if (!dryRun) {
                    await db.ref(`articles/${articleId}/assessmentRole`).set(role);
                }
                stats.updated++;
                // Log progress every 100
                if (stats.scanned % 100 === 0) {
                    firebase_functions_1.logger.info(`[Backfill] Progress: ${stats.scanned}/${articleIds.length}`);
                }
            }
            catch (error) {
                stats.errors++;
                firebase_functions_1.logger.error(`[Backfill] Error on ${articleId}:`, error.message);
            }
        }
        firebase_functions_1.logger.info(`[Backfill] Complete:`, stats);
        res.json({
            success: true,
            dryRun,
            stats,
            message: dryRun
                ? 'Dry run complete. Run with ?dry=false to apply changes.'
                : 'Backfill complete.'
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Backfill] Fatal error:', error);
        res.status(500).json({ error: error.message, stats });
    }
});
/**
 * Backfill by region index (faster for large datasets)
 */
exports.backfillAssessmentRoleByRegion = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
}, async (req, res) => {
    const apiKey = req.query.key || req.headers['x-api-key'];
    const expectedKey = process.env.INGESTION_API_KEY || 'backfill-key';
    if (apiKey !== expectedKey) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    const db = (0, utils_1.getDb)();
    const region = req.query.region || 'ukraine';
    const dryRun = req.query.dry === 'true';
    const limit = parseInt(req.query.limit) || 500;
    firebase_functions_1.logger.info(`[Backfill] Starting for region=${region} (dryRun=${dryRun})`);
    const stats = {
        scanned: 0,
        updated: 0,
        skipped: 0,
        errors: 0,
        byRole: {},
    };
    try {
        // Get article IDs for this region
        const indexSnap = await db.ref(`articles_by_region/${region}`)
            .limitToFirst(limit)
            .once('value');
        if (!indexSnap.exists()) {
            res.json({ message: `No articles found for region ${region}`, stats });
            return;
        }
        const articleIds = Object.keys(indexSnap.val());
        firebase_functions_1.logger.info(`[Backfill] Found ${articleIds.length} articles for ${region}`);
        for (const articleId of articleIds) {
            stats.scanned++;
            try {
                const articleSnap = await db.ref(`articles/${articleId}`).once('value');
                if (!articleSnap.exists()) {
                    stats.skipped++;
                    continue;
                }
                const article = articleSnap.val();
                if (article.assessmentRole) {
                    stats.skipped++;
                    continue;
                }
                const role = getDefaultAssessmentRole(article.sourceType || 'news', article.sourceDomain || article.url);
                stats.byRole[role] = (stats.byRole[role] || 0) + 1;
                if (!dryRun) {
                    await db.ref(`articles/${articleId}/assessmentRole`).set(role);
                }
                stats.updated++;
            }
            catch (error) {
                stats.errors++;
                firebase_functions_1.logger.error(`[Backfill] Error on ${articleId}:`, error.message);
            }
        }
        res.json({
            success: true,
            region,
            dryRun,
            stats,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Backfill] Fatal error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=backfill-assessment-role.js.map