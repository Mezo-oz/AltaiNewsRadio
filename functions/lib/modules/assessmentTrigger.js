"use strict";
/**
 * ASSESSMENT TRIGGER ENGINE
 * =========================
 *
 * TypeScript port of Python trigger engine.
 * Decides whether a new assessment should run for a given market.
 *
 * This is a GATING layer only:
 * - Does NOT run assessments
 * - Does NOT mutate state
 * - Does NOT use ML
 * - IS explainable
 * - IS configurable
 *
 * Trigger conditions:
 * 1. INFORMATION VOLUME - new normalized records >= threshold
 * 2. MARKET MOVEMENT - Polymarket price moved >= threshold (absolute pp)
 * 3. DIVERGENCE - model vs market probability gap >= threshold
 * 4. TIME DECAY - too long since last assessment (fallback, open markets only)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.StubMarketDataProvider = exports.DEFAULT_THRESHOLDS = exports.TriggerType = void 0;
exports.getThresholds = getThresholds;
exports.shouldAssess = shouldAssess;
// ============================================================
// TYPES
// ============================================================
var TriggerType;
(function (TriggerType) {
    TriggerType["INFORMATION_VOLUME"] = "information_volume";
    TriggerType["MARKET_MOVEMENT"] = "market_movement";
    TriggerType["DIVERGENCE"] = "divergence";
    TriggerType["TIME_DECAY"] = "time_decay";
})(TriggerType || (exports.TriggerType = TriggerType = {}));
// ============================================================
// DEFAULT CONFIGURATION
// ============================================================
exports.DEFAULT_THRESHOLDS = {
    minNewRecords: 8,
    marketDeltaPp: 7.0,
    divergencePp: 10.0,
    maxDaysStale: 7,
    minHoursBetween: 1.0,
    maxLookbackDays: 7,
};
/** Per-market threshold overrides */
const MARKET_THRESHOLDS = {
// Example: high-stakes markets get tighter triggers
// 'us-presidential-election-2024': {
//   minNewRecords: 5,
//   marketDeltaPp: 5.0,
//   divergencePp: 8.0,
// },
};
function getThresholds(marketId) {
    const overrides = MARKET_THRESHOLDS[marketId] || {};
    return Object.assign(Object.assign({}, exports.DEFAULT_THRESHOLDS), overrides);
}
// ============================================================
// INDIVIDUAL TRIGGER EVALUATORS
// ============================================================
/**
 * TRIGGER 1: Information Volume
 *
 * Fire if we have enough new normalized records since last assessment.
 * This indicates new information has arrived worth analyzing.
 */
function evaluateInformationVolume(newRecordCount, threshold) {
    const fired = newRecordCount >= threshold;
    return {
        triggerType: TriggerType.INFORMATION_VOLUME,
        fired,
        reason: fired
            ? `new_records=${newRecordCount} >= ${threshold}`
            : `new_records=${newRecordCount} < ${threshold}`,
        value: newRecordCount,
        threshold,
        weight: 1.0,
    };
}
/**
 * TRIGGER 2: Market Movement
 *
 * Fire if Polymarket price has moved significantly since last assessment.
 * Uses absolute percentage points (pp), NOT percent change.
 *
 * Example: 0.50 → 0.57 = 7pp (fires at 7pp threshold)
 */
function evaluateMarketMovement(currentPrice, previousPrice, thresholdPp) {
    if (currentPrice === null || previousPrice === null) {
        return {
            triggerType: TriggerType.MARKET_MOVEMENT,
            fired: false,
            reason: 'price_data_unavailable',
            value: null,
            threshold: thresholdPp,
            weight: 1.0,
        };
    }
    // Calculate absolute delta in percentage points
    const deltaPp = Math.abs(currentPrice - previousPrice) * 100;
    const fired = deltaPp >= thresholdPp;
    return {
        triggerType: TriggerType.MARKET_MOVEMENT,
        fired,
        reason: fired
            ? `market_delta=${deltaPp.toFixed(1)}pp >= ${thresholdPp}pp`
            : `market_delta=${deltaPp.toFixed(1)}pp < ${thresholdPp}pp`,
        value: deltaPp,
        threshold: thresholdPp,
        weight: 1.0,
    };
}
/**
 * TRIGGER 3: Model-Market Divergence
 *
 * Fire if our model's probability diverges significantly from market.
 * This suggests either:
 * - We have information the market doesn't
 * - We need to update our model
 *
 * Either way, worth reassessing.
 */
