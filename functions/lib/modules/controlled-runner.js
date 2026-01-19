"use strict";
/**
 * PHASE 4: CONTROLLED ASSESSMENT RUNNER
 *
 * Executes probe → full assessment pipeline with hard limits and ranking.
 *
 * HARD LIMITS (NON-NEGOTIABLE):
 * - MAX_MARKETS_PER_RUN = 5
 * - MAX_FULL_ASSESSMENTS = 2
 * - PROBE_EVIDENCE_CAP = 5
 *
 * EXECUTION ORDER:
 * 1. Select ≤5 markets (single region preferred)
 * 2. Run Probe Mode only for all
 * 3. Rank by: largeDeviation > marketDisagreement > (confidence + delta)
 * 4. Select top ≤2 with shouldRunFullAssessment === true
 * 5. Run full assessments ONLY for those
 * 6. Log probe/full comparison for Phase 5
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runControlledAssessment = runControlledAssessment;
exports.logProbeFullComparison = logProbeFullComparison;
const firebase_functions_1 = require("firebase-functions");
const probe_mode_1 = require("./probe-mode");
const deep_assessment_v4_1 = require("./deep-assessment-v4");
// ═══════════════════════════════════════════════════════════════════════════════
// HARD LIMITS (PHASE 4)
// ═══════════════════════════════════════════════════════════════════════════════
const MAX_MARKETS_PER_RUN = 5;
const MAX_FULL_ASSESSMENTS = 2;
const PROBE_EVIDENCE_CAP = 5;
// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Map article sourceType to probe EvidenceItem sourceType
 */
function mapArticleSourceType(articleSourceType) {
    const mapping = {
        'think_tank': 'expert',
        'analysis': 'expert',
        'government': 'official',
        'wire': 'media',
        'news': 'media',
        'telegram': 'osint',
        'social': 'social'
    };
    return mapping[articleSourceType] || 'osint';
}
/**
 * Infer reliability tier from article sourceType
 */
function inferReliabilityTier(articleSourceType) {
    if (['think_tank', 'government', 'analysis'].includes(articleSourceType)) {
        return 1;
    }
    if (['wire', 'news'].includes(articleSourceType)) {
        return 2;
    }
    return 3; // telegram, social, etc.
}
// ═══════════════════════════════════════════════════════════════════════════════
// RANKING LOGIC
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Rank probe results by signal strength.
 * Priority: largeDeviation > marketDisagreement > (confidence + delta)
 */
