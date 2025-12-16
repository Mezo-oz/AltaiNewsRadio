"use strict";
/**
 * Smart Assessment Trigger
 *
 * Intelligently triggers deep assessments only when needed:
 * - New high-significance OSINT arrives
 * - Market divergence exceeds threshold
 * - Assessment is stale (>24h for high-volume markets)
 * - Polymarket price moved significantly
 *
 * Add to: functions/src/modules/smartAssessmentTrigger.ts
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSmartTriggerStatus = exports.smartTriggerNow = exports.smartTriggerDaily = exports.smartTriggerHourly = void 0;
exports.onHighSignificanceOsint = onHighSignificanceOsint;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
// ============================================================
// CONFIGURATION
// ============================================================
const CONFIG = {
    // Staleness thresholds (in hours)
    STALE_HIGH_VOLUME: 24, // High volume markets: refresh daily
    STALE_MEDIUM_VOLUME: 48, // Medium volume: every 2 days
    STALE_LOW_VOLUME: 72, // Low volume: every 3 days
    // Volume thresholds (USD)
    HIGH_VOLUME_THRESHOLD: 50000,
    MEDIUM_VOLUME_THRESHOLD: 10000,
    // Divergence thresholds (percentage points)
    DIVERGENCE_TRIGGER: 15, // Reassess if AIE vs PM differs by 15+
    PRICE_MOVE_TRIGGER: 10, // Reassess if PM moved 10+ points since last
    // OSINT significance
    MIN_OSINT_SIGNIFICANCE: 'high', // Only trigger on high significance
    // Rate limiting
    MAX_ASSESSMENTS_PER_HOUR: 20,
    DELAY_BETWEEN_ASSESSMENTS_MS: 3000,
    // Regions to monitor
    REGIONS: ['ukraine', 'gaza', 'israel', 'china', 'iran', 'syria']
};
// ============================================================
// MAIN TRIGGER LOGIC
// ============================================================
/**
 * Check if a market needs reassessment
 */
