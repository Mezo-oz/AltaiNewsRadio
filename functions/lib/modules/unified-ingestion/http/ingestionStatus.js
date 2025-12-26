"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestionStatus = void 0;
const https_1 = require("firebase-functions/v2/https");
const context_1 = require("../context");
const sourceRegistry_1 = require("../sources/sourceRegistry");
const telegramRegistry_1 = require("../sources/telegramRegistry");
const constants_1 = require("../core/constants");
/**
 * Get ingestion status and history
 */
exports.ingestionStatus = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, context_1.handleCors)(res, req.method))
        return;
    const db = (0, context_1.getDb)();
    try {
        // Get latest runs by source
        const latestSnap = await db.ref('ingestion_runs/latest').once('value');
        const latest = latestSnap.val() || {};
        // Get article counts by region
        const regionCounts = {};
        for (const region of Object.keys(constants_1.REGION_KEYWORDS)) {
            const countSnap = await db.ref(`articles_by_region/${region}`).once('value');
            regionCounts[region] = countSnap.numChildren();
        }
        // Get total article count
        const totalSnap = await db.ref('articles').once('value');
        const totalCount = totalSnap.numChildren();
        res.json({
            totalArticles: totalCount,
            articlesByRegion: regionCounts,
            latestIngestionRuns: Object.entries(latest).map(([source, run]) => {
                var _a, _b;
                return ({
                    source,
                    completedAt: run.completedAt,
                    articlesIngested: (_a = run.stats) === null || _a === void 0 ? void 0 : _a.articlesIngested,
                    totalWords: (_b = run.stats) === null || _b === void 0 ? void 0 : _b.totalWordsIngested
                });
            }),
            sources: {
                rss: Object.entries(sourceRegistry_1.SOURCE_REGISTRY).filter(([_, c]) => c.rssUrl).map(([d, c]) => ({ domain: d, name: c.name })),
                list: Object.entries(sourceRegistry_1.SOURCE_REGISTRY).filter(([_, c]) => c.listUrl).map(([d, c]) => ({ domain: d, name: c.name })),
                telegram: Object.entries(telegramRegistry_1.TELEGRAM_CHANNELS).map(([u, c]) => ({ username: u, name: c.name }))
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=ingestionStatus.js.map