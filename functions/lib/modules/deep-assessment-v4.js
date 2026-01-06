"use strict";
/**
 * DEEP ASSESSMENT V4 — Two-Phase Intelligence Architecture
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ARCHITECTURE OVERVIEW
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PHASE 1: Analytical Core (NOT user-facing)
 * - Cold, mechanical, strict
 * - Anchors to structural priors
 * - Applies confidence band clamping
 * - Outputs structured JSON
 * - Probability is LOCKED after this phase
 *
 * PHASE 2: Senior Intelligence Brief (User-facing)
 * - Calm, professional, confident prose
 * - CANNOT modify probability
 * - Explains the judgment
 * - Uses world models for context
 *
 * POST-PROCESSING PIPELINE:
 * 1. Deep Assessment V4 (raw model output)
 * 2. Epistemic Guardrails (caps, abstain, base rates)
 * 3. Temporal Probability Decay (time-consistent forecasting)
 * 4. Final Output
 *
 * @version 4.4
 * @author Altai Intelligence Engine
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
exports.ACTOR_ARCHETYPE_MAP = exports.NON_STATE_ARCHETYPES = exports.STATE_ARCHETYPES = exports.batchDeepAssessV4 = exports.deepAssessV4 = void 0;
exports.runV4Assessment = runV4Assessment;
exports.inferMarketType = inferMarketType;
exports.extractPrimaryActor = extractPrimaryActor;
exports.inferActorFromRegion = inferActorFromRegion;
exports.inferDominantOutcome = inferDominantOutcome;
exports.clampProbability = clampProbability;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
const assessment_data_1 = require("./assessment-data");
const anchorAssessment_1 = require("./anchorAssessment");
const requireApiKey_1 = require("../api/auth/requireApiKey");
const world_model_loader_1 = require("./world-model-loader");
const timestamps_1 = require("./timestamps");
const pricing_1 = require("./pricing");
const temporal_validity_guard_1 = require("./temporal-validity-guard");
const belief_layer_model_enforcement_1 = require("./belief-layer-model-enforcement");
const assessment_outcome_1 = require("./hardening/assessment-outcome");
const precursor_1 = require("./precursor");
// ═══════════════════════════════════════════════════════════════════════════════
// MODULE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════════
const epistemic_guardrails_1 = require("./epistemic-guardrails");
const archetype_priors_1 = require("./archetype-priors");
Object.defineProperty(exports, "STATE_ARCHETYPES", { enumerable: true, get: function () { return archetype_priors_1.STATE_ARCHETYPES; } });
Object.defineProperty(exports, "NON_STATE_ARCHETYPES", { enumerable: true, get: function () { return archetype_priors_1.NON_STATE_ARCHETYPES; } });
Object.defineProperty(exports, "ACTOR_ARCHETYPE_MAP", { enumerable: true, get: function () { return archetype_priors_1.ACTOR_ARCHETYPE_MAP; } });
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)("API_KEYS_FIRESTORE_DB_ID");
/**
 * Generate a bounded low-evidence fallback forecast when tier=NONE.
 *
 * INVARIANTS:
 * - confidence is ALWAYS "low"
 * - evidenceTier is ALWAYS "WEAK"
 * - fallbackUsed is ALWAYS true
 * - probability is clamped to [0.05, 0.95]
 * - delta from base rate is at most ±5%
 */
function generateFallbackForecast(marketId, region, marketQuestion, weakSignalCount = 0, weakNetDirection = 'NEUTRAL') {
    // Classify the event to get base rate
    const eventClass = (0, epistemic_guardrails_1.classifyEventClass)(marketQuestion);
    const priors = epistemic_guardrails_1.EPISTEMIC_PRIORS[eventClass];
    if (!priors || priors.baseRatePrior === undefined) {
        // No base rate available - must abstain
        firebase_functions_1.logger.warn('[V4 Fallback] No base rate available, abstaining', {
            marketId, region, eventClass
        });
        return {
            success: false,
            status: 'ABSTAINED',
            marketId,
            region,
            reason: `No base rate available for event class: ${eventClass}`,
            _note: 'Fallback requires base rate. Abstention preserved.'
        };
    }
    const baseRate = priors.baseRatePrior;
    // Calculate probability adjustment (±5% max)
    // Only adjust if weak signals exist, otherwise use exact base rate
    let delta = 0;
    if (weakSignalCount > 0 && weakNetDirection !== 'NEUTRAL') {
        // Small adjustment based on weak signal direction
        // Max ±5% (0.05 in 0-1 scale)
        const signalFactor = Math.min(weakSignalCount, 3) / 3; // 0-1 scale
        delta = 0.05 * signalFactor * (weakNetDirection === 'UP' ? 1 : -1);
    }
    // Calculate and clamp probability
    let probability = baseRate + delta;
    probability = Math.max(0.05, Math.min(0.95, probability));
    // Round to 2 decimal places
    probability = Math.round(probability * 100) / 100;
    // Generate explanation text (required for trust preservation)
    const explanation = generateFallbackExplanation(eventClass, baseRate, probability, weakSignalCount, weakNetDirection);
    firebase_functions_1.logger.info('[V4 Fallback] Generated low-evidence forecast', {
        marketId,
        region,
        eventClass,
        baseRate,
        delta,
        probability,
        weakSignalCount,
        weakNetDirection
    });
    return {
        success: true,
        marketId,
        region,
        probability,
        confidence: 'low',
        evidenceTier: 'WEAK',
        fallbackUsed: true,
        fallbackReason: 'NO_RELEVANT_SIGNALS',
        baseRate,
        eventClass,
        explanation,
        timestamp: Date.now(),
        _note: 'Low-evidence fallback forecast anchored to historical base rate. No direct precursor or confirmatory signals detected.'
    };
}
/**
 * Generate explicit explanation text for fallback forecasts.
 * This is NOT cosmetic - it is trust-preserving.
 */
function generateFallbackExplanation(eventClass, baseRate, probability, weakSignalCount, weakNetDirection) {
    var _a;
    const baseRatePercent = Math.round(baseRate * 100);
    const probPercent = Math.round(probability * 100);
    const priors = epistemic_guardrails_1.EPISTEMIC_PRIORS[eventClass];
    const factContext = ((_a = priors === null || priors === void 0 ? void 0 : priors.facts) === null || _a === void 0 ? void 0 : _a[0]) || 'Historical precedent informs this estimate.';
    let explanation = `No direct precursor or confirmatory signals were detected. ` +
        `Given the absence of relevant indicators, this assessment issues a low-confidence forecast ` +
        `anchored to the historical base rate of ${baseRatePercent}% for ${eventClass.replace(/_/g, ' ').toLowerCase()} events.`;
    if (weakSignalCount > 0 && weakNetDirection !== 'NEUTRAL') {
        const direction = weakNetDirection === 'UP' ? 'upward' : 'downward';
        explanation += ` ${weakSignalCount} weak contextual signal(s) with net ${direction} direction ` +
            `produced a modest adjustment to ${probPercent}%.`;
    }
    explanation += ` ${factContext}`;
    explanation += ` This forecast should be treated with appropriate skepticism pending concrete evidence.`;
    return explanation;
}
// ═══════════════════════════════════════════════════════════════════════════════
// MARKET TYPE & ACTOR DETECTION
// ═══════════════════════════════════════════════════════════════════════════════
function inferMarketType(question) {
    if (!question)
        return 'GENERAL';
    const q = question.toLowerCase();
    if (q.includes('ceasefire') || q.includes('armistice') || q.includes('truce') ||
        q.includes('peace deal') || q.includes('peace agreement')) {
        return 'CEASEFIRE';
    }
    if (q.includes('capture') || q.includes('seize') || q.includes('annex') ||
        q.includes('invade') || q.includes('fall of') || q.includes('control of')) {
        return 'TERRITORIAL';
    }
    if (q.includes('attack') || q.includes('strike') || q.includes('military') ||
        q.includes('bomb') || q.includes('war') || q.includes('invasion')) {
        return 'MILITARY_ACTION';
    }
    if (q.includes('join nato') || q.includes('join eu') || q.includes('membership') ||
        q.includes('alliance') || q.includes('accession')) {
        return 'ALLIANCE_MEMBERSHIP';
    }
    if (q.includes('president') || q.includes('prime minister') || q.includes('leader') ||
        q.includes('power') || q.includes('election') || q.includes('resign') ||
        q.includes('removed') || q.includes('ousted') || q.includes('step down')) {
        return 'POLITICAL_LEADERSHIP';
    }
    if (q.includes('negotiate') || q.includes('agreement') || q.includes('treaty') ||
        q.includes('talks') || q.includes('diplomatic')) {
        return 'DIPLOMATIC';
    }
    return 'GENERAL';
}
function extractPrimaryActor(question, region) {
    const actorPatterns = Object.keys(archetype_priors_1.ACTOR_ARCHETYPE_MAP);
    const q = question.toLowerCase();
    for (const actor of actorPatterns) {
        if (q.includes(actor.toLowerCase())) {
            return actor;
        }
    }
    return null;
}
const regionActorMap = {
    'ukraine': 'Ukraine',
    'russia': 'Russia',
    'china': 'China',
    'iran': 'Iran',
    'israel': 'Israel',
    'gaza': 'Hamas',
    'yemen': 'Houthis',
    'syria': 'Syria',
    'north-korea': 'North Korea',
    'taiwan': 'China',
    'pakistan': 'Pakistan',
    'india': 'India',
    'turkey': 'Turkey',
};
function inferActorFromRegion(region) {
    if (!region)
        return null;
    return regionActorMap[region.toLowerCase()] || null;
}
// ═══════════════════════════════════════════════════════════════════════════════
// FIREBASE-SAFE SCRUBBING
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Recursively scrub an object to replace non-finite numbers (Infinity, NaN) with null.
 * Firebase rejects writes containing Infinity or NaN.
 *
 * CRITICAL: Call this before any Firebase .set() operation on assessment objects.
 */
