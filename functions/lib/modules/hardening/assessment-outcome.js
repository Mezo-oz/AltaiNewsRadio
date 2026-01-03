"use strict";
/**
 * Assessment Outcome Standardization
 *
 * INVARIANT: All assessments MUST return a standardized outcome
 * INVARIANT: No forced probabilities - abstention is valid
 * INVARIANT: Negative indicators must be explicitly surfaced
 *
 * @version 1.1
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.HARD_ABSTENTION_THRESHOLDS = exports.NEGATIVE_INDICATOR_TEMPLATES = void 0;
exports.createAssessedOutcome = createAssessedOutcome;
exports.createAbstainedOutcome = createAbstainedOutcome;
exports.getNegativeIndicatorsForMarket = getNegativeIndicatorsForMarket;
exports.formatNegativeIndicators = formatNegativeIndicators;
exports.checkHardAbstention = checkHardAbstention;
exports.logHardAbstention = logHardAbstention;
exports.shouldAbstain = shouldAbstain;
exports.validateAssessmentOutcome = validateAssessmentOutcome;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// NEGATIVE INDICATOR TEMPLATES BY DOMAIN
// ============================================================
exports.NEGATIVE_INDICATOR_TEMPLATES = {
    // Leadership change indicators
    leadership_change: [
        {
            indicator: 'No elite defections',
            description: 'No reported defections from inner circle or key officials',
            expectedIf: 'Regime instability increasing',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No security service reshuffle',
            description: 'No changes in FSB/GRU/security leadership',
            expectedIf: 'Coup concerns or internal power struggle',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No emergency succession signals',
            description: 'No unusual activity around potential successors',
            expectedIf: 'Leader health concerns',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No capital flight indicators',
            description: 'No unusual movement of oligarch assets',
            expectedIf: 'Regime collapse anticipated',
            significance: 'medium',
            checkedAt: 0
        }
    ],
    // Military operation indicators
    military_operation: [
        {
            indicator: 'No troop concentration',
            description: 'No unusual buildup at staging areas',
            expectedIf: 'Offensive imminent',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No logistics surge',
            description: 'No increased supply convoy activity',
            expectedIf: 'Major operation planned',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No communications blackout',
            description: 'Normal SIGINT/COMINT patterns',
            expectedIf: 'Operational security for attack',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No evacuation warnings',
            description: 'No civilian evacuation orders issued',
            expectedIf: 'Urban combat expected',
            significance: 'medium',
            checkedAt: 0
        }
    ],
    // Ceasefire indicators
    ceasefire: [
        {
            indicator: 'No back-channel contacts',
            description: 'No reports of informal negotiations',
            expectedIf: 'Peace talks progressing',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No de-escalation gestures',
            description: 'No prisoner exchanges or humanitarian corridors',
            expectedIf: 'Trust-building measures underway',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No mediator engagement',
            description: 'No active third-party mediation',
            expectedIf: 'Serious negotiations',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No rhetoric softening',
            description: 'Inflammatory language continues',
            expectedIf: 'Political preparation for deal',
            significance: 'low',
            checkedAt: 0
        }
    ],
    // Escalation indicators
    escalation: [
        {
            indicator: 'No nuclear posture changes',
            description: 'No movement of strategic assets',
            expectedIf: 'Nuclear escalation considered',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No alliance activation',
            description: 'No Article 5 or mutual defense discussions',
            expectedIf: 'Conflict widening',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No mobilization orders',
            description: 'No new conscription or reserve callups',
            expectedIf: 'Major escalation planned',
            significance: 'high',
            checkedAt: 0
        }
    ],
    // Territorial control indicators
    territorial_control: [
        {
            indicator: 'No logistics buildup',
            description: 'No visible supply concentration in staging areas',
            expectedIf: 'Major ground offensive planned',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No defensive preparations',
            description: 'No fortification or trench construction observed',
            expectedIf: 'Territory expected to be contested',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No civilian evacuation',
            description: 'No evacuation orders or refugee movements',
            expectedIf: 'Urban combat anticipated',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No air superiority changes',
            description: 'Air defense and air activity unchanged',
            expectedIf: 'Air campaign preceding ground operation',
            significance: 'high',
            checkedAt: 0
        }
    ],
    // Sanctions indicators
    sanctions: [
        {
            indicator: 'No new designations announced',
            description: 'No additions to sanctions lists',
            expectedIf: 'Escalating economic pressure',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No secondary sanctions threats',
            description: 'No warnings to third-party countries',
            expectedIf: 'Sanctions enforcement intensifying',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No evasion crackdown',
            description: 'No enforcement actions against sanctions circumvention',
            expectedIf: 'Sanctions regime being strengthened',
            significance: 'low',
            checkedAt: 0
        },
        {
            indicator: 'No diplomatic signals on relief',
            description: 'No back-channel discussions on sanctions easing',
            expectedIf: 'Sanctions relief being negotiated',
            significance: 'high',
            checkedAt: 0
        }
    ],
    // Diplomacy indicators
    diplomacy: [
        {
            indicator: 'No envoy visits',
            description: 'No high-level diplomatic visits scheduled',
            expectedIf: 'Active diplomatic track',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No framework proposals',
            description: 'No new peace/agreement frameworks circulated',
            expectedIf: 'Negotiations progressing',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No mediator engagement',
            description: 'No active third-party mediation',
            expectedIf: 'Serious negotiations underway',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No confidence-building measures',
            description: 'No prisoner exchanges, humanitarian corridors, or ceasefires',
            expectedIf: 'Trust being built for larger agreement',
            significance: 'medium',
            checkedAt: 0
        }
    ],
    // Economic shock indicators
    economic_shock: [
        {
            indicator: 'No currency intervention',
            description: 'Central bank not intervening to stabilize currency',
            expectedIf: 'Currency crisis developing',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No emergency rate hikes',
            description: 'No emergency interest rate adjustments',
            expectedIf: 'Capital flight or inflation crisis',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No bank runs reported',
            description: 'No unusual deposit withdrawals',
            expectedIf: 'Financial system instability',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No supply disruptions',
            description: 'Critical goods remain available',
            expectedIf: 'Economic collapse imminent',
            significance: 'medium',
            checkedAt: 0
        }
    ],
    // Internal unrest indicators
    internal_unrest: [
        {
            indicator: 'No protest mobilization',
            description: 'No calls for mass gatherings on social media',
            expectedIf: 'Popular uprising building',
            significance: 'high',
            checkedAt: 0
        },
        {
            indicator: 'No security deployment',
            description: 'No unusual police/military presence in cities',
            expectedIf: 'Government anticipating unrest',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No internet restrictions',
            description: 'No social media blocks or internet throttling',
            expectedIf: 'Government preparing for crackdown',
            significance: 'medium',
            checkedAt: 0
        },
        {
            indicator: 'No opposition arrests',
            description: 'No detention of opposition figures',
            expectedIf: 'Pre-emptive action against dissent',
            significance: 'high',
            checkedAt: 0
        }
    ],
    // Default
    default: [
        {
            indicator: 'No anomalous activity',
            description: 'Baseline patterns unchanged',
            expectedIf: 'Significant event imminent',
            significance: 'medium',
            checkedAt: 0
        }
    ]
};
// ============================================================
// OUTCOME FACTORY FUNCTIONS
// ============================================================
/**
 * Create a successful assessment outcome.
 */
