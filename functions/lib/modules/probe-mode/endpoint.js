"use strict";
/**
 * PROBE MODE - HTTP ENDPOINT
 *
 * Lightweight pre-assessment probe endpoint.
 * Cost: ~$0.002 per probe vs ~$0.03 per full assessment
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.probeAssessment = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const requireApiKey_1 = require("../../api/auth/requireApiKey");
const assessment_data_1 = require("../assessment-data");
const index_1 = require("./index");
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)('API_KEYS_FIRESTORE_DB_ID');
exports.probeAssessment = (0, https_1.onRequest)({
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 60,
    secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    // API key auth
    const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
    if (!scopes.assessments) {
        res.status(403).json({ error: "Missing scope: assessments" });
        return;
    }
    try {
        const { region, marketId } = req.body || req.query;
        if (!region || !marketId) {
            res.status(400).json({ error: 'Missing region or marketId' });
            return;
        }
        // Fetch market
        const marketSnap = await db.ref(`markets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        if (!market) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        firebase_functions_1.logger.info('[Probe] Starting', { region, marketId, question: market.question });
        // Build context
        const context = await (0, assessment_data_1.buildAssessmentContext)(region, market.question);
        // Get base rate
        const marketType = (0, index_1.inferMarketType)(market.question);
        const baseRate = (0, index_1.getBaseRate)(marketType);
        firebase_functions_1.logger.info('[Probe] Base rate', { marketType, baseRate: baseRate.rate });
        // Build evidence packet from top 5 tier3 articles
        const evidencePacket = context.tier3Articles
            .slice(0, 5)
            .map((article, i) => ({
            id: String(i + 1),
            timestamp: new Date(article.publishedAt || article.fetchedAt).toISOString(),
            sourceType: 'osint',
            reliabilityTier: 3,
            relevance: 'direct',
            summary: (article.fullText || article.title || '').slice(0, 300)
        }));
        // Run probe
        const probe = await (0, index_1.runProbe)({
            marketId,
            question: market.question,
            timeHorizon: market.timeHorizon || '30 days',
            endDate: market.endDate,
            baseRatePrior: baseRate.rate,
            baseRateRationale: baseRate.rationale,
            evidencePacket,
            marketProbability: Math.round((market.probability || 0.5) * 100)
        }, geminiApiKey.value());
        // Evaluate decision
        const decision = (0, index_1.evaluateProbe)(probe, Math.round((market.probability || 0.5) * 100));
        firebase_functions_1.logger.info('[Probe] Complete', {
            marketId,
            baseRate: probe.baseRate,
            delta: probe.delta,
            probeProbability: probe.probeProbability,
            confidence: probe.probeConfidence,
            shouldRunFull: decision.shouldRunFullAssessment,
            reason: decision.reason,
            flags: probe.flags
        });
        res.json({
            probe,
            decision,
            marketType,
            baseRate,
            evidenceCount: evidencePacket.length
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Probe] Failed', { error: error.message, stack: error.stack });
        res.status(500).json({ error: error.message || 'Probe failed' });
    }
});
//# sourceMappingURL=endpoint.js.map