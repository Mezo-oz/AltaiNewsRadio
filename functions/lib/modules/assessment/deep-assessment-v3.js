"use strict";
/**
 * DEEP ASSESSMENT V3 - Full Intelligence Pipeline
 *
 * This replaces deepAssessmentV2.ts with proper full-text intelligence.
 *
 * Key Changes from V2:
 * 1. Uses /articles/{id} as single source of truth
 * 2. Passes FULL TEXT to LLM (not 200 char snippets)
 * 3. Complete audit trail for every assessment
 * 4. Source attribution for all claims
 * 5. assessmentProof for cryptographic timestamping
 * 6. Prediction snapshots for backtesting/calibration
 *
 * REFACTORED: Uses shared modules for proof and hashing
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditAssessment = exports.batchDeepAssessV3 = exports.getDeepAssessmentV3 = void 0;
exports.runBLUFAssessmentWithFullContext = runBLUFAssessmentWithFullContext;
exports.runRedTeamChallenge = runRedTeamChallenge;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const assessment_data_1 = require("./assessment-data");
// Shared proof and hash modules
const assessment_proof_1 = require("./assessment-proof");
const assessment_hash_1 = require("./assessment-hash");
const anchorAssessment_1 = require("../proof/anchorAssessment");
// Forecasting - prediction snapshots for backtesting
const prediction_snapshot_1 = require("../forecasting/prediction-snapshot");
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
// ============================================================
// GEMINI API CALLS
// ============================================================
async function callGemini(prompt, systemPrompt) {
    var _a, _b, _c, _d, _e;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey)
        throw new Error('GEMINI_API_KEY not configured');
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            systemInstruction: { parts: [{ text: systemPrompt }] },
            generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 4096
            }
        })
    });
    if (!response.ok) {
        throw new Error(`Gemini API error: ${response.status}`);
    }
    const data = await response.json();
    return ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
}
/**
 * Run BLUF Assessment with FULL intelligence context
 */
async function runBLUFAssessmentWithFullContext(marketQuestion, region, polymarketProb, intelligence) {
    // 🔒 INTELLIGENCE-GRADE SYSTEM PROMPT (from spec)
    const systemPrompt = `You are an intelligence analyst writing for senior policymakers.

You do NOT write essays.
You do NOT persuade.
You do NOT use rhetorical transitions.

You write concise, declarative intelligence reporting.

STYLE RULES:
- Short paragraphs (1–3 sentences).
- Lead with facts, not framing language.
- Avoid words such as: "furthermore", "moreover", "additionally", "it is clear that", "this suggests that", "in conclusion".
- No speculation beyond provided evidence.
- No discussion of models, markets, or mechanics.
- Neutral, professional tone.
- Geographic and operational specificity when available.

PROHIBITED PHRASES (ENFORCE STRICTLY):
- furthermore
- moreover  
- additionally
- it is clear that
- this suggests that
- in conclusion

If confidence is degraded, state why explicitly and briefly.

Your assessment must be:
1. EVIDENCE-BASED: Every claim must be traceable to the intelligence provided
2. AUDITABLE: Cite specific sources for key judgments
3. DECLARATIVE: Lead with conclusions, not qualifications`;
    // 🔒 INTELLIGENCE-GRADE USER PROMPT (from spec)
    const prompt = `MARKET QUESTION: ${marketQuestion}
REGION: ${region}

${intelligence.promptText}

---

Write the assessment using professional intelligence reporting style.

Use only the provided evidence.
Do NOT reference markets, probabilities, or prediction platforms.
Do NOT mention model mechanics.

STRUCTURE:
1. Current situation assessment
2. Actor intentions and constraints
3. Battlefield or political dynamics
4. Implications for the forecast

Write as an intelligence brief, not an article.

KEY DRIVERS must be:
- Declarative statements
- Contain a directional signal (↑ increase, ↓ decrease, → stable)
- Have confidence level (low / medium / high)

Example correct driver: "Russian leadership maintains maximalist ceasefire conditions (high confidence) ↓"
Example WRONG driver: "Markets indicate low probability of ceasefire"

Respond in this exact JSON format:
{
  "probability": <number 0-100>,
  "confidenceLevel": "high" | "medium" | "low",
  "bluf": "<2-3 sentence bottom line assessment - ANALYTIC JUDGMENT ONLY, no diagnostics>",
  "assessment": "<2-3 paragraph detailed analysis - INTELLIGENCE BRIEF STYLE>",
  "keyDrivers": [
    {"driver": "<declarative factor with direction>", "direction": "increase" | "decrease", "confidence": "high|medium|low"}
  ],
  "keyRisks": [
    {"risk": "<risk to assessment>", "likelihood": "high|medium|low"}
  ],
  "signposts": ["<observable indicator to watch>"],
  "sourcesUsed": ["<ONLY sources from intelligence briefing - NO markets, NO Metaculus, NO Manifold>"]
}`;
    const response = await callGemini(prompt, systemPrompt);
    // Parse JSON from response
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        throw new Error('Failed to parse BLUF response');
    }
    return JSON.parse(jsonMatch[0]);
}
/**
 * Run Red Team Challenge
 */