function createAssessedOutcome(probability, confidence, negativeSignals, positiveSignals, auditLog = []) {
    const outcome = {
        status: 'ASSESSED',
        probability,
        confidence,
        negativeSignals,
        positiveSignals,
        timestamp: Date.now(),
        auditLog: [...auditLog, `Assessment completed: ${probability}% (${confidence} confidence)`]
    };
    firebase_functions_1.logger.info('[AssessmentOutcome] Created ASSESSED outcome', {
        probability,
        confidence,
        negativeSignalCount: negativeSignals.length,
        positiveSignalCount: (positiveSignals === null || positiveSignals === void 0 ? void 0 : positiveSignals.length) || 0
    });
    return outcome;
}
/**
 * Create an abstention outcome.
 *
 * INVARIANT: No forced probability - abstention is valid
 */
function createAbstainedOutcome(reason, abstentionCode, negativeSignals = [], auditLog = []) {
    const outcome = {
        status: 'ABSTAINED',
        reason,
        abstentionCode,
        negativeSignals,
        timestamp: Date.now(),
        auditLog: [...auditLog, `Assessment ABSTAINED: ${abstentionCode} - ${reason}`]
    };
    firebase_functions_1.logger.warn('[AssessmentOutcome] Created ABSTAINED outcome', {
        abstentionCode,
        reason,
        negativeSignalCount: negativeSignals.length
    });
    return outcome;
}
// ============================================================
// NEGATIVE INDICATOR HELPERS
// ============================================================
// Map MarketClass to template keys
const MARKET_CLASS_TO_TEMPLATE = {
    leadership_change: 'leadership_change',
    military_escalation: 'escalation',
    ceasefire: 'ceasefire',
    territorial_control: 'territorial_control',
    sanctions: 'sanctions',
    diplomacy: 'diplomacy',
    economic_shock: 'economic_shock',
    internal_unrest: 'internal_unrest',
    other: 'default'
};
/**
 * Get applicable negative indicators for a market.
 *
 * Prefers marketClass-based templates if provided.
 * Falls back to question-based detection if marketClass is 'other' or not provided.
 */
