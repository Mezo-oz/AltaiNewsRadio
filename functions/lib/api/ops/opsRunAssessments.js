"use strict";
/**
 * OPS-ONLY ASSESSMENT TRIGGER
 *
 * This endpoint is ops-only and intentionally bypasses user auth.
 * It is part of the CONTROL PLANE, not the DATA PLANE.
 *
 * Authorization: X-Ops-Key header must match OPS_SECRET
 *
 * Does NOT use:
 * - Firebase Auth
 * - API keys
 * - Subscriptions
 * - Authorization header
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.opsRunAssessments = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const temporal_validity_guard_1 = require("../../modules/temporal-validity-guard");
const assessment_runner_1 = require("../../modules/deep-assessment-v4/assessment-runner");
const assessment_data_1 = require("../../modules/assessment-data");
const abstention_gate_1 = require("../../modules/deep-assessment-v4/abstention-gate");
const market_utils_1 = require("../../modules/deep-assessment-v4/market-utils");
const replay_1 = require("../../modules/replay");
const OPS_SECRET = (0, params_1.defineSecret)('OPS_SECRET');
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_MARKETS_CHECKED = 25; // Ops safety cap - guarantees termination
exports.opsRunAssessments = (0, https_1.onRequest)({
    cors: false,
    memory: '2GiB',
    timeoutSeconds: 540,
    secrets: [OPS_SECRET, geminiApiKey]
}, async (req, res) => {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    // ═══════════════════════════════════════════════════════════════════════════
    // OPS AUTH - X-Ops-Key header only, no Firebase/API key auth
    // ═══════════════════════════════════════════════════════════════════════════
    const opsKey = req.headers['x-ops-key'];
    if (!opsKey || opsKey !== OPS_SECRET.value()) {
        firebase_functions_1.logger.warn('[OPS] Unauthorized access attempt', {
            hasKey: !!opsKey,
            ip: req.ip
        });
        res.status(403).json({ error: 'Forbidden' });
        return;
    }
    const region = (req.query.region || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region));
    const force = req.query.force === 'true' || ((_b = req.body) === null || _b === void 0 ? void 0 : _b.force) === true;
    const limit = parseInt(req.query.limit || ((_c = req.body) === null || _c === void 0 ? void 0 : _c.limit), 10) || MAX_MARKETS_CHECKED;
    if (!region) {
        res.status(400).json({ error: 'Missing required query param: region' });
        return;
    }
    firebase_functions_1.logger.info('[OPS] Assessment run started', { region });
    const db = (0, utils_1.getDb)();
    const stats = {
        marketsChecked: 0,
        marketsSkipped: 0,
        marketsAssessed: 0,
        skippedEmptyContext: 0,
        cappedEarly: false,
        errors: []
    };
    try {
        // Load all markets for region
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const marketsData = marketsSnap.val() || {};
        const markets = Object.entries(marketsData)
            .map(([id, data]) => (Object.assign({ id }, data)))
            .filter(m => !m.resolution); // Skip resolved markets
        const totalMarkets = markets.length;
        for (const market of markets) {
            // ═══════════════════════════════════════════════════════════════════
            // FIX 2: Ops safety cap - guarantees termination
            // ═══════════════════════════════════════════════════════════════════
            const effectiveCap = Math.min(limit, MAX_MARKETS_CHECKED);
            if (stats.marketsChecked >= effectiveCap) {
                firebase_functions_1.logger.info('[OPS] Reached ops cap, stopping early', {
                    region,
                    cap: effectiveCap,
                    totalMarkets
                });
                stats.cappedEarly = true;
                break;
            }
            stats.marketsChecked++;
            try {
                // ═══════════════════════════════════════════════════════════════════
                // ELIGIBILITY CHECK - reuse existing logic
                // ═══════════════════════════════════════════════════════════════════
                // Check if assessment is fresh (skip if less than 24h old)
                // force=true bypasses this check
                const existingDeep = market.deepAssessment;
                const isFresh = (existingDeep === null || existingDeep === void 0 ? void 0 : existingDeep.storedAt) &&
                    (Date.now() - existingDeep.storedAt) < STALE_THRESHOLD_MS;
                if (isFresh && !force) {
                    stats.marketsSkipped++;
                    continue;
                }
                // Temporal validity check
                const temporalCheck = (0, temporal_validity_guard_1.checkTemporalValidity)({
                    question: market.question || market.title,
                    endDate: market.endDate,
                    id: market.id,
                    slug: market.slug
                });
                if (!temporalCheck.canProceed) {
                    stats.marketsSkipped++;
                    continue;
                }
                // Pre-assessment abstention check
                const marketQuestion = market.question || market.title || '';
                const context = await (0, assessment_data_1.buildAssessmentContext)(region, marketQuestion, { opsMode: true });
                // ═══════════════════════════════════════════════════════════════════
                // FIX 1: Empty-context terminal skip - guarantees no hang
                // ═══════════════════════════════════════════════════════════════════
                const contextIsEmpty = (context.totalArticles === 0 &&
                    context.tier1Articles.length === 0 &&
                    context.tier2Articles.length === 0 &&
                    context.tier3Articles.length === 0 &&
                    context.sourcesCovered.length === 0);
                if (contextIsEmpty) {
                    firebase_functions_1.logger.info('[OPS] Skipping market due to empty context', {
                        marketId: market.id,
                        region,
                        reason: 'no articles, no sources'
                    });
                    stats.marketsSkipped++;
                    stats.skippedEmptyContext++;
                    continue;
                }
                const marketResolutionTime = market.endDate ? new Date(market.endDate).getTime() : null;
                const hoursUntilResolution = marketResolutionTime ? (marketResolutionTime - Date.now()) / 3600000 : null;
                const abstentionCheck = (0, abstention_gate_1.checkPreAssessmentAbstention)(market.id, region, marketQuestion, context, hoursUntilResolution);
                if (abstentionCheck.decision === 'ABSTAIN') {
                    stats.marketsSkipped++;
                    continue;
                }
                // ═══════════════════════════════════════════════════════════════════
                // RUN ASSESSMENT - market is eligible
                // ═══════════════════════════════════════════════════════════════════
                const intelligence = (0, assessment_data_1.formatContextForBLUF)(context);
                const polymarketProb = ((_e = (_d = market.outcomes) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.price)
                    ? Math.round(market.outcomes[0].price * 100)
                    : 50;
                const marketDeadline = market.deadline || market.endDate || null;
                const assessment = await (0, assessment_runner_1.runV4Assessment)(market.id, marketQuestion, marketDeadline, region, polymarketProb, context, intelligence, geminiApiKey.value());
                // Store results
                const scrubbedAssessment = (0, market_utils_1.scrubNonFiniteNumbers)(assessment);
                await db.ref(`polymarketMarkets/${region}/${market.id}/deepAssessment`).set(Object.assign(Object.assign({}, scrubbedAssessment), { storedAt: Date.now() }));
                // ═══════════════════════════════════════════════════════════════════
                // DRIFT MONITORING: Record assessment run for observability
                // ═══════════════════════════════════════════════════════════════════
                try {
                    await (0, replay_1.recordAssessmentRun)({
                        marketId: market.id,
                        region,
                        baseRate: polymarketProb,
                        delta: scrubbedAssessment._delta || 0,
                        finalProb: scrubbedAssessment.probability || polymarketProb,
                        confidence: scrubbedAssessment.confidence || 'medium',
                        evidenceCount: context.totalArticles || 0,
                        tierCounts: {
                            tier1: ((_f = context.tier1Articles) === null || _f === void 0 ? void 0 : _f.length) || 0,
                            tier2: ((_g = context.tier2Articles) === null || _g === void 0 ? void 0 : _g.length) || 0,
                            tier3: ((_h = context.tier3Articles) === null || _h === void 0 ? void 0 : _h.length) || 0,
                        },
                        ragStats: {
                            enabled: false,
                            contextCount: 0,
                            retrievalTimeMs: 0,
                        },
                    });
                }
                catch (driftError) {
                    firebase_functions_1.logger.warn('[OPS] Drift monitoring failed', { marketId: market.id, error: driftError });
                }
                stats.marketsAssessed++;
                firebase_functions_1.logger.info('[OPS] Market assessed', { marketId: market.id, region });
            }
            catch (marketError) {
                stats.errors.push(`${market.id}: ${marketError.message}`);
                firebase_functions_1.logger.error('[OPS] Market assessment failed', {
                    marketId: market.id,
                    error: marketError.message
                });
            }
        }
        // ═══════════════════════════════════════════════════════════════════
        // FIX 3: Guaranteed final response - always returns JSON
        // ═══════════════════════════════════════════════════════════════════
        firebase_functions_1.logger.info('[OPS] Assessment run completed', {
            region,
            marketsChecked: stats.marketsChecked,
            marketsSkipped: stats.marketsSkipped,
            marketsAssessed: stats.marketsAssessed,
            skippedEmptyContext: stats.skippedEmptyContext,
            cappedEarly: stats.cappedEarly,
            errorCount: stats.errors.length
        });
        res.json(Object.assign(Object.assign(Object.assign({ marketsChecked: stats.marketsChecked, marketsSkipped: stats.marketsSkipped, marketsAssessed: stats.marketsAssessed }, (stats.skippedEmptyContext > 0 && { skippedEmptyContext: stats.skippedEmptyContext })), (stats.cappedEarly && { cappedEarly: true, cap: MAX_MARKETS_CHECKED })), (stats.errors.length > 0 && { errors: stats.errors })));
        return;
    }
    catch (error) {
        firebase_functions_1.logger.error('[OPS] Assessment run failed', { region, error: error.message });
        res.status(500).json({ error: error.message });
        return;
    }
});
//# sourceMappingURL=opsRunAssessments.js.map