async function runRedTeamChallenge(marketQuestion, blufAssessment) {
    const systemPrompt = `You are a devil's advocate analyst. Your job is to challenge the primary assessment and identify weaknesses.`;
    const prompt = `MARKET QUESTION: ${marketQuestion}

PRIMARY ASSESSMENT:
- Probability: ${blufAssessment.probability}%
- Confidence: ${blufAssessment.confidenceLevel}
- BLUF: ${blufAssessment.bluf}
- Reasoning: ${blufAssessment.assessment}

CHALLENGE THIS ASSESSMENT. Consider:
1. What evidence might contradict this assessment?
2. What assumptions are being made?
3. What could cause this assessment to be wrong?
4. Are there alternative interpretations of the evidence?

Respond in JSON format:
{
  "criticalChallenges": ["<specific challenge to the assessment>"],
  "overallRiskToAssessment": "high" | "medium" | "low",
  "redTeamSummary": "<1-2 sentence summary of main concern>"
}`;
    const response = await callGemini(prompt, systemPrompt);
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        return {
            criticalChallenges: ['Failed to generate red team analysis'],
            overallRiskToAssessment: 'medium',
            redTeamSummary: 'Red team analysis unavailable'
        };
    }
    return JSON.parse(jsonMatch[0]);
}
// ============================================================
// PROOF CREATION (uses shared modules)
// ============================================================
/**
 * Create proof summary for embedding in assessment.
 *
 * Uses shared hash computation to ensure consistency
 * between the embedded proof and the anchored proof.
 */