function getNegativeIndicatorsForMarket(marketClassOrQuestion, marketQuestion) {
    const now = Date.now();
    const indicators = [];
    // Determine if first arg is marketClass or question
    const isMarketClass = ['leadership_change', 'military_escalation', 'ceasefire',
        'territorial_control', 'sanctions', 'diplomacy', 'economic_shock',
        'internal_unrest', 'other'].includes(marketClassOrQuestion);
    if (isMarketClass) {
        const marketClass = marketClassOrQuestion;
        const templateKey = MARKET_CLASS_TO_TEMPLATE[marketClass];
        if (templateKey && templateKey !== 'default' && exports.NEGATIVE_INDICATOR_TEMPLATES[templateKey]) {
            indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES[templateKey].map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
            firebase_functions_1.logger.info('[AssessmentOutcome] Using marketClass-based negative indicators', {
                marketClass,
                templateKey,
                indicatorCount: indicators.length
            });
            return indicators;
        }
        // If marketClass is 'other', fall back to question-based detection
        if (marketClass === 'other' && marketQuestion) {
            firebase_functions_1.logger.warn('[AssessmentOutcome] MarketClass is "other", falling back to question-based detection');
            return getNegativeIndicatorsFromQuestion(marketQuestion);
        }
    }
    // Legacy path: first arg is the question
    const question = isMarketClass ? (marketQuestion || '') : marketClassOrQuestion;
    return getNegativeIndicatorsFromQuestion(question);
}
/**
 * Get negative indicators based on question text (legacy path).
 */