function evaluateDivergence(modelProbability, marketProbability, thresholdPp) {
    if (modelProbability === null || marketProbability === null) {
        return {
            triggerType: TriggerType.DIVERGENCE,
            fired: false,
            reason: 'probability_data_unavailable',
            value: null,
            threshold: thresholdPp,
            weight: 1.0,
        };
    }
    // Calculate absolute divergence in percentage points
    const divergencePp = Math.abs(modelProbability - marketProbability) * 100;
    const fired = divergencePp >= thresholdPp;
    return {
        triggerType: TriggerType.DIVERGENCE,
        fired,
        reason: fired
            ? `divergence=${divergencePp.toFixed(1)}pp >= ${thresholdPp}pp`
            : `divergence=${divergencePp.toFixed(1)}pp < ${thresholdPp}pp`,
        value: divergencePp,
        threshold: thresholdPp,
        weight: 1.0,
    };
}
/**
 * TRIGGER 4: Time Decay (Fallback)
 *
 * Fire if too long since last assessment, BUT only if market is still open.
 * This is a safety net - ensures we don't go stale on open markets.
 *
 * Should NOT fire for closed markets (no point reassessing).
 */
function evaluateTimeDecay(lastAssessmentTimestamp, currentTimestamp, maxDays, marketOpen) {
    if (!marketOpen) {
        return {
            triggerType: TriggerType.TIME_DECAY,
            fired: false,
            reason: 'market_closed',
            value: null,
            threshold: maxDays,
            weight: 1.0,
        };
    }
    if (lastAssessmentTimestamp === null) {
        // Never assessed - definitely should run
        return {
            triggerType: TriggerType.TIME_DECAY,
            fired: true,
            reason: 'never_assessed',
            value: null,
            threshold: maxDays,
            weight: 1.0,
        };
    }
    // Calculate days since last assessment
    const msSince = currentTimestamp - lastAssessmentTimestamp;
    const daysSince = msSince / (1000 * 60 * 60 * 24);
    const fired = daysSince >= maxDays;
    return {
        triggerType: TriggerType.TIME_DECAY,
        fired,
        reason: fired
            ? `days_stale=${daysSince.toFixed(1)} >= ${maxDays}`
            : `days_stale=${daysSince.toFixed(1)} < ${maxDays}`,
        value: daysSince,
        threshold: maxDays,
        weight: 1.0,
    };
}
// ============================================================
// COOLDOWN CHECK
// ============================================================
/**
 * Check if enough time has passed since last assessment.
 *
 * Returns true if we're past cooldown (assessment allowed).
 * Returns false if too recent (assessment blocked).
 *
 * This prevents rapid-fire assessments even if triggers fire.
 */
function checkCooldown(lastAssessmentTimestamp, currentTimestamp, minHours) {
    if (lastAssessmentTimestamp === null) {
        return true; // Never assessed, no cooldown
    }
    const msSince = currentTimestamp - lastAssessmentTimestamp;
    const hoursSince = msSince / (1000 * 60 * 60);
    return hoursSince >= minHours;
}
// ============================================================
// MAIN FUNCTION
// ============================================================
/**
 * Decide whether a new assessment should run for a market.
 *
 * This is the main entry point for the trigger engine.
 *
 * @param marketId - Market identifier
 * @param dataProvider - Implementation of MarketDataProvider interface
 * @param thresholds - Optional custom thresholds (defaults to market or global)
 * @param currentTimestamp - Optional timestamp for testing (defaults to now)
 *
 * @returns AssessmentDecision with shouldRun, reasons, and debug info
 *
 * Logic:
 *   1. Check cooldown (blocks all if too recent)
 *   2. Evaluate all triggers
 *   3. Fire if ANY trigger fires
 *   4. Return full explanation
 */