function rankProbeResult(result) {
    let score = 0;
    // Highest priority: Large deviation (|delta| > 7)
    if (result.probe.flags.largeDeviation) {
        score += 1000;
    }
    // Second priority: Market disagreement
    if (result.probe.flags.marketDisagreement) {
        score += 500;
    }
    // Third priority: Confidence level
    const confidenceScore = {
        'very_low': 0,
        'low': 10,
        'moderate': 50,
        'high': 100
    }[result.probe.probeConfidence] || 0;
    score += confidenceScore;
    // Fourth priority: Absolute delta magnitude
    score += Math.abs(result.probe.delta);
    return score;
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN RUNNER
// ═══════════════════════════════════════════════════════════════════════════════
async function runControlledAssessment(markets, contextProvider, apiKey) {
    const startTime = Date.now();
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 4.1: Enforce hard limits on market selection
    // ═══════════════════════════════════════════════════════════════════════════
    if (markets.length > MAX_MARKETS_PER_RUN) {
        firebase_functions_1.logger.warn(`[CONTROLLED] Hard limit: ${markets.length} markets requested, capping at ${MAX_MARKETS_PER_RUN}`);
        markets = markets.slice(0, MAX_MARKETS_PER_RUN);
    }
    firebase_functions_1.logger.info(`[CONTROLLED] Starting controlled run with ${markets.length} market(s)`);
    const probeResults = [];
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 4.2: Run Probe Mode for all markets
    // ═══════════════════════════════════════════════════════════════════════════
    for (const market of markets) {
        try {
            firebase_functions_1.logger.info(`[CONTROLLED] Running probe for: ${market.marketId}`);
            const { context, intelligence } = await contextProvider(market.marketId);
            // Cap evidence to PROBE_EVIDENCE_CAP
            const cappedEvidence = [...context.tier1Articles, ...context.tier2Articles, ...context.tier3Articles]
                .slice(0, PROBE_EVIDENCE_CAP);
            const probeInput = {
                marketId: market.marketId,
                question: market.question,
                timeHorizon: market.deadline || 'Unknown',
                endDate: market.deadline || undefined,
                marketProbability: market.polymarketProb,
                evidencePacket: cappedEvidence.map((article, idx) => ({
                    id: String(idx + 1),
                    timestamp: new Date(article.publishedAt || article.fetchedAt).toISOString(),
                    sourceType: mapArticleSourceType(article.sourceType),
                    reliabilityTier: inferReliabilityTier(article.sourceType),
                    relevance: 'direct',
                    summary: article.fullText.slice(0, 300)
                })),
                baseRatePrior: 50, // Will be overridden by probe
                baseRateRationale: 'To be determined by probe'
            };
            const probe = await (0, probe_mode_1.runProbe)(probeInput, apiKey);
            const decision = (0, probe_mode_1.evaluateProbe)(probe, market.polymarketProb);
            const result = {
                market,
                probe,
                decision,
                rankScore: 0 // Will be calculated next
            };
            result.rankScore = rankProbeResult(result);
            probeResults.push(result);
            firebase_functions_1.logger.info(`[CONTROLLED] Probe complete: ${probe.probeConfidence} confidence, ` +
                `delta: ${probe.delta > 0 ? '+' : ''}${probe.delta}pp, ` +
                `decision: ${decision.shouldRunFullAssessment ? 'RUN_FULL' : 'SKIP'}, ` +
                `rank: ${result.rankScore}`);
        }
        catch (error) {
            firebase_functions_1.logger.error(`[CONTROLLED] Probe failed for ${market.marketId}: ${error.message}`);
        }
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 4.3: Rank and select top candidates for full assessment
    // ═══════════════════════════════════════════════════════════════════════════
    const candidates = probeResults
        .filter(r => r.decision.shouldRunFullAssessment)
        .sort((a, b) => b.rankScore - a.rankScore)
        .slice(0, MAX_FULL_ASSESSMENTS);
    firebase_functions_1.logger.info(`[CONTROLLED] Selected ${candidates.length} market(s) for full assessment (max: ${MAX_FULL_ASSESSMENTS})`);
    const fullResults = [];
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 4.4: Run full assessments for selected candidates
    // ═══════════════════════════════════════════════════════════════════════════
    for (const candidate of candidates) {
        try {
            firebase_functions_1.logger.info(`[CONTROLLED] Running full assessment for: ${candidate.market.marketId}`);
            const { context, intelligence } = await contextProvider(candidate.market.marketId);
            const fullAssessment = await (0, deep_assessment_v4_1.runV4Assessment)(candidate.market.marketId, candidate.market.question, candidate.market.deadline, candidate.market.region, candidate.market.polymarketProb, context, intelligence, apiKey, candidate.probe // PHASE 3: Pass probe output for consistency checking
            );
            const probeDiff = Math.abs(fullAssessment.probability - candidate.probe.probeProbability);
            fullResults.push({
                market: candidate.market,
                probe: candidate.probe,
                decision: candidate.decision,
                fullProbability: fullAssessment.probability,
                fullConfidence: fullAssessment.confidence,
                probeDifference: probeDiff,
                fullBluf: fullAssessment.bluf
            });
            firebase_functions_1.logger.info(`[CONTROLLED] Full assessment complete: ${fullAssessment.probability}% ` +
                `(probe: ${candidate.probe.probeProbability}%, diff: ${probeDiff}pp)`);
        }
        catch (error) {
            firebase_functions_1.logger.error(`[CONTROLLED] Full assessment failed for ${candidate.market.marketId}: ${error.message}`);
        }
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 4.5: Calculate costs and compile results
    // ═══════════════════════════════════════════════════════════════════════════
    const result = {
        timestamp: startTime,
        marketsConsidered: markets.length,
        probesRun: probeResults.length,
        fullAssessmentsRun: fullResults.length,
        skippedMarkets: probeResults.filter(r => !r.decision.shouldRunFullAssessment).length,
        probeResults: probeResults.sort((a, b) => b.rankScore - a.rankScore),
        fullResults,
        costEstimate: {
            probes: probeResults.length * 0.002,
            fullAssessments: fullResults.length * 0.03,
            total: (probeResults.length * 0.002) + (fullResults.length * 0.03)
        }
    };
    const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
    firebase_functions_1.logger.info(`[CONTROLLED] Run complete in ${durationSec}s`);
    firebase_functions_1.logger.info(`[CONTROLLED] Probes: ${result.probesRun}, Full: ${result.fullAssessmentsRun}, Skipped: ${result.skippedMarkets}`);
    firebase_functions_1.logger.info(`[CONTROLLED] Estimated cost: $${result.costEstimate.total.toFixed(4)}`);
    return result;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 5: LOGGING FOR PROBE-FULL COMPARISON
// ═══════════════════════════════════════════════════════════════════════════════
function logProbeFullComparison(result) {
    firebase_functions_1.logger.info(`[PHASE5] ═══════════════════════════════════════════════════════════════`);
    firebase_functions_1.logger.info(`[PHASE5] PROBE → FULL ASSESSMENT COMPARISON`);
    firebase_functions_1.logger.info(`[PHASE5] ═══════════════════════════════════════════════════════════════`);
    for (const fullResult of result.fullResults) {
        firebase_functions_1.logger.info(`[PHASE5] Market: ${fullResult.market.marketId}`);
        firebase_functions_1.logger.info(`[PHASE5]   Probe:    ${fullResult.probe.probeProbability}% (${fullResult.probe.probeConfidence}, δ=${fullResult.probe.delta > 0 ? '+' : ''}${fullResult.probe.delta}pp)`);
        firebase_functions_1.logger.info(`[PHASE5]   Full:     ${fullResult.fullProbability}% (${fullResult.fullConfidence})`);
        firebase_functions_1.logger.info(`[PHASE5]   Diff:     ${fullResult.probeDifference}pp ${fullResult.probeDifference > 10 ? '⚠️ DEVIATION' : '✓'}`);
        firebase_functions_1.logger.info(`[PHASE5]   BLUF:     ${fullResult.fullBluf.slice(0, 100)}...`);
        firebase_functions_1.logger.info(`[PHASE5] ───────────────────────────────────────────────────────────────`);
    }
    firebase_functions_1.logger.info(`[PHASE5] ═══════════════════════════════════════════════════════════════`);
}
//# sourceMappingURL=controlled-runner.js.map