function getNegativeIndicatorsFromQuestion(marketQuestion) {
    const question = marketQuestion.toLowerCase();
    const now = Date.now();
    const indicators = [];
    // Detect market type and add relevant negative indicators
    if (question.includes('putin') || question.includes('leader') ||
        question.includes('power') || question.includes('president')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.leadership_change.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('capture') || question.includes('offensive') ||
        question.includes('attack') || question.includes('invasion')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.military_operation.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('ceasefire') || question.includes('peace') ||
        question.includes('negotiate') || question.includes('agreement')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.ceasefire.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('escalat') || question.includes('nuclear') ||
        question.includes('nato') || question.includes('war')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.escalation.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('sanction') || question.includes('embargo') ||
        question.includes('tariff')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.sanctions.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('territory') || question.includes('capture') ||
        question.includes('control') || question.includes('annex')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.territorial_control.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('protest') || question.includes('unrest') ||
        question.includes('riot') || question.includes('uprising')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.internal_unrest.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('economic') || question.includes('currency') ||
        question.includes('default') || question.includes('crisis')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.economic_shock.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    if (question.includes('summit') || question.includes('treaty') ||
        question.includes('diplomatic') || question.includes('normalize')) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.diplomacy.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    // Always add default indicators if none matched
    if (indicators.length === 0) {
        indicators.push(...exports.NEGATIVE_INDICATOR_TEMPLATES.default.map(i => (Object.assign(Object.assign({}, i), { checkedAt: now }))));
    }
    return indicators;
}
/**
 * Format negative indicators for display in assessment.
 */
function formatNegativeIndicators(indicators) {
    if (indicators.length === 0) {
        return 'No negative indicators tracked.';
    }
    const lines = ['**NEGATIVE INDICATORS (Absence of Expected Signals)**'];
    for (const ind of indicators) {
        const sigIcon = ind.significance === 'high' ? '🔴' :
            ind.significance === 'medium' ? '🟡' : '⚪';
        lines.push(`${sigIcon} ${ind.indicator}`);
        lines.push(`   └─ ${ind.description}`);
        if (ind.expectedIf) {
            lines.push(`   └─ Expected if: ${ind.expectedIf}`);
        }
    }
    return lines.join('\n');
}
// ============================================================
// HARD ABSTENTION GATE (MUST RUN BEFORE ARCHETYPE LOGIC)
// ============================================================
/**
 * Hard abstention thresholds.
 * These are non-negotiable minimums that trigger BEFORE any archetype logic.
 */
exports.HARD_ABSTENTION_THRESHOLDS = {
    // Global evidence thresholds
    MIN_ARTICLES: 3,
    MIN_WORDS: 200,
    MIN_SOURCES_OBSERVED: 2,
    MIN_KNOWN_SOURCES: 1,
    // Source quality thresholds  
    MIN_AVG_RELIABILITY: 0.4,
    // Near-resolution threshold (hours)
    NEAR_RESOLUTION_HOURS: 48,
    // Kinetic event thresholds
    KINETIC_MIN_CREDIBLE_SOURCES: 2,
    KINETIC_MIN_INDICATORS: 1,
    KINETIC_MIN_WORDS: 300
};
/**
 * Keywords that identify kinetic event markets.
 * These markets have STRICTER evidence requirements.
 */
const KINETIC_EVENT_KEYWORDS = [
    'invasion', 'invade', 'invaded',
    'attack', 'attacked', 'attacking',
    'military', 'troops', 'soldiers',
    'strike', 'strikes', 'struck',
    'war', 'warfare',
    'offensive', 'assault',
    'bomb', 'bombing', 'bombardment',
    'deploy', 'deployment',
    'mobilize', 'mobilization'
];
/**
 * Check if a market question involves kinetic military events.
 */
function isKineticEventMarket(question) {
    if (!question)
        return false;
    const q = question.toLowerCase();
    return KINETIC_EVENT_KEYWORDS.some(kw => q.includes(kw));
}
/**
 * Check hard abstention criteria.
 *
 * CRITICAL: This function MUST run BEFORE any archetype logic,
 * base-rate blending, or probability computation.
 *
 * INVARIANT: If this returns shouldAbstain=true, no probability
 * may be computed or emitted.
 *
 * @param question - Market question text
 * @param evidenceStats - Evidence statistics
 * @returns HardAbstentionResult with pass/fail and diagnostics
 */
function checkHardAbstention(question, evidenceStats) {
    const thresholdsChecked = [];
    const negativeIndicators = [];
    const T = exports.HARD_ABSTENTION_THRESHOLDS;
    // Helper to record threshold check
    const check = (name, required, actual, passed) => {
        thresholdsChecked.push({ threshold: name, required, actual, passed });
        return passed;
    };
    // ────────────────────────────────────────────────────────────
    // GLOBAL EVIDENCE THRESHOLDS (apply to ALL markets)
    // ────────────────────────────────────────────────────────────
    // 1. Total articles
    if (!check('MIN_ARTICLES', T.MIN_ARTICLES, evidenceStats.totalArticles, evidenceStats.totalArticles >= T.MIN_ARTICLES)) {
        negativeIndicators.push(`Only ${evidenceStats.totalArticles} articles available (minimum ${T.MIN_ARTICLES} required)`);
        firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: Insufficient articles', {
            required: T.MIN_ARTICLES,
            actual: evidenceStats.totalArticles
        });
        return {
            shouldAbstain: true,
            abstentionCode: 'INSUFFICIENT_ARTICLES',
            reason: `Only ${evidenceStats.totalArticles} articles available; minimum ${T.MIN_ARTICLES} required for assessment.`,
            negativeIndicators,
            evidenceStats,
            thresholdsChecked
        };
    }
    // 2. Total words
    if (!check('MIN_WORDS', T.MIN_WORDS, evidenceStats.totalWords, evidenceStats.totalWords >= T.MIN_WORDS)) {
        negativeIndicators.push(`Only ${evidenceStats.totalWords} words of evidence (minimum ${T.MIN_WORDS} required)`);
        firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: Insufficient word count', {
            required: T.MIN_WORDS,
            actual: evidenceStats.totalWords
        });
        return {
            shouldAbstain: true,
            abstentionCode: 'INSUFFICIENT_WORDS',
            reason: `Only ${evidenceStats.totalWords} words of evidence; minimum ${T.MIN_WORDS} required for assessment.`,
            negativeIndicators,
            evidenceStats,
            thresholdsChecked
        };
    }
    // 3. Sources observed
    if (!check('MIN_SOURCES_OBSERVED', T.MIN_SOURCES_OBSERVED, evidenceStats.sourcesObserved, evidenceStats.sourcesObserved >= T.MIN_SOURCES_OBSERVED)) {
        negativeIndicators.push(`Only ${evidenceStats.sourcesObserved} source(s) observed (minimum ${T.MIN_SOURCES_OBSERVED} required)`);
        firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: Insufficient sources', {
            required: T.MIN_SOURCES_OBSERVED,
            actual: evidenceStats.sourcesObserved
        });
        return {
            shouldAbstain: true,
            abstentionCode: 'INSUFFICIENT_SOURCES',
            reason: `Only ${evidenceStats.sourcesObserved} source(s) observed; minimum ${T.MIN_SOURCES_OBSERVED} required for assessment.`,
            negativeIndicators,
            evidenceStats,
            thresholdsChecked
        };
    }
    // 4. Known sources
    if (!check('MIN_KNOWN_SOURCES', T.MIN_KNOWN_SOURCES, evidenceStats.knownSources, evidenceStats.knownSources >= T.MIN_KNOWN_SOURCES)) {
        negativeIndicators.push(`No known/credible sources (minimum ${T.MIN_KNOWN_SOURCES} required)`);
        firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: No known sources', {
            required: T.MIN_KNOWN_SOURCES,
            actual: evidenceStats.knownSources
        });
        return {
            shouldAbstain: true,
            abstentionCode: 'NO_KNOWN_SOURCES',
            reason: `No known sources available; minimum ${T.MIN_KNOWN_SOURCES} required for assessment.`,
            negativeIndicators,
            evidenceStats,
            thresholdsChecked
        };
    }
    // ────────────────────────────────────────────────────────────
    // SOURCE QUALITY THRESHOLDS
    // ────────────────────────────────────────────────────────────
    // 5. All sources unknown
    if (check('ALL_SOURCES_UNKNOWN', false, evidenceStats.allSourcesUnknown, !evidenceStats.allSourcesUnknown) === false) {
        negativeIndicators.push('All sources are marked as "unknown" - no credible attribution');
        firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: All sources unknown');
        return {
            shouldAbstain: true,
            abstentionCode: 'ALL_SOURCES_UNKNOWN',
            reason: 'All sources are unknown; cannot assess without at least one credible source.',
            negativeIndicators,
            evidenceStats,
            thresholdsChecked
        };
    }
    // 6. Average source reliability
    if (!check('MIN_AVG_RELIABILITY', T.MIN_AVG_RELIABILITY, evidenceStats.avgSourceReliability, evidenceStats.avgSourceReliability >= T.MIN_AVG_RELIABILITY)) {
        negativeIndicators.push(`Average source reliability ${(evidenceStats.avgSourceReliability * 100).toFixed(0)}% (minimum ${T.MIN_AVG_RELIABILITY * 100}% required)`);
        firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: Source reliability too low', {
            required: T.MIN_AVG_RELIABILITY,
            actual: evidenceStats.avgSourceReliability
        });
        return {
            shouldAbstain: true,
            abstentionCode: 'SOURCE_QUALITY_TOO_LOW',
            reason: `Average source reliability ${(evidenceStats.avgSourceReliability * 100).toFixed(0)}%; minimum ${T.MIN_AVG_RELIABILITY * 100}% required.`,
            negativeIndicators,
            evidenceStats,
            thresholdsChecked
        };
    }
    // ────────────────────────────────────────────────────────────
    // RECENCY THRESHOLDS
    // ────────────────────────────────────────────────────────────
    // 7. Recent packets (only enforce if NOT near resolution)
    const isNearResolution = evidenceStats.hoursUntilResolution !== null &&
        evidenceStats.hoursUntilResolution < T.NEAR_RESOLUTION_HOURS;
    if (evidenceStats.packets24hObserved === 0 && !isNearResolution) {
        check('PACKETS_24H', 1, evidenceStats.packets24hObserved, false);
        negativeIndicators.push('No intelligence packets received in last 24 hours');
        firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: No recent packets', {
            packets24h: evidenceStats.packets24hObserved,
            isNearResolution,
            hoursUntilResolution: evidenceStats.hoursUntilResolution
        });
        return {
            shouldAbstain: true,
            abstentionCode: 'NO_RECENT_PACKETS',
            reason: 'No intelligence packets received in last 24 hours; stale evidence cannot support assessment.',
            negativeIndicators,
            evidenceStats,
            thresholdsChecked
        };
    }
    else {
        check('PACKETS_24H', 1, evidenceStats.packets24hObserved, true);
    }
    // ────────────────────────────────────────────────────────────
    // DOMAIN-SPECIFIC: KINETIC EVENTS
    // ────────────────────────────────────────────────────────────
    if (isKineticEventMarket(question)) {
        firebase_functions_1.logger.info('[HardAbstention] Kinetic event market detected, applying stricter thresholds');
        // Kinetic markets require credible sources
        if (!check('KINETIC_MIN_CREDIBLE_SOURCES', T.KINETIC_MIN_CREDIBLE_SOURCES, evidenceStats.credibleSources, evidenceStats.credibleSources >= T.KINETIC_MIN_CREDIBLE_SOURCES)) {
            negativeIndicators.push(`Kinetic event requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources; only ${evidenceStats.credibleSources} available`);
            negativeIndicators.push('No credible reporting of military action planning');
            firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: Kinetic event - insufficient credible sources', {
                required: T.KINETIC_MIN_CREDIBLE_SOURCES,
                actual: evidenceStats.credibleSources
            });
            return {
                shouldAbstain: true,
                abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
                reason: `Kinetic event market requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources; only ${evidenceStats.credibleSources} available.`,
                negativeIndicators,
                evidenceStats,
                thresholdsChecked
            };
        }
        // Kinetic markets require kinetic indicators
        if (!check('KINETIC_MIN_INDICATORS', T.KINETIC_MIN_INDICATORS, evidenceStats.kineticIndicatorCount, evidenceStats.kineticIndicatorCount >= T.KINETIC_MIN_INDICATORS)) {
            negativeIndicators.push('No troop mobilization indicators');
            negativeIndicators.push('No strike preparation signals');
            negativeIndicators.push('No official posture change announced');
            firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: Kinetic event - no kinetic indicators', {
                required: T.KINETIC_MIN_INDICATORS,
                actual: evidenceStats.kineticIndicatorCount
            });
            return {
                shouldAbstain: true,
                abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
                reason: `Kinetic event market requires at least ${T.KINETIC_MIN_INDICATORS} kinetic indicator(s); none detected.`,
                negativeIndicators,
                evidenceStats,
                thresholdsChecked
            };
        }
        // Kinetic markets require more words
        if (!check('KINETIC_MIN_WORDS', T.KINETIC_MIN_WORDS, evidenceStats.totalWords, evidenceStats.totalWords >= T.KINETIC_MIN_WORDS)) {
            negativeIndicators.push(`Kinetic event requires ${T.KINETIC_MIN_WORDS} words of evidence; only ${evidenceStats.totalWords} available`);
            firebase_functions_1.logger.warn('[HardAbstention] ABSTAIN: Kinetic event - insufficient word count', {
                required: T.KINETIC_MIN_WORDS,
                actual: evidenceStats.totalWords
            });
            return {
                shouldAbstain: true,
                abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
                reason: `Kinetic event market requires ${T.KINETIC_MIN_WORDS} words of evidence; only ${evidenceStats.totalWords} available.`,
                negativeIndicators,
                evidenceStats,
                thresholdsChecked
            };
        }
    }
    // ────────────────────────────────────────────────────────────
    // ALL CHECKS PASSED
    // ────────────────────────────────────────────────────────────
    firebase_functions_1.logger.info('[HardAbstention] All thresholds passed, assessment may proceed', {
        totalArticles: evidenceStats.totalArticles,
        totalWords: evidenceStats.totalWords,
        sourcesObserved: evidenceStats.sourcesObserved,
        knownSources: evidenceStats.knownSources,
        avgReliability: evidenceStats.avgSourceReliability
    });
    return {
        shouldAbstain: false,
        negativeIndicators,
        evidenceStats,
        thresholdsChecked
    };
}
/**
 * Log hard abstention for audit trail.
 */