async function shouldAssess(marketId, dataProvider, thresholds, currentTimestamp) {
    // Get configuration
    const effectiveThresholds = thresholds !== null && thresholds !== void 0 ? thresholds : getThresholds(marketId);
    const now = currentTimestamp !== null && currentTimestamp !== void 0 ? currentTimestamp : Date.now();
    // Gather data
    const lastAssessmentTs = await dataProvider.getLastAssessmentTimestamp(marketId);
    const marketOpen = await dataProvider.isMarketOpen(marketId);
    // Initialize debug info
    const debug = {
        marketId,
        timestamp: now,
        lastAssessment: lastAssessmentTs,
        marketOpen,
        thresholds: effectiveThresholds,
        triggers: {},
    };
    // ========================================
    // COOLDOWN CHECK (blocks everything)
    // ========================================
    const pastCooldown = checkCooldown(lastAssessmentTs, now, effectiveThresholds.minHoursBetween);
    if (!pastCooldown) {
        let hoursSince = 0;
        if (lastAssessmentTs !== null) {
            hoursSince = (now - lastAssessmentTs) / (1000 * 60 * 60);
        }
        debug['cooldownBlocked'] = true;
        debug['hoursSinceLastAssessment'] = Math.round(hoursSince * 100) / 100;
        return {
            shouldRun: false,
            reasons: [`cooldown: ${hoursSince.toFixed(1)}h < ${effectiveThresholds.minHoursBetween}h`],
            triggersFired: [],
            debug,
        };
    }
    // ========================================
    // GATHER DATA FOR TRIGGERS
    // ========================================
    // Count new records since last assessment
    const sinceTs = lastAssessmentTs !== null && lastAssessmentTs !== void 0 ? lastAssessmentTs : 0;
    const newRecordCount = await dataProvider.countNewRecords(marketId, sinceTs);
    // Get prices
    // For market movement: cap lookback to prevent artificial deltas from old assessments
    const maxLookbackMs = effectiveThresholds.maxLookbackDays * 24 * 60 * 60 * 1000;
    const priceLookbackTs = Math.max(sinceTs, now - maxLookbackMs);
    const currentPrice = await dataProvider.getCurrentMarketPrice(marketId);
    const previousPrice = lastAssessmentTs !== null
        ? await dataProvider.getMarketPriceAt(marketId, priceLookbackTs)
        : null;
    // Get model probability
    const modelProb = await dataProvider.getLastModelProbability(marketId);
    debug['data'] = {
        newRecordCount,
        currentPrice,
        previousPrice,
        modelProbability: modelProb,
        priceLookbackTs,
    };
    // ========================================
    // EVALUATE ALL TRIGGERS
    // ========================================
    const triggerResults = [];
    const triggersDebug = {};
    // 1. Information Volume
    const infoTrigger = evaluateInformationVolume(newRecordCount, effectiveThresholds.minNewRecords);
    triggerResults.push(infoTrigger);
    triggersDebug['information_volume'] = {
        fired: infoTrigger.fired,
        value: infoTrigger.value,
        threshold: infoTrigger.threshold,
        weight: infoTrigger.weight,
    };
    // 2. Market Movement
    const marketTrigger = evaluateMarketMovement(currentPrice, previousPrice, effectiveThresholds.marketDeltaPp);
    triggerResults.push(marketTrigger);
    triggersDebug['market_movement'] = {
        fired: marketTrigger.fired,
        value: marketTrigger.value,
        threshold: marketTrigger.threshold,
        weight: marketTrigger.weight,
    };
    // 3. Divergence
    const divergenceTrigger = evaluateDivergence(modelProb, currentPrice, effectiveThresholds.divergencePp);
    triggerResults.push(divergenceTrigger);
    triggersDebug['divergence'] = {
        fired: divergenceTrigger.fired,
        value: divergenceTrigger.value,
        threshold: divergenceTrigger.threshold,
        weight: divergenceTrigger.weight,
    };
    // 4. Time Decay (fallback)
    const timeTrigger = evaluateTimeDecay(lastAssessmentTs, now, effectiveThresholds.maxDaysStale, marketOpen);
    triggerResults.push(timeTrigger);
    triggersDebug['time_decay'] = {
        fired: timeTrigger.fired,
        value: timeTrigger.value,
        threshold: timeTrigger.threshold,
        weight: timeTrigger.weight,
    };
    debug['triggers'] = triggersDebug;
    // ========================================
    // AGGREGATE RESULTS
    // ========================================
    const firedTriggers = triggerResults.filter(t => t.fired);
    const shouldRun = firedTriggers.length > 0;
    const reasons = firedTriggers.map(t => t.reason);
    const triggersFired = firedTriggers.map(t => t.triggerType);
    return {
        shouldRun,
        reasons,
        triggersFired,
        debug,
    };
}
// ============================================================
// STUB DATA PROVIDER (for testing)
// ============================================================
class StubMarketDataProvider {
    constructor(lastAssessmentTs = null, newRecordCount = 0, currentPrice = null, previousPrice = null, modelProbability = null, marketOpen = true) {
        this.lastAssessmentTs = lastAssessmentTs;
        this.newRecordCount = newRecordCount;
        this.currentPrice = currentPrice;
        this.previousPrice = previousPrice;
        this.modelProbability = modelProbability;
        this.marketOpen = marketOpen;
    }
    async getLastAssessmentTimestamp(_marketId) {
        return this.lastAssessmentTs;
    }
    async countNewRecords(_marketId, _sinceTimestamp) {
        return this.newRecordCount;
    }
    async getCurrentMarketPrice(_marketId) {
        return this.currentPrice;
    }
    async getMarketPriceAt(_marketId, _timestamp) {
        return this.previousPrice;
    }
    async getLastModelProbability(_marketId) {
        return this.modelProbability;
    }
    async isMarketOpen(_marketId) {
        return this.marketOpen;
    }
}
exports.StubMarketDataProvider = StubMarketDataProvider;
//# sourceMappingURL=assessmentTrigger.js.map