async function checkMarketNeedsAssessment(db, region, marketId, market) {
    var _a, _b;
    const now = Date.now();
    const assessment = market.deepAssessment;
    const volume = market.volume || 0;
    // Determine staleness threshold based on volume
    let staleThresholdHours = CONFIG.STALE_LOW_VOLUME;
    if (volume >= CONFIG.HIGH_VOLUME_THRESHOLD) {
        staleThresholdHours = CONFIG.STALE_HIGH_VOLUME;
    }
    else if (volume >= CONFIG.MEDIUM_VOLUME_THRESHOLD) {
        staleThresholdHours = CONFIG.STALE_MEDIUM_VOLUME;
    }
    // Calculate hours since last assessment
    const lastAssessmentTime = (assessment === null || assessment === void 0 ? void 0 : assessment.timestamp) || 0;
    const hoursSinceAssessment = (now - lastAssessmentTime) / (1000 * 60 * 60);
    // Get current Polymarket probability
    const currentPmProb = ((_b = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.price)
        ? Math.round(market.outcomes[0].price * 100)
        : null;
    // Get last assessed PM probability
    const lastPmProb = assessment === null || assessment === void 0 ? void 0 : assessment._polymarketProb;
    // Get our probability
    const ourProb = assessment === null || assessment === void 0 ? void 0 : assessment.probability;
    // ============================================================
    // CHECK 1: No assessment exists
    // ============================================================
    if (!assessment) {
        return {
            marketId,
            region,
            reason: 'NO_ASSESSMENT',
            priority: volume >= CONFIG.HIGH_VOLUME_THRESHOLD ? 'high' : 'medium',
            details: {}
        };
    }
    // ============================================================
    // CHECK 2: Assessment is stale
    // ============================================================
    if (hoursSinceAssessment > staleThresholdHours) {
        return {
            marketId,
            region,
            reason: 'STALE',
            priority: volume >= CONFIG.HIGH_VOLUME_THRESHOLD ? 'high' : 'medium',
            details: {
                lastAssessment: lastAssessmentTime,
                hoursStale: Math.round(hoursSinceAssessment)
            }
        };
    }
    // ============================================================
    // CHECK 3: Significant Polymarket price move since last assessment
    // ============================================================
    if (currentPmProb !== null && lastPmProb !== null) {
        const priceMoveFromLast = Math.abs(currentPmProb - lastPmProb);
        if (priceMoveFromLast >= CONFIG.PRICE_MOVE_TRIGGER) {
            return {
                marketId,
                region,
                reason: 'PRICE_MOVE',
                priority: 'high',
                details: {
                    lastAssessment: lastAssessmentTime,
                    priceMoveFromLast
                }
            };
        }
    }
    // ============================================================
    // CHECK 4: High divergence between AIE and Polymarket
    // ============================================================
    if (ourProb !== null && currentPmProb !== null) {
        const currentDivergence = Math.abs(ourProb - currentPmProb);
        // Only trigger if divergence increased significantly
        if (currentDivergence >= CONFIG.DIVERGENCE_TRIGGER) {
            // Check if we already assessed with similar divergence recently (avoid loops)
            const lastDivergence = Math.abs(ourProb - (lastPmProb || currentPmProb));
            if (currentDivergence > lastDivergence + 5) {
                return {
                    marketId,
                    region,
                    reason: 'DIVERGENCE_INCREASED',
                    priority: 'medium',
                    details: {
                        lastAssessment: lastAssessmentTime,
                        currentDivergence
                    }
                };
            }
        }
    }
    // ============================================================
    // CHECK 5: New high-significance OSINT since last assessment
    // ============================================================
    const osintSnap = await db.ref(`osint_packets/${region}/packets`)
        .orderByChild('timestamp')
        .startAt(lastAssessmentTime)
        .once('value');
    const newOsint = osintSnap.val() ? Object.values(osintSnap.val()) : [];
    const highSigOsint = newOsint.filter((o) => o.significance === 'high' || o.significance === 'critical');
    if (highSigOsint.length >= 3) {
        return {
            marketId,
            region,
            reason: 'NEW_OSINT',
            priority: 'high',
            details: {
                lastAssessment: lastAssessmentTime,
                newOsintCount: highSigOsint.length
            }
        };
    }
    // No reassessment needed
    return null;
}
/**
 * Trigger assessment for a single market (calls V2 endpoint internally)
 */
async function triggerAssessment(db, region, marketId) {
    var _a, _b;
    try {
        // Import the assessment logic directly to avoid HTTP overhead
        const { runReasoningLayer, runSynthesisLayer, runValidationLayer } = await Promise.resolve().then(() => __importStar(require('./gemini-client')));
        // Get market data
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        if (!market) {
            return { success: false, error: 'Market not found' };
        }
        const marketQuestion = market.question || market.title;
        const polymarketProb = ((_b = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.price)
            ? Math.round(market.outcomes[0].price * 100)
            : 50;
        // Gather context
        const [indicatorsSnap, osintSnap, worldModelSnap] = await Promise.all([
            db.ref(`indicators/${region}`).orderByChild('timestamp').limitToLast(20).once('value'),
            db.ref(`osint_packets/${region}/packets`).orderByChild('timestamp').limitToLast(15).once('value'),
            db.ref(`worldModel/${region}`).once('value')
        ]);
        const indicators = indicatorsSnap.val() ? Object.values(indicatorsSnap.val()) : [];
        const osintPackets = osintSnap.val() ? Object.values(osintSnap.val()) : [];
        const worldModel = worldModelSnap.val() || {};
        const osintSummaries = osintPackets
            .slice(0, 15)
            .map((p) => `[${p.source || 'OSINT'}] ${p.title || p.headline}: ${p.summary || ''}`);
        const worldModelContext = formatWorldModel(worldModel, region);
        // Run the 3-layer pipeline
        const reasoning = await runReasoningLayer(marketQuestion, polymarketProb, indicators, worldModelContext, osintSummaries);
        const synthesis = await runSynthesisLayer(marketQuestion, reasoning);
        const validation = await runValidationLayer(marketQuestion, reasoning, synthesis);
        // Apply corrections
        let finalProbability = synthesis.probability;
        if (finalProbability < 5)
            finalProbability = 5;
        if (finalProbability > 95)
            finalProbability = 95;
        if (validation.corrected_probability) {
            finalProbability = validation.corrected_probability;
        }
        // Build and save assessment
        const assessment = {
            probability: finalProbability,
            confidence: synthesis.confidence,
            bluf: synthesis.bluf,
            drivers: synthesis.drivers,
            risks: synthesis.risks,
            keyEvidence: synthesis.drivers.slice(0, 3),
            alternativeScenarios: reasoning.scenarios.map(s => ({
                scenario: s.name,
                probability: `${s.probability}%`,
                description: s.description
            })),
            keyActors: reasoning.key_actors,
            stance: finalProbability > 55 ? 'YES_LEAN' : finalProbability < 45 ? 'NO_LEAN' : 'NEUTRAL',
            timestamp: Date.now(),
            _polymarketProb: polymarketProb,
            _model: 'gemini-2.5-pro',
            _triggeredBy: 'smartTrigger',
            _validation: { passed: validation.valid, issues: validation.issues }
        };
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessment);
        return { success: true };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
}
// ============================================================
// SCHEDULED TRIGGERS
// ============================================================
/**
 * Hourly scan - check for price moves and divergence
 * Runs every hour, checks high-volume markets
 */
exports.smartTriggerHourly = (0, scheduler_1.onSchedule)({
    schedule: '0 * * * *', // Every hour
    timeZone: 'UTC',
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey]
}, async (event) => {
    const db = (0, utils_1.getDb)();
    firebase_functions_1.logger.info('[SmartTrigger] Starting hourly scan...');
    const results = {
        marketsChecked: 0,
        assessmentsNeeded: 0,
        assessmentsTriggered: 0,
        skipped: 0,
        results: []
    };
    let assessmentsThisRun = 0;
    for (const region of CONFIG.REGIONS) {
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const markets = marketsSnap.val() || {};
        for (const [marketId, market] of Object.entries(markets)) {
            results.marketsChecked++;
            // Only check high-volume markets hourly
            if ((market.volume || 0) < CONFIG.HIGH_VOLUME_THRESHOLD) {
                continue;
            }
            const need = await checkMarketNeedsAssessment(db, region, marketId, market);
            if (need && (need.reason === 'PRICE_MOVE' || need.reason === 'DIVERGENCE_INCREASED')) {
                results.assessmentsNeeded++;
                if (assessmentsThisRun >= CONFIG.MAX_ASSESSMENTS_PER_HOUR) {
                    results.skipped++;
                    results.results.push({ marketId, status: 'skipped', reason: 'Rate limit' });
                    continue;
                }
                firebase_functions_1.logger.info(`[SmartTrigger] Triggering ${marketId}: ${need.reason}`);
                const result = await triggerAssessment(db, region, marketId);
                if (result.success) {
                    results.assessmentsTriggered++;
                    results.results.push({ marketId, status: 'triggered', reason: need.reason });
                }
                else {
                    results.results.push({ marketId, status: 'error', reason: result.error || 'Unknown' });
                }
                assessmentsThisRun++;
                await new Promise(resolve => setTimeout(resolve, CONFIG.DELAY_BETWEEN_ASSESSMENTS_MS));
            }
        }
    }
    firebase_functions_1.logger.info(`[SmartTrigger] Hourly complete:`, results);
});
/**
 * Daily scan - check for staleness and new OSINT
 * Runs once per day, comprehensive check
 */
exports.smartTriggerDaily = (0, scheduler_1.onSchedule)({
    schedule: '0 6 * * *', // 6 AM UTC daily
    timeZone: 'UTC',
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey]
}, async (event) => {
    const db = (0, utils_1.getDb)();
    firebase_functions_1.logger.info('[SmartTrigger] Starting daily scan...');
    const assessmentQueue = [];
    // Gather all markets needing assessment
    for (const region of CONFIG.REGIONS) {
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const markets = marketsSnap.val() || {};
        for (const [marketId, market] of Object.entries(markets)) {
            const need = await checkMarketNeedsAssessment(db, region, marketId, market);
            if (need) {
                assessmentQueue.push(need);
            }
        }
    }
    // Sort by priority
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    assessmentQueue.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
    firebase_functions_1.logger.info(`[SmartTrigger] Found ${assessmentQueue.length} markets needing assessment`);
    // Process up to limit
    const toProcess = assessmentQueue.slice(0, CONFIG.MAX_ASSESSMENTS_PER_HOUR);
    let triggered = 0;
    for (const need of toProcess) {
        firebase_functions_1.logger.info(`[SmartTrigger] Processing ${need.marketId}: ${need.reason} (${need.priority})`);
        const result = await triggerAssessment(db, need.region, need.marketId);
        if (result.success) {
            triggered++;
        }
        else {
            firebase_functions_1.logger.error(`[SmartTrigger] Failed ${need.marketId}: ${result.error}`);
        }
        await new Promise(resolve => setTimeout(resolve, CONFIG.DELAY_BETWEEN_ASSESSMENTS_MS));
    }
    firebase_functions_1.logger.info(`[SmartTrigger] Daily complete: ${triggered}/${toProcess.length} triggered`);
    // Save audit log
    await db.ref('system/smartTrigger/lastDaily').set({
        timestamp: Date.now(),
        checked: assessmentQueue.length,
        triggered,
        queued: assessmentQueue.length - toProcess.length
    });
});
// ============================================================
// OSINT-TRIGGERED ASSESSMENT
// ============================================================
/**
 * Call this from your OSINT ingestion when high-significance intel arrives
 */