function logHardAbstention(marketId, region, result, eventClass) {
    firebase_functions_1.logger.warn('[HardAbstention] AUDIT LOG', {
        marketId,
        region,
        abstentionCode: result.abstentionCode,
        reason: result.reason,
        evidenceStats: {
            articles: result.evidenceStats.totalArticles,
            words: result.evidenceStats.totalWords,
            sourcesObserved: result.evidenceStats.sourcesObserved,
            knownSources: result.evidenceStats.knownSources,
            packets24hObserved: result.evidenceStats.packets24hObserved,
            avgReliability: result.evidenceStats.avgSourceReliability
        },
        eventClass: eventClass || 'not_yet_classified',
        archetypeConsidered: false // Always false - abstention preempts archetype
    });
}
// ============================================================
// LEGACY ABSTENTION DECISION LOGIC (kept for compatibility)
// ============================================================
/**
 * Determine if assessment should abstain based on evidence quality.
 */
function shouldAbstain(evidenceCount, avgSourceReliability, conflictingSignalRatio, modelConfidence) {
    // Check: Insufficient evidence
    if (evidenceCount < 3) {
        return {
            shouldAbstain: true,
            reason: 'INSUFFICIENT_EVIDENCE',
            explanation: `Only ${evidenceCount} evidence items available (minimum 3 required)`
        };
    }
    // Check: Source quality too low
    if (avgSourceReliability < 0.4) {
        return {
            shouldAbstain: true,
            reason: 'SOURCE_QUALITY_TOO_LOW',
            explanation: `Average source reliability ${(avgSourceReliability * 100).toFixed(0)}% (minimum 40% required)`
        };
    }
    // Check: Too many conflicting signals
    if (conflictingSignalRatio > 0.5) {
        return {
            shouldAbstain: true,
            reason: 'CONFLICTING_SIGNALS',
            explanation: `${(conflictingSignalRatio * 100).toFixed(0)}% of signals conflict (maximum 50% allowed)`
        };
    }
    // Check: Model uncertainty too high
    if (modelConfidence < 0.3) {
        return {
            shouldAbstain: true,
            reason: 'MODEL_UNCERTAINTY_TOO_HIGH',
            explanation: `Model confidence ${(modelConfidence * 100).toFixed(0)}% (minimum 30% required)`
        };
    }
    return { shouldAbstain: false };
}
// ============================================================
// VALIDATION
// ============================================================
/**
 * Validate that an assessment outcome is properly formed.
 */
