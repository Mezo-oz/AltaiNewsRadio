"use strict";
/**
 * Deep Assessment V2 - Canonical BLUF Intelligence Pipeline
 *
 * Architecture:
 * OSINT + Indicators → BLUF Assessment → Red Team → Store
 *                                                    ↓
 *                                          Market Resolves
 *                                                    ↓
 *                                    Post-Resolution Learning
 *
 * Add to: functions/src/modules/deepAssessmentV2.ts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.processMarketResolution = exports.batchDeepAssessV2 = exports.getDeepAssessmentV2 = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const gemini_client_1 = require("./gemini-client");
// Define the secret
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
// ============================================================
// DEEP ASSESSMENT V2 - BLUF Pipeline
// ============================================================
exports.getDeepAssessmentV2 = (0, https_1.onRequest)({
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 120,
    secrets: [geminiApiKey]
}, async (req, res) => {
    var _a, _b, _c, _d;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const region = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region) || req.query.region;
        const marketId = ((_b = req.body) === null || _b === void 0 ? void 0 : _b.marketId) || req.query.marketId;
        if (!region || !marketId) {
            res.status(400).json({ error: 'Missing region or marketId' });
            return;
        }
        firebase_functions_1.logger.info(`[V2] Starting BLUF assessment: ${region}/${marketId}`);
        // 1. Get market data
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        if (!market) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        const marketQuestion = market.question || market.title;
        const polymarketProb = ((_d = (_c = market.outcomes) === null || _c === void 0 ? void 0 : _c[0]) === null || _d === void 0 ? void 0 : _d.price)
            ? Math.round(market.outcomes[0].price * 100)
            : 50;
        // Extract time horizon from question if possible
        const timeHorizon = extractTimeHorizon(marketQuestion);
        firebase_functions_1.logger.info(`[V2] Market: "${marketQuestion}", PM: ${polymarketProb}%`);
        // 2. Gather context data
        const [indicatorsSnap, osintSnap, worldModelSnap] = await Promise.all([
            db.ref(`indicators/${region}`).orderByChild('timestamp').limitToLast(20).once('value'),
            db.ref(`osint_packets/${region}/packets`).orderByChild('timestamp').limitToLast(15).once('value'),
            db.ref(`worldModel/${region}`).once('value')
        ]);
        const indicators = indicatorsSnap.val()
            ? Object.values(indicatorsSnap.val())
            : [];
        const osintPackets = osintSnap.val()
            ? Object.values(osintSnap.val())
            : [];
        const worldModel = worldModelSnap.val() || {};
        // Format indicator summary with reliability weights
        const indicatorSummary = formatIndicatorSummary(indicators, worldModel, region);
        // Format OSINT summary
        const osintSummary = formatOsintSummary(osintPackets);
        firebase_functions_1.logger.info(`[V2] Context: ${indicators.length} indicators, ${osintPackets.length} OSINT packets`);
        // 3. Calculate base probability from indicators (if you have a Bayesian system)
        const baseProbability = calculateBaseProbability(indicators, polymarketProb);
        // 4. Run BLUF Assessment (Main Layer)
        firebase_functions_1.logger.info('[V2] Running BLUF assessment...');
        const blufAssessment = await (0, gemini_client_1.runBLUFAssessment)(marketQuestion, region, baseProbability, polymarketProb, timeHorizon, indicatorSummary, osintSummary);
        firebase_functions_1.logger.info(`[V2] BLUF complete: ${blufAssessment.probability}%`);
        // 5. Run Red Team Challenge
        firebase_functions_1.logger.info('[V2] Running red team challenge...');
        const redTeam = await (0, gemini_client_1.runRedTeamChallenge)(marketQuestion, blufAssessment);
        firebase_functions_1.logger.info(`[V2] Red team risk: ${redTeam.overallRiskToAssessment}`);
        // 6. Build final assessment object (matching frontend expectations)
        const finalAssessment = {
            // Core probability
            probability: blufAssessment.probability,
            confidence: blufAssessment.confidenceLevel,
            // BLUF and detailed assessment
            bluf: blufAssessment.bluf,
            reasoning: blufAssessment.assessment, // Full 2-3 paragraph analysis
            summary: blufAssessment.bluf, // Alias for backwards compatibility
            // Key Drivers (as string array for simple display)
            keyDrivers: blufAssessment.keyDrivers.map(d => `${d.driver} (${d.direction === 'increase' ? '↑' : '↓'} ${d.confidence} confidence)`),
            // Key Risks (as string array for simple display)
            keyRisks: blufAssessment.keyRisks.map(r => `${r.risk} (${r.likelihood} likelihood)`),
            // Full structured data for advanced displays
            driversStructured: blufAssessment.keyDrivers,
            risksStructured: blufAssessment.keyRisks,
            signposts: blufAssessment.signposts,
            // Stance calculation
            stance: blufAssessment.probability > 55 ? 'YES_LEAN' :
                blufAssessment.probability < 45 ? 'NO_LEAN' : 'NEUTRAL',
            // Red team insights
            redTeam: {
                summary: redTeam.redTeamSummary,
                challenges: redTeam.criticalChallenges,
                risk: redTeam.overallRiskToAssessment
            },
            // Metadata
            timestamp: Date.now(),
            _polymarketProb: polymarketProb,
            _delta: blufAssessment.probability - polymarketProb,
            _model: 'gemini-2.5-pro',
            _version: 'v2-bluf'
        };
        // 7. Save to Firebase
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(finalAssessment);
        // Save to assessment history
        await db.ref(`assessmentHistory/${region}/${marketId}`).push({
            probability: finalAssessment.probability,
            confidence: finalAssessment.confidence,
            polymarketProb: polymarketProb,
            delta: finalAssessment._delta,
            timestamp: finalAssessment.timestamp,
            model: finalAssessment._model
        });
        firebase_functions_1.logger.info(`[V2] Saved: ${finalAssessment.probability}% (Δ${finalAssessment._delta})`);
        res.json({
            success: true,
            assessment: finalAssessment,
            debug: {
                indicatorCount: indicators.length,
                osintCount: osintPackets.length,
                redTeamRisk: redTeam.overallRiskToAssessment
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V2] Assessment error:', error);
        res.status(500).json({
            error: 'Assessment failed',
            message: error.message
        });
    }
});
// ============================================================
// BATCH ASSESSMENT
// ============================================================
exports.batchDeepAssessV2 = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey]
}, async (req, res) => {
    var _a, _b, _c, _d, _e;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const region = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region) || req.query.region;
        const limit = parseInt(((_b = req.body) === null || _b === void 0 ? void 0 : _b.limit) || req.query.limit || '10');
        const delayMs = parseInt(((_c = req.body) === null || _c === void 0 ? void 0 : _c.delay) || req.query.delay || '3000');
        if (!region) {
            res.status(400).json({ error: 'Missing region' });
            return;
        }
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const markets = marketsSnap.val() || {};
        // Sort by volume and take top N
        const marketIds = Object.entries(markets)
            .sort((a, b) => (b[1].volume || 0) - (a[1].volume || 0))
            .slice(0, limit)
            .map(([id]) => id);
        firebase_functions_1.logger.info(`[V2 Batch] Processing ${marketIds.length} markets in ${region}`);
        const results = [];
        for (const marketId of marketIds) {
            try {
                firebase_functions_1.logger.info(`[V2 Batch] Processing ${marketId}...`);
                const market = markets[marketId];
                const marketQuestion = market.question || market.title || marketId;
                const polymarketProb = ((_e = (_d = market.outcomes) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.price)
                    ? Math.round(market.outcomes[0].price * 100)
                    : 50;
                // Get context
                const [indicatorsSnap, osintSnap] = await Promise.all([
                    db.ref(`indicators/${region}`).orderByChild('timestamp').limitToLast(10).once('value'),
                    db.ref(`osint_packets/${region}/packets`).orderByChild('timestamp').limitToLast(10).once('value')
                ]);
                const indicators = indicatorsSnap.val() ? Object.values(indicatorsSnap.val()) : [];
                const osintPackets = osintSnap.val() ? Object.values(osintSnap.val()) : [];
                const indicatorSummary = formatIndicatorSummary(indicators, {}, region);
                const osintSummary = formatOsintSummary(osintPackets);
                const timeHorizon = extractTimeHorizon(marketQuestion);
                // Run BLUF assessment
                const blufAssessment = await (0, gemini_client_1.runBLUFAssessment)(marketQuestion, region, polymarketProb, polymarketProb, timeHorizon, indicatorSummary, osintSummary);
                // Save to Firebase
                const finalAssessment = {
                    probability: blufAssessment.probability,
                    confidence: blufAssessment.confidenceLevel,
                    bluf: blufAssessment.bluf,
                    reasoning: blufAssessment.assessment,
                    keyDrivers: blufAssessment.keyDrivers.map(d => d.driver),
                    keyRisks: blufAssessment.keyRisks.map(r => r.risk),
                    signposts: blufAssessment.signposts,
                    timestamp: Date.now(),
                    _polymarketProb: polymarketProb,
                    _delta: blufAssessment.probability - polymarketProb,
                    _model: 'gemini-2.5-pro',
                    _version: 'v2-bluf'
                };
                await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(finalAssessment);
                results.push({
                    marketId,
                    status: 'success',
                    probability: blufAssessment.probability,
                    delta: blufAssessment.probability - polymarketProb
                });
                // Rate limit delay
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
            catch (error) {
                firebase_functions_1.logger.error(`[V2 Batch] Error on ${marketId}:`, error.message);
                results.push({ marketId, status: 'error', error: error.message });
            }
        }
        res.json({
            success: true,
            region,
            total: marketIds.length,
            successful: results.filter(r => r.status === 'success').length,
            results
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V2 Batch] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// POST-RESOLUTION LEARNING ENDPOINT
// ============================================================
exports.processMarketResolution = (0, https_1.onRequest)({
    cors: true,
    memory: '256MiB',
    timeoutSeconds: 60,
    secrets: [geminiApiKey]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const { region, marketId, outcome } = req.body;
        if (!region || !marketId || !outcome) {
            res.status(400).json({ error: 'Missing region, marketId, or outcome' });
            return;
        }
        // Get the assessment that was made
        const assessmentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
        const assessment = assessmentSnap.val();
        if (!assessment) {
            res.status(404).json({ error: 'No assessment found for this market' });
            return;
        }
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        // Run post-resolution learning
        const learning = await (0, gemini_client_1.runPostResolutionLearning)(market.question || marketId, outcome, assessment.probability, assessment, assessment.redTeam || { redTeamSummary: '', criticalChallenges: [], overconfidenceFlags: [], missingConsiderations: [], overallRiskToAssessment: 'low' });
        // Save learning results
        await db.ref(`resolutions/${region}/${marketId}`).set({
            outcome,
            assessmentProbability: assessment.probability,
            polymarketProbability: assessment._polymarketProb,
            learning,
            resolvedAt: Date.now()
        });
        // Update indicator reliability based on learning
        // (This would connect to your reliability system)
        firebase_functions_1.logger.info(`[V2] Resolution processed: ${marketId} -> ${outcome}`);
        res.json({
            success: true,
            learning
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V2] Resolution error:', error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// HELPER FUNCTIONS
// ============================================================
function formatIndicatorSummary(indicators, worldModel, region) {
    if (!indicators || indicators.length === 0) {
        return getDefaultWorldContext(region);
    }
    const formatted = indicators.slice(0, 15).map((ind) => {
        var _a;
        const reliability = ind.source_reliability || ind.reliability || 'C';
        const weight = reliability === 'A' ? '[HIGH]' : reliability === 'B' ? '[MED-HIGH]' : reliability === 'C' ? '[MEDIUM]' : '[LOW]';
        return `${weight} ${ind.type || 'INTEL'}: ${ind.indicator || ind.title || ind.summary || ((_a = ind.content) === null || _a === void 0 ? void 0 : _a.substring(0, 150))}`;
    });
    // Add world model context
    if (worldModel.politicalContext) {
        formatted.unshift(`[CONTEXT] ${worldModel.politicalContext}`);
    }
    return formatted.join('\n') || getDefaultWorldContext(region);
}
function formatOsintSummary(osintPackets) {
    if (!osintPackets || osintPackets.length === 0) {
        return 'No recent OSINT signals available.';
    }
    return osintPackets.slice(0, 10).map((p, i) => {
        var _a;
        const source = p.source || 'OSINT';
        const title = p.title || p.headline || 'Signal';
        const summary = p.summary || ((_a = p.content) === null || _a === void 0 ? void 0 : _a.substring(0, 200)) || '';
        return `${i + 1}. [${source}] ${title}: ${summary}`;
    }).join('\n');
}
function extractTimeHorizon(question) {
    const patterns = [
        /by\s+(end\s+of\s+)?(20\d{2})/i,
        /in\s+(20\d{2})/i,
        /before\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}/i,
        /by\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}/i,
        /within\s+(\d+)\s+(days?|weeks?|months?|years?)/i
    ];
    for (const pattern of patterns) {
        const match = question.match(pattern);
        if (match) {
            return match[0];
        }
    }
    return 'As specified in market question';
}
function calculateBaseProbability(indicators, polymarketProb) {
    // If you have a Bayesian calculation system, use it here
    // For now, start with Polymarket probability
    return polymarketProb;
}
function getDefaultWorldContext(region) {
    const defaults = {
        ukraine: 'Ongoing Russia-Ukraine conflict since Feb 2022. Russia occupies ~18% of Ukrainian territory. Front lines relatively static since late 2023. Western military aid continues but at reduced pace. Diplomatic backchannel activity reported via Turkish and Swiss intermediaries.',
        gaza: 'Israel-Hamas conflict ongoing since Oct 7 2023. IDF operations in Gaza Strip continue. Multiple ceasefire negotiations have failed. Humanitarian crisis acute. Regional escalation risk with Hezbollah remains elevated.',
        israel: 'Post-Oct 7 security posture. Northern border tensions with Hezbollah. Multiple exchange of fire incidents. Regional normalization (Abraham Accords) effectively paused. US diplomatic engagement high.',
        china: 'Taiwan Strait tensions elevated. PRC maintains claim to sovereignty over Taiwan. Regular PLA exercises near median line. US strategic ambiguity continues. Semiconductor supply chain concerns prominent.',
        iran: 'Nuclear negotiations stalled. JCPOA effectively dead since 2018. Enrichment levels at 60%+. Regional proxy network active (Hezbollah, Houthis, Iraqi militias). US sanctions in effect.',
        syria: 'Civil war largely frozen. Assad regime controls ~70% of territory. Turkish operations in north ongoing. ISIS remnants in desert areas. Russian air presence continues.',
        yemen: 'Houthi-Saudi conflict ongoing. Red Sea shipping disruptions since Nov 2023. US/UK strikes on Houthi positions. Iran-backed Houthi forces control northern population centers.',
        south_korea: 'North Korea tensions cyclical. DPRK missile testing continues. Nuclear stockpile estimated 40-50 warheads. US-ROK alliance exercises regular. Moon-to-Yoon policy shift toward harder line.',
        india_pakistan: 'Kashmir tensions persistent. Both states nuclear-armed. LOC violations periodic. Modi government maintains harder line. Limited diplomatic engagement.',
        venezuela: 'Maduro regime consolidating after 2024 election dispute. Opposition fragmented. US sanctions continue. Regional migration crisis affecting neighbors. Oil production recovering slightly.'
    };
    return defaults[region] || 'Regional context data not available. Assessment based on market-specific indicators only.';
}
//# sourceMappingURL=deepAssessmentV2.js.map