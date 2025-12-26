"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.testExtract = void 0;
const https_1 = require("firebase-functions/v2/https");
const context_1 = require("../context");
const sourceRegistry_1 = require("../sources/sourceRegistry");
const extractArticle_1 = require("../extraction/extractArticle");
/**
 * Test extraction without storing
 */
exports.testExtract = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 60 }, async (req, res) => {
    if ((0, context_1.handleCors)(res, req.method))
        return;
    const url = req.query.url;
    if (!url) {
        res.status(400).json({ error: 'Missing url parameter' });
        return;
    }
    try {
        // Find matching source config
        const domain = new URL(url).hostname.replace(/^www\./, '');
        const config = sourceRegistry_1.SOURCE_REGISTRY[domain] || sourceRegistry_1.SOURCE_REGISTRY[domain.split('.').slice(-2).join('.')];
        if (!config) {
            res.status(400).json({
                error: `Unknown source domain: ${domain}`,
                availableSources: Object.keys(sourceRegistry_1.SOURCE_REGISTRY)
            });
            return;
        }
        const article = await (0, extractArticle_1.extractArticle)(url, config);
        if (!article) {
            res.status(422).json({ error: 'Extraction failed - could not extract content' });
            return;
        }
        res.json({
            success: true,
            article: {
                source: article.source,
                title: article.title,
                wordCount: article.wordCount,
                regions: article.regions,
                reliability: article.reliability,
                reliabilityTier: article.reliabilityTier,
                publishedAt: article.publishedAt,
                audit: article.audit,
                // Show full text preview (first 2000 chars) + indicator of total length
                fullTextPreview: article.fullText.substring(0, 2000),
                fullTextTotalChars: article.fullText.length,
                fullTextTotalWords: article.wordCount
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=testExtract.js.map