function validateAssessmentOutcome(outcome) {
    const errors = [];
    // Check required fields
    if (!outcome.status) {
        errors.push('Missing required field: status');
    }
    if (!outcome.timestamp) {
        errors.push('Missing required field: timestamp');
    }
    if (!outcome.negativeSignals) {
        errors.push('Missing required field: negativeSignals');
    }
    // If ASSESSED, must have probability
    if (outcome.status === 'ASSESSED') {
        if (outcome.probability === undefined || outcome.probability === null) {
            errors.push('ASSESSED outcome must have probability');
        }
        if (outcome.probability !== undefined && (outcome.probability < 0 || outcome.probability > 100)) {
            errors.push('Probability must be between 0 and 100');
        }
        if (!outcome.confidence) {
            errors.push('ASSESSED outcome must have confidence level');
        }
    }
    // If ABSTAINED, must have reason
    if (outcome.status === 'ABSTAINED') {
        if (!outcome.reason) {
            errors.push('ABSTAINED outcome must have reason');
        }
        if (!outcome.abstentionCode) {
            errors.push('ABSTAINED outcome must have abstentionCode');
        }
        if (outcome.probability !== undefined) {
            errors.push('ABSTAINED outcome should not have probability');
        }
    }
    return {
        valid: errors.length === 0,
        errors
    };
}
//# sourceMappingURL=assessment-outcome.js.map