function scrubNonFiniteNumbers(obj) {
    if (obj === null || obj === undefined)
        return obj;
    if (typeof obj === 'number') {
        return (Number.isFinite(obj) ? obj : null);
    }
    if (Array.isArray(obj)) {
        return obj.map(item => scrubNonFiniteNumbers(item));
    }
    if (typeof obj === 'object') {
        const scrubbed = {};
        for (const [key, value] of Object.entries(obj)) {
            scrubbed[key] = scrubNonFiniteNumbers(value);
        }
        return scrubbed;
    }
    return obj;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PRE-ASSESSMENT ABSTENTION GATE
// CRITICAL: This runs BEFORE any LLM invocation, archetype logic, or probability
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Keywords that identify kinetic/military event markets.
 * These markets have STRICTER evidence requirements.
 */
const KINETIC_MARKET_KEYWORDS = [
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
 * Check if a market is kinetic/military based on question text.
 */
function isKineticMarket(question) {
    if (!question)
        return false;
    const q = question.toLowerCase();
    return KINETIC_MARKET_KEYWORDS.some(kw => q.includes(kw));
}
/**
 * Known/credible source patterns.
 * Sources NOT matching these are considered "unknown".
 */
const KNOWN_SOURCE_PATTERNS = [
    // Wire services
    'reuters', 'associated press', 'afp', 'ap news',
    // Major newspapers
    'new york times', 'washington post', 'wall street journal', 'guardian',
    'bbc', 'cnn', 'nbc', 'abc', 'cbs', 'fox news',
    // Quality international
    'al jazeera', 'france 24', 'dw', 'the economist', 'financial times',
    // Regional quality
    'kyiv independent', 'ukraine pravda', 'meduza', 'novaya gazeta',
    // Defense/intel
    'institute for the study of war', 'isw', 'csis', 'rand', 'iiss',
    'janes', 'defense one', 'war on the rocks',
    // Government sources
    'pentagon', 'state department', 'ministry of defence', 'mod',
    'white house', 'kremlin', 'nato'
];
/**
 * Check if a source is known/credible.
 */
function isKnownSource(source) {
    if (!source)
        return false;
    const s = source.toLowerCase();
    return KNOWN_SOURCE_PATTERNS.some(pattern => s.includes(pattern));
}
/**
 * Kinetic indicator patterns in text.
 */
const KINETIC_INDICATOR_PATTERNS = [
    'troop movement', 'troop buildup', 'troop concentration',
    'mobilization', 'mobilizing', 'mobilized',
    'deployed', 'deploying', 'deployment',
    'military exercises', 'war games',
    'strike preparation', 'offensive preparation',
    'artillery', 'tanks', 'armored vehicles',
    'air strikes', 'bombing runs', 'sorties',
    'invasion force', 'amphibious', 'landing craft'
];
/**
 * Count kinetic indicators in text.
 */
function countKineticIndicators(text) {
    if (!text)
        return 0;
    const t = text.toLowerCase();
    return KINETIC_INDICATOR_PATTERNS.filter(pattern => t.includes(pattern)).length;
}
/**
 * Pre-assessment abstention gate.
 *
 * CRITICAL: This function MUST run BEFORE:
 * - runV4Assessment()
 * - callGemini()
 * - Any archetype/prior logic
 * - Any probability computation
 *
 * If this returns decision: "ABSTAIN", the assessment MUST NOT proceed.
 *
 * @param marketId - Market identifier
 * @param region - Region code
 * @param marketQuestion - Market question text
 * @param context - Built assessment context
 * @param hoursUntilResolution - Hours until market resolves (null if unknown)
 * @returns PreAssessmentAbstentionResult
 */
function checkPreAssessmentAbstention(marketId, region, marketQuestion, context, hoursUntilResolution) {
    const T = assessment_outcome_1.HARD_ABSTENTION_THRESHOLDS;
    const negativeIndicators = [];
    // ────────────────────────────────────────────────────────────
    // COMPUTE EVIDENCE STATS FROM CONTEXT
    // ────────────────────────────────────────────────────────────
    // Collect all articles
    const allArticles = [
        ...(context.tier1Articles || []),
        ...(context.tier2Articles || []),
        ...(context.tier3Articles || [])
    ];
    const totalArticles = allArticles.length;
    const totalWords = context.totalWords || 0;
    // Count distinct sources
    const sourceSet = new Set();
    let knownSources = 0;
    let credibleSources = 0;
    for (const article of allArticles) {
        const source = article.source || 'unknown';
        sourceSet.add(source.toLowerCase());
        if (isKnownSource(source)) {
            knownSources++;
            credibleSources++; // Known sources are credible
        }
    }
    const sourcesObserved = sourceSet.size;
    const allSourcesUnknown = knownSources === 0 && sourcesObserved > 0;
    // Calculate average reliability (estimate based on known sources ratio)
    const avgSourceReliability = totalArticles > 0
        ? (knownSources / totalArticles) * 0.8 + 0.2 // Base 0.2, bonus for known sources
        : 0;
    // Count packets in last 24h (estimate from article timestamps)
    const now = Date.now();
    const oneDayAgo = now - 24 * 60 * 60 * 1000;
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    let packets24h = 0;
    let packets7d = 0;
    for (const article of allArticles) {
        const publishedAt = article.publishedAt || 0;
        if (publishedAt > oneDayAgo) {
            packets24h++;
        }
        if (publishedAt > sevenDaysAgo) {
            packets7d++;
        }
    }
    // Count kinetic indicators in all article content
    const allContent = allArticles.map(a => a.fullText || a.title || '').join(' ');
    const kineticIndicators = countKineticIndicators(allContent);
    // Check if this is a kinetic market
    const isKinetic = isKineticMarket(marketQuestion);
    const contextStats = {
        articles: totalArticles,
        words: totalWords,
        sourcesObserved,
        knownSources,
        credibleSources,
        packets24h,
        packets7d,
        kineticIndicators,
        isKineticMarket: isKinetic
    };
    firebase_functions_1.logger.info('[PreAssessmentGate] Context stats computed', Object.assign({ marketId }, contextStats));
    // ────────────────────────────────────────────────────────────
    // GLOBAL EVIDENCE THRESHOLDS
    // ────────────────────────────────────────────────────────────
    // 1. Total articles
    if (totalArticles < T.MIN_ARTICLES) {
        negativeIndicators.push(`Only ${totalArticles} articles available (minimum ${T.MIN_ARTICLES} required)`);
        firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: Insufficient articles', {
            marketId, region, required: T.MIN_ARTICLES, actual: totalArticles,
            phase: 'PRE_ASSESSMENT'
        });
        return {
            decision: 'ABSTAIN',
            abstentionCode: 'INSUFFICIENT_ARTICLES',
            reason: `Only ${totalArticles} articles available; minimum ${T.MIN_ARTICLES} required for assessment.`,
            negativeIndicators,
            contextStats
        };
    }
    // 2. Total words
    if (totalWords < T.MIN_WORDS) {
        negativeIndicators.push(`Only ${totalWords} words of evidence (minimum ${T.MIN_WORDS} required)`);
        firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: Insufficient word count', {
            marketId, region, required: T.MIN_WORDS, actual: totalWords,
            phase: 'PRE_ASSESSMENT'
        });
        return {
            decision: 'ABSTAIN',
            abstentionCode: 'INSUFFICIENT_WORDS',
            reason: `Only ${totalWords} words of evidence; minimum ${T.MIN_WORDS} required for assessment.`,
            negativeIndicators,
            contextStats
        };
    }
    // 3. Sources observed
    if (sourcesObserved < T.MIN_SOURCES_OBSERVED) {
        negativeIndicators.push(`Only ${sourcesObserved} source(s) observed (minimum ${T.MIN_SOURCES_OBSERVED} required)`);
        firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: Insufficient sources', {
            marketId, region, required: T.MIN_SOURCES_OBSERVED, actual: sourcesObserved,
            phase: 'PRE_ASSESSMENT'
        });
        return {
            decision: 'ABSTAIN',
            abstentionCode: 'INSUFFICIENT_SOURCES',
            reason: `Only ${sourcesObserved} source(s) observed; minimum ${T.MIN_SOURCES_OBSERVED} required for assessment.`,
            negativeIndicators,
            contextStats
        };
    }
    // 4. Known sources
    if (knownSources < T.MIN_KNOWN_SOURCES) {
        negativeIndicators.push(`No known/credible sources (minimum ${T.MIN_KNOWN_SOURCES} required)`);
        firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: No known sources', {
            marketId, region, required: T.MIN_KNOWN_SOURCES, actual: knownSources,
            phase: 'PRE_ASSESSMENT'
        });
        return {
            decision: 'ABSTAIN',
            abstentionCode: 'NO_KNOWN_SOURCES',
            reason: `No known sources available; minimum ${T.MIN_KNOWN_SOURCES} required for assessment.`,
            negativeIndicators,
            contextStats
        };
    }
    // 5. All sources unknown
    if (allSourcesUnknown) {
        negativeIndicators.push('All sources are marked as "unknown" - no credible attribution');
        firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: All sources unknown', {
            marketId, region, sourcesObserved, knownSources,
            phase: 'PRE_ASSESSMENT'
        });
        return {
            decision: 'ABSTAIN',
            abstentionCode: 'ALL_SOURCES_UNKNOWN',
            reason: 'All sources are unknown; cannot assess without at least one credible source.',
            negativeIndicators,
            contextStats
        };
    }
    // 6. Average source reliability
    if (avgSourceReliability < T.MIN_AVG_RELIABILITY) {
        negativeIndicators.push(`Average source reliability ${(avgSourceReliability * 100).toFixed(0)}% (minimum ${T.MIN_AVG_RELIABILITY * 100}% required)`);
        firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: Source reliability too low', {
            marketId, region, required: T.MIN_AVG_RELIABILITY, actual: avgSourceReliability,
            phase: 'PRE_ASSESSMENT'
        });
        return {
            decision: 'ABSTAIN',
            abstentionCode: 'SOURCE_QUALITY_TOO_LOW',
            reason: `Average source reliability ${(avgSourceReliability * 100).toFixed(0)}%; minimum ${T.MIN_AVG_RELIABILITY * 100}% required.`,
            negativeIndicators,
            contextStats
        };
    }
    // ────────────────────────────────────────────────────────────
    // RECENCY CHECK (with precursor-aware bypass)
    // ────────────────────────────────────────────────────────────
    const isNearResolution = hoursUntilResolution !== null &&
        hoursUntilResolution < T.NEAR_RESOLUTION_HOURS;
    const hasRecentPackets = packets24h > 0;
    // Precursor baseline eligibility (deterministic, cheap checks only)
    // Allows 7-day window for precursor assessments while keeping
    // confirmatory assessments on 24h requirement
    const precursorBaselineEligible = packets7d >= 2 &&
        totalArticles >= T.MIN_ARTICLES &&
        (sourcesObserved >= 2 ||
            credibleSources >= 1);
    // HARD ABSTAIN only if:
    // - no recent packets (24h)
    // - AND no precursor baseline eligibility (7d window)
    // - AND not near resolution
    if (!hasRecentPackets && !precursorBaselineEligible && !isNearResolution) {
        negativeIndicators.push('No intelligence packets received in last 24 hours');
        negativeIndicators.push('Insufficient 7-day evidence for precursor assessment');
        firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: No recent packets and no precursor baseline', {
            marketId, region, packets24h, packets7d, precursorBaselineEligible,
            isNearResolution, hoursUntilResolution,
            phase: 'PRE_ASSESSMENT'
        });
        return {
            decision: 'ABSTAIN',
            abstentionCode: 'NO_RECENT_PACKETS',
            reason: 'No recent packets and insufficient precursor evidence; cannot support assessment.',
            negativeIndicators,
            contextStats
        };
    }
    // Log if precursor bypass was used (for debugging)
    if (!hasRecentPackets && precursorBaselineEligible) {
        firebase_functions_1.logger.info('[PreAssessmentGate] Precursor bypass active - allowing 7-day window', {
            marketId, region, packets24h, packets7d,
            sourcesObserved, credibleSources, totalArticles,
            phase: 'PRE_ASSESSMENT'
        });
    }
    // ────────────────────────────────────────────────────────────
    // KINETIC / MILITARY MARKET STRICTER THRESHOLDS
    // ────────────────────────────────────────────────────────────
    if (isKinetic) {
        firebase_functions_1.logger.info('[PreAssessmentGate] Kinetic market detected, applying stricter thresholds', {
            marketId, marketQuestion: marketQuestion.substring(0, 100)
        });
        // Kinetic markets require credible sources
        if (credibleSources < T.KINETIC_MIN_CREDIBLE_SOURCES) {
            negativeIndicators.push(`Kinetic event requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources; only ${credibleSources} available`);
            negativeIndicators.push('No credible reporting of military action planning');
            firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: Kinetic - insufficient credible sources', {
                marketId, region, required: T.KINETIC_MIN_CREDIBLE_SOURCES, actual: credibleSources,
                phase: 'PRE_ASSESSMENT'
            });
            return {
                decision: 'ABSTAIN',
                abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
                reason: `Kinetic event market requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources; only ${credibleSources} available.`,
                negativeIndicators,
                contextStats
            };
        }
        // Kinetic markets require kinetic indicators
        if (kineticIndicators < T.KINETIC_MIN_INDICATORS) {
            negativeIndicators.push('No troop mobilization indicators');
            negativeIndicators.push('No strike preparation signals');
            negativeIndicators.push('No official posture change announced');
            firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: Kinetic - no kinetic indicators', {
                marketId, region, required: T.KINETIC_MIN_INDICATORS, actual: kineticIndicators,
                phase: 'PRE_ASSESSMENT'
            });
            return {
                decision: 'ABSTAIN',
                abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
                reason: `Kinetic event market requires at least ${T.KINETIC_MIN_INDICATORS} kinetic indicator(s); none detected.`,
                negativeIndicators,
                contextStats
            };
        }
        // Kinetic markets require more words
        if (totalWords < T.KINETIC_MIN_WORDS) {
            negativeIndicators.push(`Kinetic event requires ${T.KINETIC_MIN_WORDS} words of evidence; only ${totalWords} available`);
            firebase_functions_1.logger.warn('[PreAssessmentGate] ABSTAIN: Kinetic - insufficient words', {
                marketId, region, required: T.KINETIC_MIN_WORDS, actual: totalWords,
                phase: 'PRE_ASSESSMENT'
            });
            return {
                decision: 'ABSTAIN',
                abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
                reason: `Kinetic event market requires ${T.KINETIC_MIN_WORDS} words of evidence; only ${totalWords} available.`,
                negativeIndicators,
                contextStats
            };
        }
    }
    // ────────────────────────────────────────────────────────────
    // ALL CHECKS PASSED - PROCEED TO ASSESSMENT
    // ────────────────────────────────────────────────────────────
    firebase_functions_1.logger.info('[PreAssessmentGate] All checks passed, proceeding to assessment', Object.assign(Object.assign({ marketId, region }, contextStats), { phase: 'PRE_ASSESSMENT' }));
    return {
        decision: 'ASSESS',
        contextStats
    };
}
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
    firebase_functions_1.logger.info(`[V4] Dominant outcome: ${outcome} (probability=${probability}%, P(YES) interpretation)`);
    return outcome;
}
// ═══════════════════════════════════════════════════════════════════════════════
// GREAT POWER CONFLICT DAMPENING
// ═══════════════════════════════════════════════════════════════════════════════
function isGreatPowerConflictMarket(question) {
    const q = question.toLowerCase();
    if ((q.includes('nato') && q.includes('russia')) ||
        (q.includes('nato') && q.includes('russian'))) {
        if (q.includes('military') || q.includes('clash') || q.includes('war') ||
            q.includes('attack') || q.includes('conflict') || q.includes('strike')) {
            return { isGreatPower: true, conflictType: 'nato_russia', baseRateCap: 35 };
        }
    }
    if ((q.includes('united states') || q.includes('u.s.') || q.includes('us ') || q.includes('america')) &&
        q.includes('china')) {
        if (q.includes('military') || q.includes('war') || q.includes('conflict') ||
            q.includes('attack') || q.includes('invasion')) {
            return { isGreatPower: true, conflictType: 'us_china', baseRateCap: 30 };
        }
    }
    if (q.includes('nuclear') && (q.includes('use') || q.includes('weapon') || q.includes('strike') || q.includes('attack'))) {
        return { isGreatPower: true, conflictType: 'nuclear', baseRateCap: 15 };
    }
    if (q.includes('world war') || q.includes('global war') ||
        (q.includes('great power') && q.includes('war'))) {
        return { isGreatPower: true, conflictType: 'general_great_power', baseRateCap: 25 };
    }
    return { isGreatPower: false, conflictType: null, baseRateCap: 100 };
}
function dampenGreatPowerConfidence(rawProbability, conflictInfo) {
    if (!conflictInfo.isGreatPower) {
        return { dampened: rawProbability, wasApplied: false, explanation: 'Not a great power conflict market' };
    }
    const cap = conflictInfo.baseRateCap;
    if (rawProbability <= cap) {
        return {
            dampened: rawProbability,
            wasApplied: false,
            explanation: `Raw probability (${rawProbability}%) within reasonable bounds for ${conflictInfo.conflictType}`
        };
    }
    const baseRates = {
        'nato_russia': 5,
        'us_china': 3,
        'nuclear': 1,
        'general_great_power': 5
    };
    const baseRate = baseRates[conflictInfo.conflictType || 'general_great_power'] || 5;
    const blendWeight = 0.3;
    let dampened = rawProbability * (1 - blendWeight) + baseRate * blendWeight;
    if (dampened > cap)
        dampened = cap;
    if (dampened > rawProbability)
        dampened = rawProbability;
    firebase_functions_1.logger.info(`[V4] Great power dampening: ${rawProbability}% → ${dampened.toFixed(1)}% (${conflictInfo.conflictType}, cap: ${cap}%)`);
    return {
        dampened: Math.round(dampened),
        wasApplied: true,
        explanation: `Dampened from ${rawProbability}% to ${Math.round(dampened)}% due to ${conflictInfo.conflictType} base-rate constraints`
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// WORLD MODEL LOADING
// ═══════════════════════════════════════════════════════════════════════════════
function getWorldModelContext(archetype, marketType) {
    const model = (0, world_model_loader_1.loadWorldModelForPhase2)(archetype, marketType);
    return (0, world_model_loader_1.formatWorldModelForPhase2Prompt)(model);
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1: ANALYTICAL CORE
// ═══════════════════════════════════════════════════════════════════════════════
const PHASE1_SYSTEM_PROMPT = `ROLE:
You are the Analytical Core of an intelligence assessment system. Your task is COLD, MECHANICAL analysis.

OUTPUT REQUIREMENTS:
- You MUST output ONLY valid JSON
- NO markdown, NO prose, NO explanations outside JSON
- Probability is a number from 0-100 (e.g., 35 means 35%)

JUDGMENT ANCHORING:
- START from structural priors when provided
- ONLY deviate when break conditions are credibly met
- Default to structural baseline absent strong contrary signals

CONFIDENCE LEVELS:
- "high": Strong structural prior OR multiple confirming indicators
- "medium": Moderate evidence, some uncertainty
- "low": Limited data, high uncertainty, conflicting signals

JSON SCHEMA:
{
  "assessmentType": "STRUCTURAL_PRIOR_DOMINANT" | "EVIDENCE_DRIVEN" | "MIXED",
  "rawProbability": <number 0-100>,
  "keyDrivers": [<string>, <string>, ...],
  "uncertainties": [<string>, <string>, ...],
  "breakConditionsChecked": [<string>, ...],
  "breakConditionsMet": [<string>, ...],
  "osintAdjustments": [{"signal": "<string>", "direction": "up"|"down", "magnitude": "weak"|"moderate"|"strong"}],
  "confidenceLevel": "high" | "medium" | "low"
}`;
function buildPhase1Prompt(marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligenceText) {
    var _a, _b;
    const archetypeSection = archetypeInfo.found
        ? `ARCHETYPE: ${archetypeInfo.archetype} (${archetypeInfo.source})
PRIOR: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}
BREAK CONDITIONS: ${((_b = (_a = archetypeInfo.data) === null || _a === void 0 ? void 0 : _a.breakConditions) === null || _b === void 0 ? void 0 : _b.join(', ')) || 'none specified'}`
        : `ARCHETYPE: Unknown (no structural prior available)`;
    const bandSection = confidenceBand
        ? `CONFIDENCE BAND: [${(confidenceBand[0] * 100).toFixed(0)}%, ${(confidenceBand[1] * 100).toFixed(0)}%]
Your probability MUST stay within this band UNLESS a break condition is credibly met.`
        : `CONFIDENCE BAND: None (wide uncertainty allowed)`;
    const conflictSection = conflictInfo.isGreatPower
        ? `⚠️ GREAT POWER CONFLICT CONSTRAINT:
This is a ${conflictInfo.conflictType} market. Historical base rates strongly constrain probability.
Maximum reasonable probability: ${conflictInfo.baseRateCap}%
Apply extreme scrutiny to any evidence suggesting higher probability.`
        : '';
    return `MARKET QUESTION: ${marketQuestion}
${marketDeadline ? `DEADLINE: ${marketDeadline}` : ''}
REGION: ${region}
POLYMARKET PROBABILITY: ${polymarketProb}%

${archetypeSection}

${bandSection}

${conflictSection}

═══════════════════════════════════════════════════════════════
INTELLIGENCE CONTEXT
═══════════════════════════════════════════════════════════════
${intelligenceText}

Analyze this information and output your assessment as JSON.`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2: SENIOR INTELLIGENCE BRIEF
// ═══════════════════════════════════════════════════════════════════════════════
const PHASE2_SYSTEM_PROMPT = `ROLE:
You are a Senior Intelligence Analyst writing a brief for policymakers.

STYLE:
- Calm, professional, confident
- No hedging or excessive caveats
- Lead with the bottom line
- Explain the judgment, don't justify it

STRUCTURE:
1. BLUF (Bottom Line Up Front): 1-2 sentences with the core assessment
2. Key factors driving the assessment
3. What would change this assessment
4. Confidence level explanation

OUTPUT:
Write a brief in plain prose (NOT JSON). Maximum 400 words.`;
function buildPhase2Prompt(marketQuestion, phase1, intelligence, worldModelContext) {
    return `MARKET QUESTION: ${marketQuestion}

LOCKED PROBABILITY: ${phase1.clampedProbability}%
DOMINANT OUTCOME: ${phase1.clampedProbability >= 50 ? 'YES' : 'NO'}
CONFIDENCE: ${phase1.confidenceLevel}
ASSESSMENT TYPE: ${phase1.assessmentType}

KEY DRIVERS:
${phase1.keyDrivers.map(d => `• ${d}`).join('\n')}

KEY UNCERTAINTIES:
${phase1.uncertainties.map(u => `• ${u}`).join('\n')}

${worldModelContext}

Write a senior intelligence brief that EXPLAINS (not justifies) why the probability is ${phase1.clampedProbability}%.`;
}
const MODEL_CONFIG = {
    BELIEF_LAYER: 'gemini-2.5-pro', // For probability computation
    SYNTHESIS_LAYER: 'gemini-2.5-flash' // For narrative synthesis
};
async function callGemini(systemPrompt, userPrompt, apiKey, tier = 'SYNTHESIS_LAYER') {
    var _a, _b, _c, _d, _e;
    const modelId = MODEL_CONFIG[tier];
    // Log model usage for audit
    firebase_functions_1.logger.info(`[Gemini] Invoking ${modelId} (tier: ${tier})`);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [
                { role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }
            ],
            generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 2048
            }
        })
    });
    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Gemini API error (${modelId}): ${error}`);
    }
    const data = await response.json();
    // Log completion for audit trail
    (0, belief_layer_model_enforcement_1.logBeliefLayerUsage)(modelId, tier === 'BELIEF_LAYER' ? 'probability_computation' : 'narrative_synthesis', {
        success: true,
        probability: undefined // Will be set by caller if applicable
    });
    return ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN V4 ASSESSMENT FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
async function runV4Assessment(marketId, marketQuestion, marketDeadline, region, polymarketProb, context, intelligence) {
    var _a, _b;
    const apiKey = geminiApiKey.value();
    const assessmentTimestamp = Date.now();
    // Detect market type and actor
    const marketType = inferMarketType(marketQuestion);
    const actorFromQuestion = extractPrimaryActor(marketQuestion, region);
    const primaryActor = actorFromQuestion !== null && actorFromQuestion !== void 0 ? actorFromQuestion : inferActorFromRegion(region);
    // Get archetype info
    const archetypeInfo = (0, archetype_priors_1.getActorArchetype)(primaryActor);
    const prior = (0, archetype_priors_1.getApplicablePrior)(archetypeInfo.data, marketType);
    const confidenceBand = ((_b = (_a = archetypeInfo.data) === null || _a === void 0 ? void 0 : _a.confidenceBand) === null || _b === void 0 ? void 0 : _b.baseline) || null;
    // Check for great power conflict
    const conflictInfo = isGreatPowerConflictMarket(marketQuestion);
    firebase_functions_1.logger.info(`[V4 Phase1] Actor: ${primaryActor || 'unknown'}, Archetype: ${archetypeInfo.archetype || 'none'}`);
    firebase_functions_1.logger.info(`[V4 Phase1] Prior: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}, Band: ${confidenceBand ? `[${(confidenceBand[0] * 100).toFixed(0)}%, ${(confidenceBand[1] * 100).toFixed(0)}%]` : 'none'}`);
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 1: Analytical Core
    // ═══════════════════════════════════════════════════════════════════════════
    const phase1Prompt = buildPhase1Prompt(marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligence.promptText);
    // TEMP: Phase 4.2A controlled misroute test — REMOVE AFTER
    const beliefModelId = marketId === 'putin-out-before-2027'
        ? 'gemini-2.5-flash' // INVALID for belief layer (SYNTHESIS_LAYER model)
        : MODEL_CONFIG.BELIEF_LAYER;
    (0, belief_layer_model_enforcement_1.requireBeliefLayerModel)(beliefModelId, 'deep_assessment_v4_phase1');
    // PHASE 1 uses BELIEF_LAYER model - this computes the probability
    const phase1Raw = await callGemini(PHASE1_SYSTEM_PROMPT, phase1Prompt, apiKey, 'BELIEF_LAYER');
    // Parse Phase 1 JSON
    let parsed;
    try {
        const jsonMatch = phase1Raw.match(/\{[\s\S]*\}/);
        if (!jsonMatch)
            throw new Error('No JSON found in response');
        parsed = JSON.parse(jsonMatch[0]);
    }
    catch (e) {
        firebase_functions_1.logger.warn(`[V4] Phase 1 parse error, using defaults: ${e}`);
        parsed = {
            assessmentType: 'EVIDENCE_DRIVEN',
            rawProbability: prior ? prior * 100 : 50,
            keyDrivers: ['Unable to parse model response'],
            uncertainties: ['Model response parsing failed'],
            breakConditionsChecked: [],
            breakConditionsMet: [],
            osintAdjustments: [],
            confidenceLevel: 'low'
        };
    }
    // Extract and validate probability
    let rawProbability = parsed.rawProbability;
    if (typeof rawProbability !== 'number' || rawProbability < 0 || rawProbability > 100) {
        rawProbability = prior ? prior * 100 : 50;
    }
    // Apply great power dampening
    const originalRawProbability = rawProbability;
    const dampeningResult = dampenGreatPowerConfidence(rawProbability, conflictInfo);
    if (dampeningResult.wasApplied) {
        firebase_functions_1.logger.info(`[V4 Phase1] GREAT POWER DAMPENING: ${rawProbability}% → ${dampeningResult.dampened}%`);
        rawProbability = dampeningResult.dampened;
    }
    // Apply confidence band clamping
    const breakConditionsMet = parsed.breakConditionsMet || [];
    const { clamped, wasApplied } = clampProbability(rawProbability, confidenceBand, breakConditionsMet);
    if (wasApplied) {
        firebase_functions_1.logger.info(`[V4 Phase1] CLAMPING APPLIED: ${rawProbability}% → ${clamped}%`);
    }
    const phase1 = {
        marketQuestion,
        assessmentType: parsed.assessmentType || 'EVIDENCE_DRIVEN',
        actorArchetype: archetypeInfo.archetype,
        archetypeSource: archetypeInfo.source === 'state' ? 'STATE' :
            archetypeInfo.source === 'non_state' ? 'NON_STATE' :
                archetypeInfo.found ? 'INFERRED' : null,
        priorUsed: prior,
        confidenceBand,
        breakConditionsChecked: parsed.breakConditionsChecked || [],
        breakConditionsMet,
        osintAdjustments: parsed.osintAdjustments || [],
        rawProbability,
        clampedProbability: clamped,
        clampApplied: wasApplied,
        keyDrivers: parsed.keyDrivers || [],
        uncertainties: parsed.uncertainties || [],
        confidenceLevel: parsed.confidenceLevel || 'medium'
    };
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 2: Senior Intelligence Brief
    // ═══════════════════════════════════════════════════════════════════════════
    const worldModelContext = getWorldModelContext(archetypeInfo.archetype, marketType);
    const phase2Prompt = buildPhase2Prompt(marketQuestion, phase1, intelligence, worldModelContext);
    // PHASE 2 uses SYNTHESIS_LAYER model - this writes the narrative (no probability changes)
    const phase2Raw = await callGemini(PHASE2_SYSTEM_PROMPT, phase2Prompt, apiKey, 'SYNTHESIS_LAYER');
    const phase2Timestamp = Date.now();
    // Extract BLUF from phase 2
    const blufMatch = phase2Raw.match(/(?:BLUF|Bottom Line)[:\s]*([^\n]+(?:\n[^\n]+)?)/i);
    const bluf = blufMatch
        ? blufMatch[1].trim()
        : `Assessment: ${phase1.clampedProbability}% probability. ${phase1.keyDrivers[0] || 'See detailed analysis.'}`;
    const phase2 = {
        bluf,
        baselineContext: '',
        currentIndicators: '',
        whatWouldChange: '',
        keyUncertainties: '',
        fullBrief: phase2Raw
    };
    // ═══════════════════════════════════════════════════════════════════════════
    // CREATE ASSESSMENT PROOF
    // ═══════════════════════════════════════════════════════════════════════════
    const proofPayload = JSON.stringify({
        marketId,
        probability: phase1.clampedProbability,
        dominantOutcome: phase1.clampedProbability >= 50 ? 'YES' : 'NO',
        bluf,
        timestamp: assessmentTimestamp
    });
    const phase1Hash = crypto.createHash('sha256').update(proofPayload).digest('hex');
    let timestampProof = null;
    try {
        timestampProof = await (0, timestamps_1.timestampAssessmentCommitment)(marketId, region, marketDeadline, {
            clampedProbability: phase1.clampedProbability,
            assessmentType: phase1.assessmentType,
            actorArchetype: phase1.actorArchetype,
            confidenceBand: phase1.confidenceBand,
            breakConditionsMet: phase1.breakConditionsMet,
        }, phase1Hash);
    }
    catch (e) {
        firebase_functions_1.logger.warn(`[V4] Timestamp proof failed: ${e}`);
    }
    const assessmentProof = timestampProof ? {
        hash: timestampProof.commitmentHash,
        method: 'sha256-opentimestamps',
        status: timestampProof.opentimestamps.status === 'pending' ? 'pending' :
            timestampProof.opentimestamps.status === 'stamped' ? 'verified' : 'failed',
        createdAt: assessmentTimestamp,
        otsProofRef: timestampProof.opentimestamps.proofBase64 ?
            `assessmentProofs/${region}/${marketId}` : undefined,
    } : {
        hash: phase1Hash,
        method: 'sha256',
        status: 'failed',
        createdAt: assessmentTimestamp,
    };
    // ═══════════════════════════════════════════════════════════════════════════
    // BUILD FINAL ASSESSMENT
    // ═══════════════════════════════════════════════════════════════════════════
    const dominantOutcome = inferDominantOutcome(phase2.bluf, phase1.clampedProbability, marketQuestion);
    const pricingResult = (0, pricing_1.classifyPricing)(phase1.clampedProbability, polymarketProb / 100);
    const finalAssessment = {
        probability: phase1.clampedProbability,
        dominantOutcome,
        confidence: phase1.confidenceLevel,
        bluf: phase2.bluf,
        reasoning: phase2.fullBrief,
        keyDrivers: phase1.keyDrivers,
        keyRisks: phase1.uncertainties,
        signposts: phase1.breakConditionsChecked.slice(0, 3),
        timestamp: assessmentTimestamp,
        pricing: {
            signal: pricingResult.signal,
            explanation: pricingResult.explanation,
            isMaterialDivergence: pricingResult.isMaterialDivergence
        },
        _polymarketProb: polymarketProb,
        _delta: pricingResult.deltaPP,
        _model: MODEL_CONFIG.BELIEF_LAYER,
        _version: 'v4.4-with-tpd',
        assessmentProof,
        _v4Audit: {
            phase1,
            phase2Timestamp,
            archetypePriors: {
                archetype: phase1.actorArchetype,
                source: phase1.archetypeSource,
                prior: phase1.priorUsed,
                confidenceBand: phase1.confidenceBand,
            },
            clampingApplied: phase1.clampApplied,
            rawVsClampedDelta: phase1.rawProbability - phase1.clampedProbability,
            breakConditions: {
                checked: phase1.breakConditionsChecked,
                met: phase1.breakConditionsMet,
            },
            worldModelUsed: phase1.actorArchetype || null,
            articlesUsed: intelligence.articlesIncluded,
            totalWords: context.totalWords,
            sources: context.sourcesCovered,
        }
    };
    firebase_functions_1.logger.info(`[V4] Assessment complete: ${phase1.clampedProbability}% (raw: ${phase1.rawProbability}%, delta from market: ${finalAssessment._delta})`);
    return finalAssessment;
}
// ═══════════════════════════════════════════════════════════════════════════════
// HTTP ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.deepAssessV4 = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 180,
    secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
    if (!scopes.assessments) {
        res.status(403).json({ error: "Missing scope: assessments" });
        return;
    }
    try {
        const { region, marketId } = req.body || req.query;
        if (!region || !marketId) {
            res.status(400).json({ error: 'Missing region or marketId' });
            return;
        }
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        if (!market) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // TEMPORAL VALIDITY GUARD - MUST RUN BEFORE ANY LLM INVOCATION
        // ═══════════════════════════════════════════════════════════════════════════
        const temporalCheck = (0, temporal_validity_guard_1.checkTemporalValidity)({
            question: market.question || market.title,
            endDate: market.endDate,
            id: marketId,
            slug: market.slug
        });
        if (!temporalCheck.canProceed) {
            firebase_functions_1.logger.warn(`[V4] Market ${marketId} failed temporal validity: ${temporalCheck.status}`);
            res.status(400).json((0, temporal_validity_guard_1.createPastDatedMarketResponse)(temporalCheck, {
                id: marketId,
                slug: market.slug,
                question: market.question
            }));
            return;
        }
        // ═══════════════════════════════════════════════════════════════════════════
        const marketQuestion = market.question || market.title;
        const normalizedQuestion = typeof marketQuestion === 'string' ? marketQuestion : '';
        const normalizedRegion = typeof region === 'string' ? region.toLowerCase().trim() : undefined;
        const marketType = inferMarketType(normalizedQuestion);
        const actorFromQuestion = extractPrimaryActor(normalizedQuestion, normalizedRegion);
        const primaryActor = actorFromQuestion !== null && actorFromQuestion !== void 0 ? actorFromQuestion : inferActorFromRegion(normalizedRegion);
        const marketDeadline = market.deadline || market.endDate || null;
        const polymarketProb = ((_b = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.price)
            ? Math.round(market.outcomes[0].price * 100)
            : 50;
        // Parse market times for temporal decay
        const marketStartTime = market.createdAt || market.startDate || null;
        const marketResolutionTime = market.endDate || market.deadline
            ? new Date(market.endDate || market.deadline).getTime()
            : null;
        firebase_functions_1.logger.info(`[V4] Assessing: "${normalizedQuestion}" (deadline: ${marketDeadline})`);
        firebase_functions_1.logger.info(`[V4] Type: ${marketType}, Actor: ${primaryActor || 'unknown'}`);
        const context = await (0, assessment_data_1.buildAssessmentContext)(region, normalizedQuestion);
        const intelligence = (0, assessment_data_1.formatContextForBLUF)(context);
        firebase_functions_1.logger.info(`[V4] Context: ${context.totalArticles} articles, ${context.totalWords} words`);
        // ═══════════════════════════════════════════════════════════════════════════
        // PRE-ASSESSMENT ABSTENTION GATE - MUST RUN BEFORE ANY LLM INVOCATION
        // CRITICAL: If this triggers, NO probability computation occurs
        // ═══════════════════════════════════════════════════════════════════════════
        const hoursUntilResolution = marketResolutionTime
            ? (marketResolutionTime - Date.now()) / (1000 * 60 * 60)
            : null;
        const abstentionCheck = checkPreAssessmentAbstention(marketId, region, normalizedQuestion, context, hoursUntilResolution);
        if (abstentionCheck.decision === 'ABSTAIN') {
            firebase_functions_1.logger.warn('[V4] PRE-ASSESSMENT ABSTENTION TRIGGERED', {
                marketId,
                region,
                abstentionCode: abstentionCheck.abstentionCode,
                reason: abstentionCheck.reason
            });
            // Return ABSTAINED response - NO probability computed
            res.json({
                success: false,
                status: 'ABSTAINED',
                marketId,
                region,
                abstentionCode: abstentionCheck.abstentionCode,
                reason: abstentionCheck.reason,
                negativeIndicators: abstentionCheck.negativeIndicators,
                contextStats: abstentionCheck.contextStats,
                _note: 'Assessment blocked before LLM invocation due to insufficient evidence'
            });
            return;
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // ═══════════════════════════════════════════════════════════════════════════
        // PRECURSOR EVIDENCE GATE - Determines evidence tier
        // Flow: NONE → ABSTAIN, PRECURSOR_ONLY → bounded, CONFIRMATORY → normal
        // ═══════════════════════════════════════════════════════════════════════════
        const allArticlesForPrecursor = [
            ...(context.tier1Articles || []),
            ...(context.tier2Articles || []),
            ...(context.tier3Articles || [])
        ];
        const precursorGateResult = (0, precursor_1.evaluatePrecursorGate)({
            marketId,
            region,
            marketQuestion: normalizedQuestion,
            marketClass: marketType, // Use marketType as proxy for class
            marketType,
            marketResolutionTime, // For CPA horizon check
            contextStats: abstentionCheck.contextStats,
            packets: allArticlesForPrecursor.map(a => ({
                id: a.id,
                source: a.source,
                text: a.fullText || a.title,
                url: a.url,
                timestamp: a.publishedAt || undefined,
                sourceType: a.sourceType,
                reliability: a.reliability
            })),
            preAssessmentPassed: true
        });
        // Log for audit
        (0, precursor_1.logPrecursorGateResult)(marketId, region, precursorGateResult);
        // ═══════════════════════════════════════════════════════════════════════════
        // TIER=NONE HANDLING: Fallback to base-rate forecast instead of hard abstain
        // FIX 3: Low-Evidence Fallback Path
        // ═══════════════════════════════════════════════════════════════════════════
        if (!precursorGateResult.canProceed) {
            firebase_functions_1.logger.info('[V4] PRECURSOR GATE TIER=NONE - Checking fallback cache', {
                marketId,
                region,
                tier: precursorGateResult.tier,
                signalCount: ((_c = precursorGateResult.signals) === null || _c === void 0 ? void 0 : _c.length) || 0,
                reason: precursorGateResult.reason
            });
            // ════════════════════════════════════════════════════════════════════════
            // FALLBACK CACHE CHECK (Edge Risk 2 mitigation)
            // Do not regenerate fallback unless:
            // 1. No existing fallback exists
            // 2. New precursor signals appeared (signal count changed)
            // 3. Time-to-deadline crossed a decay threshold (7d → 3d → 1d)
            // 4. Existing fallback is older than 24 hours
            // ════════════════════════════════════════════════════════════════════════
            const db = (0, utils_1.getDb)();
            const existingAssessment = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
            const existing = existingAssessment.val();
            if (existing && existing.fallbackUsed === true) {
                const existingTimestamp = existing.timestamp || existing.storedAt || 0;
                const existingSignalCount = (_e = (_d = existing._fallbackMeta) === null || _d === void 0 ? void 0 : _d.signalCount) !== null && _e !== void 0 ? _e : -1;
                const currentSignalCount = ((_f = precursorGateResult.signals) === null || _f === void 0 ? void 0 : _f.length) || 0;
                // Calculate time-to-deadline thresholds
                const now = Date.now();
                const hoursToDeadline = marketResolutionTime ? (marketResolutionTime - now) / (1000 * 60 * 60) : Infinity;
                const existingHoursToDeadline = (_h = (_g = existing._fallbackMeta) === null || _g === void 0 ? void 0 : _g.hoursToDeadline) !== null && _h !== void 0 ? _h : Infinity;
                // Define decay threshold crossings
                const decayThresholds = [168, 72, 24, 6]; // 7d, 3d, 1d, 6h
                const currentThreshold = decayThresholds.find(t => hoursToDeadline <= t) || Infinity;
                const existingThreshold = decayThresholds.find(t => existingHoursToDeadline <= t) || Infinity;
                const crossedDecayThreshold = currentThreshold !== existingThreshold;
                // Check if we should regenerate
                const ageHours = (now - existingTimestamp) / (1000 * 60 * 60);
                const signalCountChanged = currentSignalCount !== existingSignalCount;
                const tooOld = ageHours > 24;
                const shouldRegenerate = signalCountChanged || crossedDecayThreshold || tooOld;
                if (!shouldRegenerate) {
                    firebase_functions_1.logger.info('[V4] FALLBACK CACHE HIT - Returning existing fallback', {
                        marketId,
                        region,
                        existingTimestamp,
                        ageHours: Math.round(ageHours * 10) / 10,
                        signalCountChanged,
                        crossedDecayThreshold,
                        currentThreshold,
                        existingThreshold
                    });
                    // Return cached fallback
                    res.json(Object.assign(Object.assign({}, existing), { _cached: true, _cacheReason: 'No new signals or threshold crossings' }));
                    return;
                }
                firebase_functions_1.logger.info('[V4] FALLBACK CACHE MISS - Regenerating', {
                    marketId,
                    region,
                    signalCountChanged,
                    crossedDecayThreshold,
                    tooOld,
                    ageHours: Math.round(ageHours * 10) / 10
                });
            }
            // ════════════════════════════════════════════════════════════════════════
            // Use evidence mass info from precursor gate for fallback adjustment
            // Evidence mass already calculated quality-weighted signals
            // ════════════════════════════════════════════════════════════════════════
            const evidenceMass = precursorGateResult.evidenceMass;
            const signals = precursorGateResult.signals || [];
            // Use evidence mass net direction (quality-weighted) if available
            const weakNetDirection = (evidenceMass === null || evidenceMass === void 0 ? void 0 : evidenceMass.netDirection) || 'NEUTRAL';
            // Signal count for cache key
            const weakSignalCount = signals.length;
            firebase_functions_1.logger.info('[V4] Evidence mass for fallback', {
                marketId,
                totalMass: ((_j = evidenceMass === null || evidenceMass === void 0 ? void 0 : evidenceMass.totalMass) === null || _j === void 0 ? void 0 : _j.toFixed(3)) || '0',
                threshold: (evidenceMass === null || evidenceMass === void 0 ? void 0 : evidenceMass.threshold) || 1.0,
                netDirection: weakNetDirection,
                signalCount: weakSignalCount,
                distinctSources: (evidenceMass === null || evidenceMass === void 0 ? void 0 : evidenceMass.distinctSources) || 0
            });
            // Attempt fallback forecast
            const fallbackResult = generateFallbackForecast(marketId, region, normalizedQuestion, weakSignalCount, weakNetDirection);
            if (fallbackResult.success) {
                // Fallback successful - return low-confidence forecast
                firebase_functions_1.logger.info('[V4] FALLBACK FORECAST GENERATED', {
                    marketId,
                    region,
                    probability: fallbackResult.probability,
                    baseRate: fallbackResult.baseRate,
                    eventClass: fallbackResult.eventClass,
                    weakSignalCount,
                    weakNetDirection,
                    evidenceMass: ((_k = evidenceMass === null || evidenceMass === void 0 ? void 0 : evidenceMass.totalMass) === null || _k === void 0 ? void 0 : _k.toFixed(3)) || '0'
                });
                // Calculate hours to deadline for cache metadata
                const hoursToDeadline = marketResolutionTime ?
                    (marketResolutionTime - Date.now()) / (1000 * 60 * 60) : Infinity;
                // Store fallback assessment in database with cache metadata + evidence mass
                const assessmentData = Object.assign(Object.assign({}, fallbackResult), { marketQuestion: normalizedQuestion, polymarketProbability: polymarketProb, storedAt: Date.now(), _fallbackMeta: {
                        signalCount: weakSignalCount,
                        hoursToDeadline: Math.round(hoursToDeadline * 10) / 10,
                        generatedAt: Date.now(),
                        // Evidence mass audit info
                        evidenceMass: evidenceMass ? {
                            totalMass: parseFloat(evidenceMass.totalMass.toFixed(3)),
                            threshold: evidenceMass.threshold,
                            upMass: parseFloat(evidenceMass.upMass.toFixed(3)),
                            downMass: parseFloat(evidenceMass.downMass.toFixed(3)),
                            distinctSources: evidenceMass.distinctSources
                        } : undefined
                    } });
                await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessmentData);
                await db.ref(`polymarketMarkets/${region}/${marketId}/assessment`).set({
                    probability: Math.round(fallbackResult.probability * 100),
                    confidence: 'low',
                    summary: fallbackResult.explanation.substring(0, 200) + '...',
                    generatedAt: Date.now()
                });
                res.json(fallbackResult);
                return;
            }
            else {
                // No base rate available - fall through to original abstention
                // TypeScript narrowing: success=false means FallbackAbstentionResult
                const abstentionResult = fallbackResult;
                firebase_functions_1.logger.warn('[V4] FALLBACK FAILED - No base rate, abstaining', {
                    marketId,
                    region,
                    reason: abstentionResult.reason
                });
                res.json((0, precursor_1.createPrecursorAbstentionResponse)(marketId, region, precursorGateResult));
                return;
            }
        }
        // Get bounds if precursor-only
        const precursorBounds = precursorGateResult.tier === 'PRECURSOR_ONLY'
            ? (0, precursor_1.getPrecursorBounds)(marketType)
            : undefined;
        // ═══════════════════════════════════════════════════════════════════════════
        // Run V4 two-phase assessment
        const rawAssessment = await runV4Assessment(marketId, normalizedQuestion, marketDeadline, region, polymarketProb, context, intelligence);
        // Apply epistemic guardrails + temporal decay (post-processor)
        const allArticles = [
            ...(context.tier1Articles || []),
            ...(context.tier2Articles || []),
            ...(context.tier3Articles || [])
        ];
        const guardrailsInput = {
            assessment: rawAssessment,
            marketQuestion: normalizedQuestion,
            marketId,
            polymarketProb: polymarketProb / 100,
            intelPackets: allArticles.map(a => ({ source: a.source, timestamp: a.publishedAt })),
            marketStartTime,
            marketResolutionTime
        };
        const assessment = (0, epistemic_guardrails_1.applyEpistemicGuardrails)(guardrailsInput);
        // ═══════════════════════════════════════════════════════════════════════════
        // APPLY PRECURSOR CONSTRAINTS IF PRECURSOR_ONLY TIER
        // ═══════════════════════════════════════════════════════════════════════════
        if (precursorGateResult.tier === 'PRECURSOR_ONLY' && precursorBounds) {
            firebase_functions_1.logger.info('[V4] Applying precursor-only constraints', {
                marketId,
                originalProbability: assessment.probability,
                bounds: precursorBounds
            });
            // Enforce bounds and constraints
            const constrainedAssessment = (0, precursor_1.enforcePrecursorConstraints)(assessment, precursorGateResult.tier, precursorBounds, precursorGateResult.signals, precursorGateResult.summary, marketType // Pass marketClass for deterministic templates
            );
            // Copy constrained values back
            assessment.probability = constrainedAssessment.probability;
            assessment.confidence = constrainedAssessment.confidence;
            assessment.evidenceTier = constrainedAssessment.evidenceTier;
            assessment.precursor = constrainedAssessment.precursor;
            if (constrainedAssessment.pricing) {
                assessment.pricing = constrainedAssessment.pricing;
            }
            // Validate constraints
            const validation = (0, precursor_1.validatePrecursorConstraints)(assessment);
            if (!validation.valid) {
                firebase_functions_1.logger.error('[V4] Precursor constraint validation failed', {
                    marketId,
                    errors: validation.errors
                });
            }
        }
        else {
            // Add evidence tier for confirmatory assessments
            assessment.evidenceTier = precursorGateResult.tier;
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // Recalculate pricing ONLY for non-precursor assessments
        // INVARIANT: T1 assessments must keep SPECULATIVE pricing
        if (assessment.evidenceTier !== 'PRECURSOR_ONLY') {
            const finalPricing = (0, pricing_1.classifyPricing)(assessment.probability, polymarketProb / 100);
            assessment.pricing = {
                signal: finalPricing.signal,
                explanation: finalPricing.explanation,
                isMaterialDivergence: finalPricing.isMaterialDivergence
            };
        }
        assessment._delta = (assessment.probability - polymarketProb);
        // Save to Firebase (scrub non-finite numbers to prevent Firebase rejection)
        const scrubbedAssessment = scrubNonFiniteNumbers(assessment);
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(scrubbedAssessment);
        // Anchor with OpenTimestamps
        const assessmentId = `${region}_${marketId}`;
        (0, anchorAssessment_1.anchorAssessmentInternal)(assessmentId, {
            region,
            marketId,
            probability: assessment.probability,
            bluf: assessment.bluf,
            keyDrivers: assessment.keyDrivers,
            keyRisks: assessment.keyRisks,
            sourcesUsed: assessment._v4Audit.articlesUsed,
            modelVersion: assessment._version,
            createdAt: assessment.timestamp
        }).catch(err => {
            firebase_functions_1.logger.warn(`[V4] Anchor error: ${err.message}`);
        });
        // ═══════════════════════════════════════════════════════════════════════════
        // SHADOW STATISTICS (OBSERVATIONAL ONLY)
        // Shadow statistics are observational only. Any code that reads from shadow
        // namespaces during assessment execution is a critical bug.
        // ═══════════════════════════════════════════════════════════════════════════
        if (precursor_1.SHADOW_STATS_ENABLED) {
            const shadowSnapshot = (0, precursor_1.buildPrecursorSnapshot)(marketId, region, precursorGateResult.tier, marketType, precursorGateResult.signals, precursorBounds, {
                probability: assessment.probability,
                confidence: assessment.confidence,
                pricingSignal: assessment.pricing.signal
            }, (_l = precursorGateResult.extraction) === null || _l === void 0 ? void 0 : _l.scoring, (_m = assessment.precursor) === null || _m === void 0 ? void 0 : _m.flags);
            // Add bound pressure if available
            if (shadowSnapshot.bounds && ((_o = assessment.precursor) === null || _o === void 0 ? void 0 : _o.boundPressure)) {
                shadowSnapshot.bounds.boundPressure = assessment.precursor.boundPressure;
            }
            // Fire-and-forget - shadow stats failure must not affect response
            (0, precursor_1.writePrecursorSnapshot)(shadowSnapshot).catch(err => {
                firebase_functions_1.logger.warn('[V4] Shadow stats write failed', { error: err.message });
            });
        }
        // ═══════════════════════════════════════════════════════════════════════════
        res.json(Object.assign(Object.assign(Object.assign(Object.assign({ success: true, marketId,
            region, assessment: {
                probability: assessment.probability,
                dominantOutcome: assessment.dominantOutcome,
                confidence: assessment.confidence,
                bluf: assessment.bluf,
                delta: assessment._delta,
                version: assessment._version
            }, pricing: {
                signal: assessment.pricing.signal,
                explanation: assessment.pricing.explanation,
                isMaterialDivergence: assessment.pricing.isMaterialDivergence,
                polymarketProbability: polymarketProb,
                aieProbability: assessment.probability
            }, epistemics: assessment.epistemics, temporal: assessment.temporal, evidenceTier: assessment.evidenceTier }, (assessment.precursor && { precursor: assessment.precursor })), { _originalProbability: assessment._originalProbability, _guardrailsApplied: assessment._guardrailsApplied, _temporalDecayApplied: assessment._temporalDecayApplied }), (assessment._internalMechanismAssessment && {
            _internalMechanismAssessment: assessment._internalMechanismAssessment
        })), { audit: {
                assessmentType: assessment._v4Audit.phase1.assessmentType,
                archetypeUsed: assessment._v4Audit.archetypePriors.archetype,
                priorApplied: assessment._v4Audit.archetypePriors.prior,
                clampingApplied: assessment._v4Audit.clampingApplied,
                rawVsClampedDelta: assessment._v4Audit.rawVsClampedDelta,
                breakConditionsMet: assessment._v4Audit.breakConditions.met,
                marketType,
                primaryActor
            }, contextStats: {
                articles: context.totalArticles,
                words: context.totalWords,
                sources: context.sourcesCovered
            } }));
    }
    catch (error) {
        firebase_functions_1.logger.error('[V4] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
exports.batchDeepAssessV4 = (0, https_1.onRequest)({
    cors: true,
    memory: '2GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
    if (!scopes.assessments) {
        res.status(403).json({ error: "Missing scope: assessments" });
        return;
    }
    try {
        const { region, marketIds, delayMs = 2000 } = req.body || {};
        if (!region || !marketIds || !Array.isArray(marketIds)) {
            res.status(400).json({ error: 'Missing region or marketIds array' });
            return;
        }
        firebase_functions_1.logger.info(`[V4 Batch] Starting batch assessment for ${marketIds.length} markets in ${region}`);
        const regionContext = await (0, assessment_data_1.buildAssessmentContext)(region, '');
        const regionIntel = (0, assessment_data_1.formatContextForBLUF)(regionContext);
        const results = [];
        for (const marketId of marketIds) {
            try {
                const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
                const market = marketSnap.val();
                if (!market) {
                    results.push({ marketId, status: 'skipped', reason: 'not_found' });
                    continue;
                }
                // ═══════════════════════════════════════════════════════════════════
                // TEMPORAL VALIDITY GUARD - Skip past-dated markets
                // ═══════════════════════════════════════════════════════════════════
                const temporalCheck = (0, temporal_validity_guard_1.checkTemporalValidity)({
                    question: market.question || market.title,
                    endDate: market.endDate,
                    id: marketId,
                    slug: market.slug
                });
                if (!temporalCheck.canProceed) {
                    firebase_functions_1.logger.warn(`[V4 Batch] Skipping ${marketId}: ${temporalCheck.status}`);
                    results.push({
                        marketId,
                        status: 'skipped',
                        reason: 'temporal_expired',
                        temporalStatus: temporalCheck.status
                    });
                    continue;
                }
                // ═══════════════════════════════════════════════════════════════════
                const marketQuestion = market.question || market.title;
                const normalizedQuestion = typeof marketQuestion === 'string' ? marketQuestion : '';
                if (!normalizedQuestion) {
                    firebase_functions_1.logger.warn(`[V4 Batch] Skipping ${marketId}: no valid question`);
                    results.push({ marketId, status: 'skipped', reason: 'no_question' });
                    continue;
                }
                const marketDeadline = market.deadline || market.endDate || null;
                const polymarketProb = ((_b = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.price)
                    ? Math.round(market.outcomes[0].price * 100)
                    : 50;
                const marketStartTime = market.createdAt || market.startDate || null;
                const marketResolutionTime = market.endDate || market.deadline
                    ? new Date(market.endDate || market.deadline).getTime()
                    : null;
                const marketType = inferMarketType(normalizedQuestion);
                const actorFromQuestion = extractPrimaryActor(normalizedQuestion, region);
                const primaryActor = actorFromQuestion !== null && actorFromQuestion !== void 0 ? actorFromQuestion : inferActorFromRegion(region);
                firebase_functions_1.logger.info(`[V4 Batch] ${marketId}: type=${marketType}, actor=${primaryActor || 'unknown'}`);
                // ═══════════════════════════════════════════════════════════════════
                // PRE-ASSESSMENT ABSTENTION GATE - MUST RUN BEFORE ANY LLM INVOCATION
                // ═══════════════════════════════════════════════════════════════════
                const hoursUntilResolution = marketResolutionTime
                    ? (marketResolutionTime - Date.now()) / (1000 * 60 * 60)
                    : null;
                const abstentionCheck = checkPreAssessmentAbstention(marketId, region, normalizedQuestion, regionContext, hoursUntilResolution);
                if (abstentionCheck.decision === 'ABSTAIN') {
                    firebase_functions_1.logger.warn('[V4 Batch] PRE-ASSESSMENT ABSTENTION TRIGGERED', {
                        marketId,
                        region,
                        abstentionCode: abstentionCheck.abstentionCode,
                        reason: abstentionCheck.reason
                    });
                    results.push({
                        marketId,
                        status: 'abstained',
                        abstentionCode: abstentionCheck.abstentionCode,
                        reason: abstentionCheck.reason,
                        contextStats: abstentionCheck.contextStats
                    });
                    continue;
                }
                // ═══════════════════════════════════════════════════════════════════
                // ═══════════════════════════════════════════════════════════════════
                // PRECURSOR EVIDENCE GATE
                // ═══════════════════════════════════════════════════════════════════
                const allArticlesForPrecursor = [
                    ...(regionContext.tier1Articles || []),
                    ...(regionContext.tier2Articles || []),
                    ...(regionContext.tier3Articles || [])
                ];
                const precursorGateResult = (0, precursor_1.evaluatePrecursorGate)({
                    marketId,
                    region,
                    marketQuestion: normalizedQuestion,
                    marketClass: marketType,
                    marketType,
                    marketResolutionTime, // For CPA horizon check
                    contextStats: abstentionCheck.contextStats,
                    packets: allArticlesForPrecursor.map(a => ({
                        id: a.id,
                        source: a.source,
                        text: a.fullText || a.title,
                        url: a.url,
                        timestamp: a.publishedAt || undefined,
                        sourceType: a.sourceType,
                        reliability: a.reliability
                    })),
                    preAssessmentPassed: true
                });
                (0, precursor_1.logPrecursorGateResult)(marketId, region, precursorGateResult);
                // ═════════════════════════════════════════════════════════════════
                // TIER=NONE HANDLING: Fallback to base-rate forecast (FIX 3)
                // With caching to prevent flooding (Edge Risk 2)
                // ═════════════════════════════════════════════════════════════════
                if (!precursorGateResult.canProceed) {
                    // Check for cached fallback first
                    const db = (0, utils_1.getDb)();
                    const existingSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
                    const existing = existingSnap.val();
                    const signals = precursorGateResult.signals || [];
                    const weakSignalCount = signals.length;
                    // Use evidence mass for quality-weighted direction
                    const evidenceMass = precursorGateResult.evidenceMass;
                    const weakNetDirection = (evidenceMass === null || evidenceMass === void 0 ? void 0 : evidenceMass.netDirection) || 'NEUTRAL';
                    // Check if we can use cached fallback
                    if (existing && existing.fallbackUsed === true) {
                        const existingTimestamp = existing.timestamp || existing.storedAt || 0;
                        const existingSignalCount = (_d = (_c = existing._fallbackMeta) === null || _c === void 0 ? void 0 : _c.signalCount) !== null && _d !== void 0 ? _d : -1;
                        const ageHours = (Date.now() - existingTimestamp) / (1000 * 60 * 60);
                        // Use cache if: same signal count AND less than 24h old
                        if (existingSignalCount === weakSignalCount && ageHours < 24) {
                            results.push({
                                marketId,
                                status: 'fallback_cached',
                                probability: existing.probability,
                                confidence: 'low',
                                evidenceTier: 'WEAK',
                                fallbackUsed: true,
                                _cached: true
                            });
                            continue;
                        }
                    }
                    // Attempt fallback forecast
                    const fallbackResult = generateFallbackForecast(marketId, region, normalizedQuestion, weakSignalCount, weakNetDirection);
                    if (fallbackResult.success) {
                        // Store fallback assessment with cache metadata
                        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(Object.assign(Object.assign({}, fallbackResult), { marketQuestion: normalizedQuestion, polymarketProbability: polymarketProb, storedAt: Date.now(), _fallbackMeta: {
                                signalCount: weakSignalCount,
                                generatedAt: Date.now()
                            } }));
                        results.push({
                            marketId,
                            status: 'fallback',
                            probability: fallbackResult.probability,
                            confidence: 'low',
                            evidenceTier: 'WEAK',
                            fallbackUsed: true,
                            baseRate: fallbackResult.baseRate,
                            eventClass: fallbackResult.eventClass
                        });
                        continue;
                    }
                    else {
                        // No base rate - abstain
                        results.push({
                            marketId,
                            status: 'abstained',
                            abstentionCode: precursorGateResult.abstentionCode,
                            reason: precursorGateResult.reason,
                            evidenceTier: 'NONE'
                        });
                        continue;
                    }
                }
                const precursorBounds = precursorGateResult.tier === 'PRECURSOR_ONLY'
                    ? (0, precursor_1.getPrecursorBounds)(marketType)
                    : undefined;
                // ═══════════════════════════════════════════════════════════════════
                const rawAssessment = await runV4Assessment(marketId, normalizedQuestion, marketDeadline, region, polymarketProb, regionContext, regionIntel);
                // Apply epistemic guardrails + temporal decay
                const allArticles = [
                    ...(regionContext.tier1Articles || []),
                    ...(regionContext.tier2Articles || []),
                    ...(regionContext.tier3Articles || [])
                ];
                const guardrailsInput = {
                    assessment: rawAssessment,
                    marketQuestion: normalizedQuestion,
                    marketId,
                    polymarketProb: polymarketProb / 100,
                    intelPackets: allArticles.map(a => ({ source: a.source, timestamp: a.publishedAt })),
                    marketStartTime,
                    marketResolutionTime
                };
                const assessment = (0, epistemic_guardrails_1.applyEpistemicGuardrails)(guardrailsInput);
                // Apply precursor constraints if PRECURSOR_ONLY tier
                if (precursorGateResult.tier === 'PRECURSOR_ONLY' && precursorBounds) {
                    const constrainedAssessment = (0, precursor_1.enforcePrecursorConstraints)(assessment, precursorGateResult.tier, precursorBounds, precursorGateResult.signals, precursorGateResult.summary, marketType // Pass marketClass for deterministic templates
                    );
                    assessment.probability = constrainedAssessment.probability;
                    assessment.confidence = constrainedAssessment.confidence;
                    assessment.evidenceTier = constrainedAssessment.evidenceTier;
                    assessment.precursor = constrainedAssessment.precursor;
                    // CRITICAL: Keep SPECULATIVE pricing for T1, don't overwrite
                    if (constrainedAssessment.pricing) {
                        assessment.pricing = constrainedAssessment.pricing;
                    }
                }
                else {
                    assessment.evidenceTier = precursorGateResult.tier;
                }
                // Recalculate pricing ONLY for non-precursor assessments
                // INVARIANT: T1 assessments must keep SPECULATIVE pricing
                if (assessment.evidenceTier !== 'PRECURSOR_ONLY') {
                    const finalPricing = (0, pricing_1.classifyPricing)(assessment.probability, polymarketProb / 100);
                    assessment.pricing = {
                        signal: finalPricing.signal,
                        explanation: finalPricing.explanation,
                        isMaterialDivergence: finalPricing.isMaterialDivergence
                    };
                }
                assessment._delta = (assessment.probability - polymarketProb);
                // Save to Firebase (scrub non-finite numbers to prevent Firebase rejection)
                const scrubbedAssessment = scrubNonFiniteNumbers(assessment);
                await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(scrubbedAssessment);
                const assessmentId = `${region}_${marketId}`;
                (0, anchorAssessment_1.anchorAssessmentInternal)(assessmentId, {
                    region,
                    marketId,
                    probability: assessment.probability,
                    bluf: assessment.bluf,
                    keyDrivers: assessment.keyDrivers,
                    keyRisks: assessment.keyRisks,
                    sourcesUsed: assessment._v4Audit.articlesUsed,
                    modelVersion: assessment._version,
                    createdAt: assessment.timestamp
                }).catch(err => {
                    firebase_functions_1.logger.warn(`[V4 Batch] Anchor error for ${assessmentId}: ${err.message}`);
                });
                // Shadow statistics (observational only)
                if (precursor_1.SHADOW_STATS_ENABLED) {
                    const shadowSnapshot = (0, precursor_1.buildPrecursorSnapshot)(marketId, region, precursorGateResult.tier, marketType, precursorGateResult.signals, precursorBounds, {
                        probability: assessment.probability,
                        confidence: assessment.confidence,
                        pricingSignal: assessment.pricing.signal
                    }, (_e = precursorGateResult.extraction) === null || _e === void 0 ? void 0 : _e.scoring, (_f = assessment.precursor) === null || _f === void 0 ? void 0 : _f.flags);
                    if (shadowSnapshot.bounds && ((_g = assessment.precursor) === null || _g === void 0 ? void 0 : _g.boundPressure)) {
                        shadowSnapshot.bounds.boundPressure = assessment.precursor.boundPressure;
                    }
                    (0, precursor_1.writePrecursorSnapshot)(shadowSnapshot).catch(err => {
                        firebase_functions_1.logger.warn('[V4 Batch] Shadow stats write failed', { error: err.message });
                    });
                }
                results.push({
                    marketId,
                    status: 'success',
                    probability: assessment.probability,
                    dominantOutcome: assessment.dominantOutcome,
                    rawProbability: assessment._originalProbability,
                    guardrailsApplied: assessment._guardrailsApplied,
                    temporalDecayApplied: assessment._temporalDecayApplied,
                    delta: assessment._delta,
                    pricing: assessment.pricing.signal,
                    evidenceTier: assessment.evidenceTier,
                    epistemics: {
                        eventClass: (_h = assessment.epistemics) === null || _h === void 0 ? void 0 : _h.eventClass,
                        gateDecision: (_j = assessment.epistemics) === null || _j === void 0 ? void 0 : _j.gate.decision,
                        capApplied: (_k = assessment.epistemics) === null || _k === void 0 ? void 0 : _k.projection.capApplied
                    },
                    marketType,
                    primaryActor
                });
                firebase_functions_1.logger.info(`[V4 Batch] ${marketId}: ${assessment.probability}% (original: ${assessment._originalProbability}%, guardrails=${assessment._guardrailsApplied})`);
                await (0, utils_1.sleep)(delayMs);
            }
            catch (error) {
                firebase_functions_1.logger.error(`[V4 Batch] Error on ${marketId}:`, error.message);
                results.push({ marketId, status: 'error', error: error.message });
            }
        }
        res.json({
            success: true,
            region,
            total: marketIds.length,
            successful: results.filter(r => r.status === 'success').length,
            skipped: results.filter(r => r.status === 'skipped').length,
            guardrailsStats: {
                applied: results.filter(r => r.guardrailsApplied).length,
                temporalDecay: results.filter(r => r.temporalDecayApplied).length
            },
            contextStats: {
                articles: regionContext.totalArticles,
                words: regionContext.totalWords,
                sources: regionContext.sourcesCovered
            },
            results
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V4 Batch] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=deep-assessment-v4.js.map