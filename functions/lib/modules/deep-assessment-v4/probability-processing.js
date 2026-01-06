"use strict";
/**
 * PROBABILITY PROCESSING
 *
 * Clamping, dampening, and outcome inference.
 *
 * @version 4.4
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampProbability = clampProbability;
exports.inferDominantOutcome = inferDominantOutcome;
exports.isGreatPowerConflictMarket = isGreatPowerConflictMarket;
exports.dampenGreatPowerConfidence = dampenGreatPowerConfidence;
const firebase_functions_1 = require("firebase-functions");
// ═══════════════════════════════════════════════════════════════════════════════
// PROBABILITY CLAMPING
// ═══════════════════════════════════════════════════════════════════════════════
function clampProbability(rawProbability, confidenceBand, breakConditionsMet) {
    if (!confidenceBand) {
        return { clamped: rawProbability, wasApplied: false };
    }
    const [minBand, maxBand] = confidenceBand;
    const minPct = minBand * 100;
    const maxPct = maxBand * 100;
    if (breakConditionsMet.length > 0) {
        firebase_functions_1.logger.info(`[V4] Break conditions met: ${breakConditionsMet.join(', ')} — bypassing confidence band`);
        return { clamped: rawProbability, wasApplied: false };
    }
    if (rawProbability < minPct) {
        firebase_functions_1.logger.info(`[V4] Clamping probability from ${rawProbability}% to ${minPct}% (min band)`);
        return { clamped: minPct, wasApplied: true };
    }
    if (rawProbability > maxPct) {
        firebase_functions_1.logger.info(`[V4] Clamping probability from ${rawProbability}% to ${maxPct}% (max band)`);
        return { clamped: maxPct, wasApplied: true };
    }
    return { clamped: rawProbability, wasApplied: false };
}
// ═══════════════════════════════════════════════════════════════════════════════
// DOMINANT OUTCOME INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════
function inferDominantOutcome(_bluf, probability, marketQuestion) {
    const outcome = probability >= 50 ? 'YES' : 'NO';
    firebase_functions_1.logger.info(`[V4] Dominant outcome: ${outcome} (probability=${probability}%)`);
    return outcome;
}
function isGreatPowerConflictMarket(question) {
    const q = question.toLowerCase();
    // NATO vs Russia
    if ((q.includes('nato') && q.includes('russia')) ||
        (q.includes('nato') && q.includes('russian'))) {
        if (q.includes('military') || q.includes('clash') || q.includes('war') ||
            q.includes('attack') || q.includes('conflict') || q.includes('strike')) {
            return { isGreatPower: true, conflictType: 'nato_russia', baseRateCap: 35 };
        }
    }
    // US vs China
    if ((q.includes('united states') || q.includes('u.s.') || q.includes('us ') || q.includes('america')) &&
        q.includes('china')) {
        if (q.includes('military') || q.includes('war') || q.includes('conflict') ||
            q.includes('attack') || q.includes('invasion')) {
            return { isGreatPower: true, conflictType: 'us_china', baseRateCap: 30 };
        }
    }
    // Nuclear
    if (q.includes('nuclear') && (q.includes('use') || q.includes('weapon') || q.includes('strike') || q.includes('attack'))) {
        return { isGreatPower: true, conflictType: 'nuclear', baseRateCap: 15 };
    }
    // General great power
    if (q.includes('world war') || q.includes('global war') ||
        (q.includes('great power') && q.includes('war'))) {
        return { isGreatPower: true, conflictType: 'general_great_power', baseRateCap: 25 };
    }
    return { isGreatPower: false, conflictType: null, baseRateCap: 100 };
}
const GREAT_POWER_BASE_RATES = {
    'nato_russia': 5,
    'us_china': 3,
    'nuclear': 1,
    'general_great_power': 5
};
function dampenGreatPowerConfidence(rawProbability, conflictInfo) {
    if (!conflictInfo.isGreatPower) {
        return {
            dampened: rawProbability,
            wasApplied: false,
            explanation: 'Not a great power conflict market'
        };
    }
    const cap = conflictInfo.baseRateCap;
    if (rawProbability <= cap) {
        return {
            dampened: rawProbability,
            wasApplied: false,
            explanation: `Raw probability (${rawProbability}%) within bounds for ${conflictInfo.conflictType}`
        };
    }
    const baseRate = GREAT_POWER_BASE_RATES[conflictInfo.conflictType || 'general_great_power'] || 5;
    const blendWeight = 0.3;
    let dampened = rawProbability * (1 - blendWeight) + baseRate * blendWeight;
    if (dampened > cap)
        dampened = cap;
    if (dampened > rawProbability)
        dampened = rawProbability;
    firebase_functions_1.logger.info(`[V4] Great power dampening: ${rawProbability}% → ${dampened.toFixed(1)}%`);
    return {
        dampened: Math.round(dampened),
        wasApplied: true,
        explanation: `Dampened from ${rawProbability}% to ${Math.round(dampened)}% due to ${conflictInfo.conflictType}`
    };
}
//# sourceMappingURL=probability-processing.js.map