async function onHighSignificanceOsint(db, region, osintPacket) {
    // Only trigger for high/critical significance
    if (osintPacket.significance !== 'high' && osintPacket.significance !== 'critical') {
        return;
    }
    firebase_functions_1.logger.info(`[SmartTrigger] High-sig OSINT received for ${region}`);
    // Find markets in this region that might be affected
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = marketsSnap.val() || {};
    // Queue high-volume markets for reassessment
    const highVolumeMarkets = Object.entries(markets)
        .filter(([_, m]) => (m.volume || 0) >= CONFIG.HIGH_VOLUME_THRESHOLD)
        .slice(0, 3); // Max 3 per OSINT trigger
    for (const [marketId, market] of highVolumeMarkets) {
        const assessment = market.deepAssessment;
        const hoursSince = (assessment === null || assessment === void 0 ? void 0 : assessment.timestamp)
            ? (Date.now() - assessment.timestamp) / (1000 * 60 * 60)
            : Infinity;
        // Only reassess if not assessed in last 4 hours
        if (hoursSince > 4) {
            firebase_functions_1.logger.info(`[SmartTrigger] Queuing ${marketId} due to high-sig OSINT`);
            // Add to queue (processed by hourly job)
            await db.ref(`system/smartTrigger/queue/${marketId}`).set({
                region,
                reason: 'HIGH_SIG_OSINT',
                osintId: osintPacket.id,
                queuedAt: Date.now()
            });
        }
    }
}
// ============================================================
// MANUAL TRIGGER ENDPOINT
// ============================================================
/**
 * HTTP endpoint to manually check and trigger assessments
 */
