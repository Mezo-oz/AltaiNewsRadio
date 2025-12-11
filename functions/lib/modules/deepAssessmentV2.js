"use strict";
/**
 * Deep Assessment V2 - Gemini Pro Multi-Model Pipeline
 *
 * Upgraded assessment using Gemini Pro for reasoning + synthesis
 * with validation layer for quality control.
 *
 * Add to: functions/src/modules/deepAssessmentV2.ts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.batchDeepAssessV2 = exports.getDeepAssessmentV2 = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const gemini_client_1 = require("./gemini-client");
// Define the secret
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
// ============================================================
// DEEP ASSESSMENT V2 - Gemini Pipeline
// ============================================================
/**
 * Generate deep assessment using Gemini Pro multi-layer pipeline
 *
 * Layers:
 * 1. Reasoning (Gemini Pro) - Structured causal analysis
 * 2. Synthesis (Gemini Pro) - Professional intelligence writing
 * 3. Validation (Gemini Flash) - Quality control checks
 */
exports.getDeepAssessmentV2 = (0, https_1.onRequest)({
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 120,
    secrets: [geminiApiKey]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const region = req.body?.region || req.query.region;
        const marketId = req.body?.marketId || req.query.marketId;
        if (!region || !marketId) {
            res.status(400).json({ error: 'Missing region or marketId' });
            return;
        }
        firebase_functions_1.logger.info(`[V2] Starting assessment: ${region}/${marketId}`);
        // 1. Get market data
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        if (!market) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        const marketQuestion = market.question || market.title;
        const polymarketProb = market.outcomes?.[0]?.price
            ? Math.round(market.outcomes[0].price * 100)
            : 50;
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
        // Format OSINT summaries
        const osintSummaries = osintPackets
            .slice(0, 15)
            .map((p) => `[${p.source || 'OSINT'}] ${p.title || p.headline}: ${p.summary || p.content?.substring(0, 200) || ''}`);
        // Format world model context
        const worldModelContext = formatWorldModel(worldModel, region);
        firebase_functions_1.logger.info(`[V2] Context: ${indicators.length} indicators, ${osintSummaries.length} OSINT`);
        // 3. LAYER 1: Run Reasoning (Gemini Pro)
        firebase_functions_1.logger.info('[V2] Running reasoning layer...');
        const reasoning = await (0, gemini_client_1.runReasoningLayer)(marketQuestion, polymarketProb, indicators, worldModelContext, osintSummaries);
        firebase_functions_1.logger.info(`[V2] Reasoning complete: ${reasoning.probability_calculation.final_probability}%`);
        // 4. LAYER 2: Run Synthesis (Gemini Pro)
        firebase_functions_1.logger.info('[V2] Running synthesis layer...');
        const synthesis = await (0, gemini_client_1.runSynthesisLayer)(marketQuestion, reasoning);
        firebase_functions_1.logger.info('[V2] Synthesis complete');
        // 5. LAYER 3: Run Validation (Gemini Flash)
        firebase_functions_1.logger.info('[V2] Running validation layer...');
        const validation = await (0, gemini_client_1.runValidationLayer)(marketQuestion, reasoning, synthesis);
        firebase_functions_1.logger.info(`[V2] Validation: ${validation.valid ? 'PASSED' : 'FAILED'}`);
        if (!validation.valid) {
            firebase_functions_1.logger.warn('[V2] Validation issues:', validation.issues);
        }
        // 6. Apply corrections if needed
        let finalProbability = synthesis.probability;
        let finalBluf = synthesis.bluf;
        // Fix probability bounds
        if (finalProbability < 5)
            finalProbability = 5;
        if (finalProbability > 95)
            finalProbability = 95;
        // Apply corrected probability if validation provided one
        if (validation.corrected_probability) {
            finalProbability = validation.corrected_probability;
            finalBluf = synthesis.bluf.replace(/\d+%/, `${finalProbability}%`);
        }
        // 7. Build final assessment (matching existing schema)
        const assessment = {
            // Core fields (match existing schema)
            probability: finalProbability,
            confidence: synthesis.confidence,
            bluf: finalBluf,
            // Drivers/Risks (matching expected field names)
            drivers: synthesis.drivers,
            risks: synthesis.risks,
            keyEvidence: synthesis.drivers.slice(0, 3), // Alias for compatibility
            // Scenarios from reasoning
            alternativeScenarios: reasoning.scenarios.map(s => ({
                scenario: s.name,
                probability: `${s.probability}%`,
                description: s.description
            })),
            // Key actors
            keyActors: reasoning.key_actors,
            // Stance calculation
            stance: finalProbability > 55 ? 'YES_LEAN' :
                finalProbability < 45 ? 'NO_LEAN' : 'NEUTRAL',
            // Metadata
            timestamp: Date.now(),
            _polymarketProb: polymarketProb,
            _model: 'gemini-2.5-pro',
            _validation: {
                passed: validation.valid,
                issues: validation.issues
            },
            // Store reasoning for debugging/transparency
            _reasoning: {
                chain: reasoning.reasoning_chain,
                calculation: reasoning.probability_calculation
            }
        };
        // 8. Save to Firebase
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessment);
        // Save to history
        await db.ref(`assessmentHistory/${region}/${marketId}`).push({
            probability: assessment.probability,
            confidence: assessment.confidence,
            polymarketProb: polymarketProb,
            timestamp: assessment.timestamp,
            model: assessment._model
        });
        firebase_functions_1.logger.info(`[V2] Saved: ${finalProbability}% (Δ${finalProbability - polymarketProb})`);
        res.json({
            success: true,
            assessment,
            debug: {
                indicatorCount: indicators.length,
                osintCount: osintSummaries.length,
                reasoningSteps: reasoning.reasoning_chain.length,
                validationPassed: validation.valid,
                validationIssues: validation.issues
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
/**
 * Batch run V2 assessments for a region
 */
exports.batchDeepAssessV2 = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const region = req.body?.region || req.query.region;
        const limit = parseInt(req.body?.limit || req.query.limit || '10');
        if (!region) {
            res.status(400).json({ error: 'Missing region' });
            return;
        }
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const markets = marketsSnap.val() || {};
        const marketIds = Object.keys(markets).slice(0, limit);
        firebase_functions_1.logger.info(`[V2 Batch] Processing ${marketIds.length} markets in ${region}`);
        const results = [];
        for (const marketId of marketIds) {
            try {
                firebase_functions_1.logger.info(`[V2 Batch] Processing ${marketId}...`);
                // You would call the assessment logic here
                // For now, just mark as queued
                results.push({ marketId, status: 'queued' });
                // Rate limit delay
                await new Promise(resolve => setTimeout(resolve, 2000));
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
            results
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V2 Batch] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Format world model into context string
 */
function formatWorldModel(worldModel, region) {
    const sections = [];
    if (worldModel.militaryBalance) {
        sections.push(`MILITARY BALANCE: ${JSON.stringify(worldModel.militaryBalance)}`);
    }
    if (worldModel.politicalContext) {
        sections.push(`POLITICAL CONTEXT: ${worldModel.politicalContext}`);
    }
    if (worldModel.keyActors) {
        sections.push(`KEY ACTORS: ${JSON.stringify(worldModel.keyActors)}`);
    }
    if (worldModel.recentDevelopments) {
        sections.push(`RECENT DEVELOPMENTS: ${worldModel.recentDevelopments}`);
    }
    // Region-specific defaults
    if (sections.length === 0) {
        const defaults = {
            ukraine: 'Ongoing Russia-Ukraine conflict since Feb 2022. Russia occupies ~18% of Ukrainian territory. Front lines relatively static since late 2023.',
            gaza: 'Israel-Hamas conflict ongoing since Oct 7 2023. IDF operations in Gaza Strip. Ceasefire negotiations ongoing.',
            israel: 'Post-Oct 7 security posture. Northern border tensions with Hezbollah. Regional normalization paused.',
            china: 'Taiwan Strait tensions elevated. PRC claims sovereignty over Taiwan. US strategic ambiguity. Regular PLA exercises.',
            iran: 'Nuclear negotiations stalled. JCPOA effectively dead. Regional proxy network active. US sanctions in effect.',
            syria: 'Civil war largely frozen. Assad regime controls most territory. Turkish operations in north.',
            yemen: 'Houthi-Saudi conflict. Red Sea shipping disruptions ongoing. Iran-backed Houthi forces control north.',
            south_korea: 'North Korea tensions cyclical. US-ROK alliance strong. DPRK missile/nuclear program advancing.',
            india_pakistan: 'Kashmir tensions persistent. Nuclear-armed neighbors. LOC violations periodic.',
            venezuela: 'Political crisis ongoing. Maduro regime vs opposition. US sanctions. Regional migration crisis.'
        };
        sections.push(defaults[region] || 'No specific world model available.');
    }
    return sections.join('\n\n');
}
//# sourceMappingURL=deepAssessmentV2.js.map