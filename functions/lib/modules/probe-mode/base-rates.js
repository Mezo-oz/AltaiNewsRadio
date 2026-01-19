"use strict";
/**
 * BASE RATE LIBRARY
 *
 * Historical base rates for common geopolitical event types.
 * These are STARTING POINTS, not predictions.
 *
 * Sources:
 * - UCDP (Uppsala Conflict Data Program)
 * - Archigos (political leaders dataset)
 * - ISW (Institute for the Study of War)
 * - Historical analysis
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BASE_RATES = void 0;
exports.getBaseRate = getBaseRate;
exports.inferMarketType = inferMarketType;
exports.BASE_RATES = {
    // ═══════════════════════════════════════════════════════════════════════════
    // CONFLICT EVENTS
    // ═══════════════════════════════════════════════════════════════════════════
    'ceasefire_30d': {
        rate: 8,
        rationale: 'Historical frequency of ceasefires within 30 days during active conflict, absent formal negotiations',
        sources: ['UCDP dataset', 'Historical analysis'],
        lastUpdated: '2025-01'
    },
    'ceasefire_90d': {
        rate: 15,
        rationale: 'Historical frequency of ceasefires within 90 days during active conflict',
        sources: ['UCDP dataset'],
        lastUpdated: '2025-01'
    },
    'escalation_nuclear_threat': {
        rate: 2,
        rationale: 'Base rate for explicit nuclear threats translating to use, historical Cold War + post-Cold War data',
        sources: ['Nuclear threat literature', 'Historical precedent'],
        lastUpdated: '2025-01'
    },
    'territorial_capture_30d': {
        rate: 12,
        rationale: 'Probability of significant territorial change in active conflict within 30 days',
        sources: ['ISW historical data', 'UCDP'],
        lastUpdated: '2025-01'
    },
    // ═══════════════════════════════════════════════════════════════════════════
    // POLITICAL EVENTS
    // ═══════════════════════════════════════════════════════════════════════════
    'leadership_change_90d': {
        rate: 5,
        rationale: 'Base rate for unscheduled leadership change in stable autocracy within 90 days',
        sources: ['Archigos dataset', 'Political science literature'],
        lastUpdated: '2025-01'
    },
    'sanctions_new_package': {
        rate: 25,
        rationale: 'Probability of new sanctions package when political momentum exists',
        sources: ['Historical sanctions data'],
        lastUpdated: '2025-01'
    },
    'diplomatic_breakthrough': {
        rate: 10,
        rationale: 'Base rate for significant diplomatic progress absent visible negotiations',
        sources: ['Historical negotiation data'],
        lastUpdated: '2025-01'
    },
    // ═══════════════════════════════════════════════════════════════════════════
    // MILITARY EVENTS
    // ═══════════════════════════════════════════════════════════════════════════
    'major_offensive_30d': {
        rate: 20,
        rationale: 'Probability of major offensive operation in active conflict within 30 days',
        sources: ['ISW', 'Historical conflict data'],
        lastUpdated: '2025-01'
    },
    'weapons_delivery_confirmed': {
        rate: 35,
        rationale: 'Base rate for announced weapons package actually being delivered within stated timeframe',
        sources: ['Historical military aid tracking'],
        lastUpdated: '2025-01'
    },
    // ═══════════════════════════════════════════════════════════════════════════
    // DEFAULTS
    // ═══════════════════════════════════════════════════════════════════════════
    'unknown_binary': {
        rate: 50,
        rationale: 'Maximum entropy prior for unknown binary event',
        sources: ['Information theory'],
        lastUpdated: '2025-01'
    }
};
/**
 * Get base rate for a market type, with fallback to unknown_binary
 */
function getBaseRate(marketType) {
    return exports.BASE_RATES[marketType] || exports.BASE_RATES['unknown_binary'];
}
/**
 * Infer market type from question text (simple keyword heuristics)
 * Returns key into BASE_RATES
 */
function inferMarketType(question) {
    const q = question.toLowerCase();
    // Conflict events
    if (q.includes('ceasefire') || q.includes('peace deal') || q.includes('armistice')) {
        return q.includes('90') || q.includes('three month') ? 'ceasefire_90d' : 'ceasefire_30d';
    }
    if (q.includes('nuclear'))
        return 'escalation_nuclear_threat';
    if (q.includes('capture') || q.includes('take') || q.includes('fall') || q.includes('control')) {
        return 'territorial_capture_30d';
    }
    // Political events
    if (q.includes('resign') || q.includes('overthrow') || q.includes('replace') || q.includes('step down')) {
        return 'leadership_change_90d';
    }
    if (q.includes('sanction'))
        return 'sanctions_new_package';
    // Military events
    if (q.includes('offensive') || q.includes('attack') || q.includes('assault') || q.includes('invade')) {
        return 'major_offensive_30d';
    }
    if (q.includes('deliver') || q.includes('send') || q.includes('provide') || q.includes('supply')) {
        return 'weapons_delivery_confirmed';
    }
    // Diplomatic
    if (q.includes('diplomacy') || q.includes('negotiat') || q.includes('talk') || q.includes('summit')) {
        return 'diplomatic_breakthrough';
    }
    return 'unknown_binary';
}
//# sourceMappingURL=base-rates.js.map