exports.smartTriggerNow = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey]
}, async (req, res) => {
    var _a, _b, _c;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    const region = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region) || req.query.region;
    const limit = parseInt(((_b = req.body) === null || _b === void 0 ? void 0 : _b.limit) || req.query.limit || '10');
    const dryRun = ((_c = req.body) === null || _c === void 0 ? void 0 : _c.dryRun) || req.query.dryRun === 'true';
    try {
        const regions = region ? [region] : CONFIG.REGIONS;
        const assessmentQueue = [];
        for (const r of regions) {
            const marketsSnap = await db.ref(`polymarketMarkets/${r}`).once('value');
            const markets = marketsSnap.val() || {};
            for (const [marketId, market] of Object.entries(markets)) {
                const need = await checkMarketNeedsAssessment(db, r, marketId, market);
                if (need) {
                    assessmentQueue.push(need);
                }
            }
        }
        // Sort by priority
        const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
        assessmentQueue.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
        if (dryRun) {
            res.json({
                dryRun: true,
                marketsNeedingAssessment: assessmentQueue.length,
                queue: assessmentQueue.slice(0, limit)
            });
            return;
        }
        // Process
        const toProcess = assessmentQueue.slice(0, limit);
        const results = [];
        for (const need of toProcess) {
            const result = await triggerAssessment(db, need.region, need.marketId);
            results.push({
                marketId: need.marketId,
                reason: need.reason,
                success: result.success,
                error: result.error
            });
            await new Promise(resolve => setTimeout(resolve, CONFIG.DELAY_BETWEEN_ASSESSMENTS_MS));
        }
        res.json({
            success: true,
            processed: results.length,
            remaining: assessmentQueue.length - results.length,
            results
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[SmartTrigger] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get trigger status and queue
 */
exports.getSmartTriggerStatus = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const [lastDailySnap, queueSnap] = await Promise.all([
            db.ref('system/smartTrigger/lastDaily').once('value'),
            db.ref('system/smartTrigger/queue').once('value')
        ]);
        res.json({
            config: CONFIG,
            lastDaily: lastDailySnap.val(),
            queuedMarkets: queueSnap.val() ? Object.keys(queueSnap.val()).length : 0
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// UTILITY
// ============================================================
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
    if (sections.length === 0) {
        const defaults = {
            ukraine: 'Ongoing Russia-Ukraine conflict since Feb 2022. Front lines relatively static.',
            gaza: 'Israel-Hamas conflict ongoing since Oct 7 2023.',
            israel: 'Post-Oct 7 security posture. Regional tensions elevated.',
            china: 'Taiwan Strait tensions. US strategic ambiguity.',
            iran: 'Nuclear negotiations stalled. Regional proxy network active.',
            syria: 'Civil war largely frozen. Assad regime controls most territory.'
        };
        sections.push(defaults[region] || 'No specific world model available.');
    }
    return sections.join('\n\n');
}
//# sourceMappingURL=smartAssessmentTrigger.js.map