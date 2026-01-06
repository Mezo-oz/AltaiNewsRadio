"use strict";
/**
 * DEEP ASSESSMENT V4 - HTTP ENDPOINTS
 *
 * Firebase Cloud Function endpoints for V4 assessments.
 *
 * @version 4.4
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.batchDeepAssessV4 = exports.deepAssessV4 = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const requireApiKey_1 = require("../../api/auth/requireApiKey");
const assessment_data_1 = require("../assessment-data");
const temporal_validity_guard_1 = require("../temporal-validity-guard");
const precursor_1 = require("../precursor");
const assessment_runner_1 = require("./assessment-runner");
const fallback_generator_1 = require("./fallback-generator");
const market_utils_1 = require("./market-utils");
const abstention_gate_1 = require("./abstention-gate");
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)('API_KEYS_FIRESTORE_DB_ID');
// ═══════════════════════════════════════════════════════════════════════════════
// SINGLE ASSESSMENT ENDPOINT
// ═══════════════════════════════════════════════════════════════════════════════
exports.deepAssessV4 = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 180,
    secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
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
        const result = await runSingleAssessment(db, region, marketId, geminiApiKey.value());
        res.json(result);
    }
    catch (error) {
        firebase_functions_1.logger.error('[V4] Assessment failed', { error: error.message });
        res.status(500).json({ error: error.message || 'Assessment failed' });
    }
});
// ═══════════════════════════════════════════════════════════════════════════════
// BATCH ASSESSMENT ENDPOINT
// ═══════════════════════════════════════════════════════════════════════════════
exports.batchDeepAssessV4 = (0, https_1.onRequest)({
    cors: true,
    memory: '2GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
    if (!scopes.assessments) {
        res.status(403).json({ error: "Missing scope: assessments" });
        return;
    }
    try {
        const { region, marketIds } = req.body;
        if (!region || !marketIds || !Array.isArray(marketIds)) {
            res.status(400).json({ error: 'Missing region or marketIds array' });
            return;
        }
        const results = [];
        for (const marketId of marketIds.slice(0, 10)) {
            try {
                const result = await runSingleAssessment(db, region, marketId, geminiApiKey.value());
                results.push({ marketId, success: true, data: result });
            }
            catch (error) {
                results.push({ marketId, success: false, error: error.message });
            }
        }
        res.json({ results, processed: results.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V4 Batch] Failed', { error: error.message });
        res.status(500).json({ error: error.message });
    }
});
// ═══════════════════════════════════════════════════════════════════════════════
// CORE ASSESSMENT LOGIC
// ═══════════════════════════════════════════════════════════════════════════════
async function runSingleAssessment(db, region, marketId, apiKey) {
    var _a, _b;
    // Load market
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    if (!market)
        throw new Error('Market not found');
    // Temporal validity check
    const temporalCheck = (0, temporal_validity_guard_1.checkTemporalValidity)({
        question: market.question || market.title,
        endDate: market.endDate,
        id: marketId,
        slug: market.slug
    });
    if (!temporalCheck.canProceed) {
        return (0, temporal_validity_guard_1.createPastDatedMarketResponse)(temporalCheck, { id: marketId, slug: market.slug, question: market.question });
    }
    // Normalize inputs
    const marketQuestion = market.question || market.title || '';
    const normalizedRegion = region.toLowerCase().trim();
    const marketDeadline = market.deadline || market.endDate || null;
    const polymarketProb = ((_b = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.price) ? Math.round(market.outcomes[0].price * 100) : 50;
    const marketResolutionTime = market.endDate ? new Date(market.endDate).getTime() : null;
    // Build context
    const context = await (0, assessment_data_1.buildAssessmentContext)(region, marketQuestion);
    const intelligence = (0, assessment_data_1.formatContextForBLUF)(context);
    // Pre-assessment abstention check
    const hoursUntilResolution = marketResolutionTime ? (marketResolutionTime - Date.now()) / 3600000 : null;
    const abstentionCheck = (0, abstention_gate_1.checkPreAssessmentAbstention)(marketId, region, marketQuestion, context, hoursUntilResolution);
    if (abstentionCheck.decision === 'ABSTAIN') {
        return { status: 'ABSTAINED', reason: abstentionCheck.reason, code: abstentionCheck.abstentionCode };
    }
    // Build packets from context
    const allArticles = [
        ...(context.tier1Articles || []),
        ...(context.tier2Articles || []),
        ...(context.tier3Articles || [])
    ];
    const packets = allArticles.map(a => ({
        id: a.id,
        source: a.source || 'unknown',
        text: a.fullText || a.title || '',
        url: a.url,
        timestamp: a.publishedAt,
        sourceType: a.sourceType,
        reliability: a.reliability
    }));
    // Precursor gate
    const precursorGateResult = (0, precursor_1.evaluatePrecursorGate)({
        marketId,
        region,
        marketQuestion,
        marketResolutionTime,
        contextStats: abstentionCheck.contextStats || {
            articles: allArticles.length,
            words: context.totalWords || 0,
            sourcesObserved: new Set(allArticles.map(a => a.source)).size,
            knownSources: 0
        },
        packets,
        preAssessmentPassed: true
    });
    (0, precursor_1.logPrecursorGateResult)(marketId, region, precursorGateResult);
    // Handle tier=NONE with fallback
    if (!precursorGateResult.canProceed) {
        return await handleFallbackPath(db, marketId, region, marketQuestion, polymarketProb, marketResolutionTime, precursorGateResult);
    }
    // Run full V4 assessment
    const assessment = await (0, assessment_runner_1.runV4Assessment)(marketId, marketQuestion, marketDeadline, region, polymarketProb, context, intelligence, apiKey);
    // Store results
    const scrubbedAssessment = (0, market_utils_1.scrubNonFiniteNumbers)(assessment);
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(Object.assign(Object.assign({}, scrubbedAssessment), { storedAt: Date.now() }));
    return scrubbedAssessment;
}
// ═══════════════════════════════════════════════════════════════════════════════
// FALLBACK PATH HANDLER
// ═══════════════════════════════════════════════════════════════════════════════
async function handleFallbackPath(db, marketId, region, marketQuestion, polymarketProb, marketResolutionTime, precursorGateResult) {
    // Check cache
    const existing = (await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value')).val();
    if ((existing === null || existing === void 0 ? void 0 : existing.fallbackUsed) === true) {
        const cacheCheck = shouldRegenerateFallback(existing, precursorGateResult, marketResolutionTime);
        if (!cacheCheck.shouldRegenerate) {
            firebase_functions_1.logger.info('[V4] Fallback cache hit', { marketId });
            return Object.assign(Object.assign({}, existing), { _cached: true });
        }
    }
    // Generate fallback
    const signals = precursorGateResult.signals || [];
    const evidenceMass = precursorGateResult.evidenceMass;
    const netDirection = (evidenceMass === null || evidenceMass === void 0 ? void 0 : evidenceMass.netDirection) || 'NEUTRAL';
    const fallbackResult = (0, fallback_generator_1.generateFallbackForecast)(marketId, region, marketQuestion, signals.length, netDirection);
    if (fallbackResult.success) {
        const hoursToDeadline = marketResolutionTime ? (marketResolutionTime - Date.now()) / 3600000 : Infinity;
        const assessmentData = Object.assign(Object.assign({}, fallbackResult), { marketQuestion, polymarketProbability: polymarketProb, storedAt: Date.now(), _fallbackMeta: { signalCount: signals.length, hoursToDeadline: Math.round(hoursToDeadline * 10) / 10 } });
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessmentData);
        return fallbackResult;
    }
    return (0, precursor_1.createPrecursorAbstentionResponse)(marketId, region, precursorGateResult);
}
function shouldRegenerateFallback(existing, precursorResult, marketResolutionTime) {
    var _a, _b, _c, _d, _e;
    const now = Date.now();
    const existingTimestamp = existing.timestamp || existing.storedAt || 0;
    const ageHours = (now - existingTimestamp) / 3600000;
    // Too old
    if (ageHours > 24)
        return { shouldRegenerate: true, reason: 'age > 24h' };
    // Signal count changed
    const existingSignalCount = (_b = (_a = existing._fallbackMeta) === null || _a === void 0 ? void 0 : _a.signalCount) !== null && _b !== void 0 ? _b : -1;
    const currentSignalCount = ((_c = precursorResult.signals) === null || _c === void 0 ? void 0 : _c.length) || 0;
    if (currentSignalCount !== existingSignalCount) {
        return { shouldRegenerate: true, reason: 'signal count changed' };
    }
    // Decay threshold crossed
    const hoursToDeadline = marketResolutionTime ? (marketResolutionTime - now) / 3600000 : Infinity;
    const existingHoursToDeadline = (_e = (_d = existing._fallbackMeta) === null || _d === void 0 ? void 0 : _d.hoursToDeadline) !== null && _e !== void 0 ? _e : Infinity;
    const thresholds = [168, 72, 24, 6];
    const currentThreshold = thresholds.find(t => hoursToDeadline <= t) || Infinity;
    const existingThreshold = thresholds.find(t => existingHoursToDeadline <= t) || Infinity;
    if (currentThreshold !== existingThreshold) {
        return { shouldRegenerate: true, reason: 'decay threshold crossed' };
    }
    return { shouldRegenerate: false, reason: 'cache valid' };
}
//# sourceMappingURL=endpoints.js.map