function createAssessmentProofSummary(params) {
    const assessmentId = `${params.region}_${params.marketId}`;
    // Use shared hash computation
    const { hash } = (0, assessment_hash_1.computeAssessmentHash)({
        marketId: params.marketId,
        region: params.region,
        probability: params.probability,
        confidence: params.confidence,
        confidenceDegraded: params.confidenceDegraded,
        degradationReason: params.degradationReason,
        articlesUsed: params.articlesUsed,
        modelVersion: params.modelVersion,
        createdAt: params.createdAt,
    });
    // Use shared factory function
    return (0, assessment_proof_1.createProofSummary)({
        assessmentId,
        contentHash: hash,
        createdAt: params.createdAt,
    });
}
// ============================================================
// MAIN ENDPOINT
// ============================================================
exports.getDeepAssessmentV3 = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 180,
    secrets: [geminiApiKey]
}, async (req, res) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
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
        firebase_functions_1.logger.info(`[V3] Starting assessment: ${region}/${marketId}`);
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
        firebase_functions_1.logger.info(`[V3] Market: "${marketQuestion}", PM: ${polymarketProb}%`);
        // CHECK INGESTION HEALTH - Gate assessment on coverage
        let ingestionDegraded = false;
        let degradationReasons = [];
        const healthSnap = await db.ref('system/ingestion/healthSummary/latest').once('value');
        const healthData = healthSnap.val();
        if (healthData) {
            // Check if analysis sources have low coverage
            if (((_e = healthData.failingCategories) === null || _e === void 0 ? void 0 : _e.includes('analysis')) ||
                ((_g = (_f = healthData.categoryStatus) === null || _f === void 0 ? void 0 : _f.analysis) === null || _g === void 0 ? void 0 : _g.status) === 'low_coverage') {
                ingestionDegraded = true;
                degradationReasons.push('Analysis source coverage below threshold');
            }
            // Check tier1 presence
            if (!healthData.tier1Present || ((_h = healthData.failingCategories) === null || _h === void 0 ? void 0 : _h.includes('tier1_missing'))) {
                ingestionDegraded = true;
                degradationReasons.push('No tier1 sources in last 24h');
            }
            // Check overall health
            if (!healthData.healthy) {
                ingestionDegraded = true;
                degradationReasons.push(`Ingestion unhealthy: ${(_j = healthData.failingCategories) === null || _j === void 0 ? void 0 : _j.join(', ')}`);
            }
        }
        if (ingestionDegraded) {
            firebase_functions_1.logger.warn(`[V3] INGESTION DEGRADED: ${degradationReasons.join('; ')}`);
        }
        // 2. BUILD CURATED CONTEXT - Bounded evidence pack (8-15 articles, not 45k words)
        firebase_functions_1.logger.info('[V3] Building curated assessment context...');
        const context = await (0, assessment_data_1.buildAssessmentContext)(region, marketQuestion);
        const intelligence = (0, assessment_data_1.formatContextForBLUF)(context);
        firebase_functions_1.logger.info(`[V3] Context: ${intelligence.articlesIncluded.length} articles curated from ${context.totalArticles} available`);
        firebase_functions_1.logger.info(`[V3] ~${intelligence.totalTokensEstimate} tokens, sources: ${context.sourcesCovered.join(', ')}`);
        // GUARDRAIL: Check selection stats for evidence pack degradation
        const selectionDegraded = ((_k = intelligence.selectionStats) === null || _k === void 0 ? void 0 : _k.confidenceDegraded) || false;
        if (selectionDegraded) {
            ingestionDegraded = true;
            degradationReasons.push(((_l = intelligence.selectionStats) === null || _l === void 0 ? void 0 : _l.degradationReason) || 'Evidence pack below minimum');
        }
        // GUARDRAIL: Warn if low coverage
        if (context.totalArticles < 3) {
            firebase_functions_1.logger.warn(`[V3] LOW COVERAGE WARNING: Only ${context.totalArticles} articles available for ${region}`);
            ingestionDegraded = true;
            degradationReasons.push(`Only ${context.totalArticles} articles available`);
        }
        // 3. Run BLUF Assessment with FULL CONTEXT
        firebase_functions_1.logger.info('[V3] Running BLUF assessment with full intelligence...');
        const blufAssessment = await runBLUFAssessmentWithFullContext(marketQuestion, region, polymarketProb, intelligence);
        firebase_functions_1.logger.info(`[V3] BLUF complete: ${blufAssessment.probability}%`);
        // 4. Run Red Team Challenge
        firebase_functions_1.logger.info('[V3] Running red team challenge...');
        const redTeam = await runRedTeamChallenge(marketQuestion, blufAssessment);
        firebase_functions_1.logger.info(`[V3] Red team risk: ${redTeam.overallRiskToAssessment}`);
        // 5. Build final assessment with COMPLETE AUDIT TRAIL
        // GUARDRAIL: Force low confidence if ingestion is degraded
        let finalConfidence = blufAssessment.confidenceLevel;
        let finalBluf = blufAssessment.bluf;
        if (ingestionDegraded) {
            finalConfidence = 'low';
            finalBluf = `⚠️ CONFIDENCE DEGRADED due to ingestion coverage gaps: ${degradationReasons.join('; ')}. ${blufAssessment.bluf}`;
            firebase_functions_1.logger.warn(`[V3] FORCING LOW CONFIDENCE due to: ${degradationReasons.join('; ')}`);
        }
        const assessmentTimestamp = Date.now();
        const modelVersion = 'v3-full-text';
        // 🔒 Compute cryptographic proof using shared modules
        const assessmentProof = createAssessmentProofSummary({
            marketId,
            region,
            probability: blufAssessment.probability,
            confidence: finalConfidence,
            confidenceDegraded: ingestionDegraded,
            degradationReason: ingestionDegraded ? degradationReasons.join('; ') : undefined,
            articlesUsed: intelligence.articlesIncluded,
            modelVersion,
            createdAt: assessmentTimestamp,
        });
        firebase_functions_1.logger.info(`[V3] Assessment proof computed: ${assessmentProof.hash.substring(0, 16)}...`);
        const finalAssessment = {
            probability: blufAssessment.probability,
            confidence: finalConfidence,
            bluf: finalBluf,
            reasoning: blufAssessment.assessment,
            keyDrivers: blufAssessment.keyDrivers.map(d => `${d.driver} (${d.direction === 'increase' ? '↑' : '↓'} ${d.confidence} confidence)`),
            keyRisks: blufAssessment.keyRisks.map(r => `${r.risk} (${r.likelihood} likelihood)`),
            signposts: blufAssessment.signposts,
            redTeam,
            stance: blufAssessment.probability > 55 ? 'YES_LEAN' :
                blufAssessment.probability < 45 ? 'NO_LEAN' : 'NEUTRAL',
            timestamp: assessmentTimestamp,
            _polymarketProb: polymarketProb,
            _delta: blufAssessment.probability - polymarketProb,
            _model: 'gemini-2.0-flash',
            _version: modelVersion,
            // 🔒 CRYPTOGRAPHIC PROOF - Uses shared type
            assessmentProof,
            // AUDIT TRAIL - Track exactly what the LLM saw
            _audit: {
                articlesUsed: intelligence.articlesIncluded,
                totalWords: context.totalWords,
                sources: context.sourcesCovered,
                tokensEstimate: intelligence.totalTokensEstimate,
                selectionStats: intelligence.selectionStats,
                ingestionDegraded,
                degradationReasons: ingestionDegraded ? degradationReasons : undefined
            }
        };
        // 6. Save to Firebase
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(finalAssessment);
        // 6b. Write prediction snapshot for backtesting (non-blocking)
        // This creates an immutable record for calibration scoring
        try {
            const snapshot = (0, prediction_snapshot_1.buildPredictionSnapshot)({
                assessmentHash: assessmentProof.hash,
                marketId,
                region,
                probabilityPercent: finalAssessment.probability,
            });
            // Fire-and-forget: don't block assessment on snapshot write
            (0, prediction_snapshot_1.writePredictionSnapshot)(snapshot).then(result => {
                if (result.written) {
                    firebase_functions_1.logger.info(`[V3] Snapshot written: ${snapshot.assessmentHash.substring(0, 12)}...`);
                }
                else if (result.error) {
                    firebase_functions_1.logger.warn(`[V3] Snapshot write failed: ${result.error}`);
                }
                // If !written and no error, snapshot already existed (idempotent)
            }).catch(err => {
                firebase_functions_1.logger.warn(`[V3] Snapshot error: ${err.message}`);
            });
        }
        catch (snapshotError) {
            // Non-blocking: log but don't fail the assessment
            firebase_functions_1.logger.warn(`[V3] Snapshot build error: ${snapshotError.message}`);
        }
        // 7. Save to assessment history
        await db.ref(`assessmentHistory/${region}/${marketId}`).push({
            probability: finalAssessment.probability,
            confidence: finalAssessment.confidence,
            polymarketProb: polymarketProb,
            delta: finalAssessment._delta,
            timestamp: finalAssessment.timestamp,
            model: finalAssessment._model,
            articlesUsed: intelligence.articlesIncluded.length,
            totalWords: context.totalWords
        });
        // 8. Anchor assessment with OpenTimestamps (fire-and-forget)
        // Uses same hash computation as embedded proof
        const assessmentId = `${region}_${marketId}`;
        (0, anchorAssessment_1.anchorAssessmentInternal)(assessmentId, {
            region,
            marketId,
            probability: finalAssessment.probability,
            confidence: finalAssessment.confidence,
            confidenceDegraded: ingestionDegraded,
            degradationReason: ingestionDegraded ? degradationReasons.join('; ') : undefined,
            articlesUsed: intelligence.articlesIncluded,
            modelVersion,
            createdAt: finalAssessment.timestamp
        }).then(result => {
            var _a, _b;
            if (result.ok) {
                firebase_functions_1.logger.info(`[V3] Anchored ${assessmentId}: ${(_a = result.contentHash) === null || _a === void 0 ? void 0 : _a.substring(0, 16)}...`);
                // Verify hash matches embedded proof
                if (result.contentHash !== assessmentProof.hash) {
                    firebase_functions_1.logger.error(`[V3] HASH MISMATCH! Embedded: ${assessmentProof.hash.substring(0, 16)}, Anchored: ${(_b = result.contentHash) === null || _b === void 0 ? void 0 : _b.substring(0, 16)}`);
                }
            }
            else {
                firebase_functions_1.logger.warn(`[V3] Anchor failed for ${assessmentId}: ${result.error}`);
            }
        }).catch(err => {
            firebase_functions_1.logger.warn(`[V3] Anchor error for ${assessmentId}: ${err.message}`);
        });
        firebase_functions_1.logger.info(`[V3] Saved: ${finalAssessment.probability}% (Δ${finalAssessment._delta}), based on ${context.totalWords} words from ${context.totalArticles} articles`);
        res.json({
            success: true,
            assessment: finalAssessment,
            debug: {
                articlesUsed: context.totalArticles,
                totalWords: context.totalWords,
                tokensEstimate: intelligence.totalTokensEstimate,
                sources: context.sourcesCovered,
                redTeamRisk: redTeam.overallRiskToAssessment
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V3] Assessment error:', error);
        res.status(500).json({
            error: 'Assessment failed',
            message: error.message
        });
    }
});
// ============================================================
// BATCH ASSESSMENT
// ============================================================
exports.batchDeepAssessV3 = (0, https_1.onRequest)({
    cors: true,
    memory: '2GiB',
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
        const limitParam = ((_b = req.body) === null || _b === void 0 ? void 0 : _b.limit) || req.query.limit;
        const limit = parseInt(limitParam) || 10;
        const delayMs = parseInt(((_c = req.body) === null || _c === void 0 ? void 0 : _c.delay) || req.query.delay) || 5000;
        if (!region) {
            res.status(400).json({ error: 'Missing region' });
            return;
        }
        // Get markets for this region
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const markets = marketsSnap.val() || {};
        const marketIds = Object.keys(markets)
            .filter(id => markets[id].active !== false)
            .slice(0, limit);
        firebase_functions_1.logger.info(`[V3 Batch] Processing ${marketIds.length} markets for ${region}`);
        // Build context ONCE for the region (more efficient)
        const regionContext = await (0, assessment_data_1.buildAssessmentContext)(region, `General ${region} situation`);
        const regionIntel = (0, assessment_data_1.formatContextForBLUF)(regionContext);
        firebase_functions_1.logger.info(`[V3 Batch] Region context: ${regionContext.totalArticles} articles, ${regionContext.totalWords} words`);
        const results = [];
        const modelVersion = 'v3-full-text';
        for (const marketId of marketIds) {
            try {
                const market = markets[marketId];
                const marketQuestion = market.question || market.title;
                const polymarketProb = ((_e = (_d = market.outcomes) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.price)
                    ? Math.round(market.outcomes[0].price * 100)
                    : 50;
                // Run assessment with shared context
                const blufAssessment = await runBLUFAssessmentWithFullContext(marketQuestion, region, polymarketProb, regionIntel);
                const assessmentTimestamp = Date.now();
                // 🔒 Compute cryptographic proof using shared modules
                const assessmentProof = createAssessmentProofSummary({
                    marketId,
                    region,
                    probability: blufAssessment.probability,
                    confidence: blufAssessment.confidenceLevel,
                    confidenceDegraded: false,
                    degradationReason: undefined,
                    articlesUsed: regionIntel.articlesIncluded,
                    modelVersion,
                    createdAt: assessmentTimestamp,
                });
                // Save to Firebase
                const finalAssessment = {
                    probability: blufAssessment.probability,
                    confidence: blufAssessment.confidenceLevel,
                    bluf: blufAssessment.bluf,
                    reasoning: blufAssessment.assessment,
                    keyDrivers: blufAssessment.keyDrivers.map(d => d.driver),
                    keyRisks: blufAssessment.keyRisks.map(r => r.risk),
                    signposts: blufAssessment.signposts,
                    timestamp: assessmentTimestamp,
                    _polymarketProb: polymarketProb,
                    _delta: blufAssessment.probability - polymarketProb,
                    _model: 'gemini-2.0-flash',
                    _version: modelVersion,
                    assessmentProof, // 🔒 Cryptographic proof
                    _audit: {
                        articlesUsed: regionIntel.articlesIncluded,
                        totalWords: regionContext.totalWords,
                        sources: regionContext.sourcesCovered
                    }
                };
                await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(finalAssessment);
                // Write prediction snapshot for backtesting (non-blocking)
                try {
                    const snapshot = (0, prediction_snapshot_1.buildPredictionSnapshot)({
                        assessmentHash: assessmentProof.hash,
                        marketId,
                        region,
                        probabilityPercent: finalAssessment.probability,
                    });
                    (0, prediction_snapshot_1.writePredictionSnapshot)(snapshot).catch(err => {
                        firebase_functions_1.logger.warn(`[V3 Batch] Snapshot error for ${marketId}: ${err.message}`);
                    });
                }
                catch (snapshotError) {
                    firebase_functions_1.logger.warn(`[V3 Batch] Snapshot build error: ${snapshotError.message}`);
                }
                // Anchor assessment with OpenTimestamps (fire-and-forget)
                const assessmentId = `${region}_${marketId}`;
                (0, anchorAssessment_1.anchorAssessmentInternal)(assessmentId, {
                    region,
                    marketId,
                    probability: finalAssessment.probability,
                    confidence: finalAssessment.confidence,
                    confidenceDegraded: false,
                    articlesUsed: regionIntel.articlesIncluded,
                    modelVersion,
                    createdAt: finalAssessment.timestamp
                }).catch(err => {
                    firebase_functions_1.logger.warn(`[V3 Batch] Anchor error for ${assessmentId}: ${err.message}`);
                });
                results.push({
                    marketId,
                    status: 'success',
                    probability: blufAssessment.probability,
                    delta: blufAssessment.probability - polymarketProb
                });
                firebase_functions_1.logger.info(`[V3 Batch] ${marketId}: ${blufAssessment.probability}%`);
                await (0, utils_1.sleep)(delayMs);
            }
            catch (error) {
                firebase_functions_1.logger.error(`[V3 Batch] Error on ${marketId}:`, error.message);
                results.push({ marketId, status: 'error', error: error.message });
            }
        }
        res.json({
            success: true,
            region,
            total: marketIds.length,
            successful: results.filter(r => r.status === 'success').length,
            contextStats: {
                articles: regionContext.totalArticles,
                words: regionContext.totalWords,
                sources: regionContext.sourcesCovered
            },
            results
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V3 Batch] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// AUDIT ENDPOINT
// ============================================================
exports.auditAssessment = (0, https_1.onRequest)({
    cors: true,
    memory: '256MiB',
    timeoutSeconds: 30
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const region = req.query.region;
        const marketId = req.query.marketId;
        if (!region || !marketId) {
            res.status(400).json({ error: 'Missing region or marketId' });
            return;
        }
        // Get the assessment
        const assessmentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
        const assessment = assessmentSnap.val();
        if (!assessment) {
            res.status(404).json({ error: 'Assessment not found' });
            return;
        }
        // Check if it has audit data (V3)
        if (!assessment._audit) {
            res.json({
                warning: 'Assessment created with V2 (no full audit trail)',
                assessment: {
                    probability: assessment.probability,
                    timestamp: assessment.timestamp,
                    version: assessment._version || 'v2-legacy'
                }
            });
            return;
        }
        // Verify sources still exist
        const verificationResults = [];
        for (const article of assessment._audit.articlesUsed.slice(0, 10)) {
            const articleSnap = await db.ref(`articles/${article.id}`).once('value');
            verificationResults.push({
                id: article.id,
                url: article.url,
                exists: articleSnap.exists()
            });
        }
        res.json({
            assessment: {
                probability: assessment.probability,
                confidence: assessment.confidence,
                timestamp: assessment.timestamp,
                version: assessment._version
            },
            proof: assessment.assessmentProof ? {
                schemaVersion: assessment.assessmentProof.schemaVersion,
                hash: assessment.assessmentProof.hash,
                status: assessment.assessmentProof.status,
                assessmentId: assessment.assessmentProof.assessmentId
            } : null,
            audit: {
                totalArticlesUsed: assessment._audit.articlesUsed.length,
                totalWords: assessment._audit.totalWords,
                sources: assessment._audit.sources,
                tokensEstimate: assessment._audit.tokensEstimate
            },
            sourceVerification: {
                checked: verificationResults.length,
                verified: verificationResults.filter(r => r.exists).length,
                results: verificationResults
            },
            fullAuditTrail: assessment._audit.articlesUsed
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=deep-assessment-v3.js.map