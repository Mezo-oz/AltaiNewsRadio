"use strict";
/**
 * Deterministic Signal Classification Layer
 *
 * PRE-LLM signal classifier using keyword rules, regex, and source metadata.
 * NO ML, NO embeddings, NO learning.
 *
 * Purpose:
 * - Classify incoming signals before LLM processing
 * - Filter noise before world-model mapping
 * - Log all discards with reason codes
 *
 * INVARIANT: This runs BEFORE any LLM invocation
 * INVARIANT: All discards are logged with reason codes
 * INVARIANT: Fail closed on ambiguity
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.NOISE_PATTERNS = exports.HUMANITARIAN_PATTERNS = exports.ECONOMIC_PATTERNS = exports.POLITICAL_PATTERNS = exports.MILITARY_PATTERNS = void 0;
exports.classifySignal = classifySignal;
exports.shouldProcessSignal = shouldProcessSignal;
exports.filterSignals = filterSignals;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// DOMAIN KEYWORD PATTERNS (Deterministic)
// ============================================================
const MILITARY_PATTERNS = [
    /\b(troops?|soldiers?|battalion|brigade|regiment|division)\b/i,
    /\b(artillery|missile|rocket|drone|UAV|tank|armor)\b/i,
    /\b(offensive|counteroffensive|advance|retreat|capture|seize)\b/i,
    /\b(casualties|KIA|WIA|losses|destroyed|damaged)\b/i,
    /\b(airstrike|bombing|shelling|bombardment)\b/i,
    /\b(frontline|front line|combat|battle|engagement)\b/i,
    /\b(military|armed forces|army|navy|air force)\b/i,
    /\b(weapons?|ammunition|munitions|ordnance)\b/i,
    /\b(deploy|deployment|mobilization|conscription)\b/i,
    /\b(ceasefire|armistice|truce)\b/i,
];
exports.MILITARY_PATTERNS = MILITARY_PATTERNS;
const POLITICAL_PATTERNS = [
    /\b(president|prime minister|minister|chancellor)\b/i,
    /\b(parliament|congress|senate|duma|rada)\b/i,
    /\b(election|vote|referendum|ballot)\b/i,
    /\b(sanction|embargo|restriction)\b/i,
    /\b(diplomat|embassy|ambassador|envoy)\b/i,
    /\b(treaty|agreement|accord|deal|pact)\b/i,
    /\b(regime|government|administration|cabinet)\b/i,
    /\b(summit|talks|negotiation|dialogue)\b/i,
    /\b(alliance|NATO|EU|UN|BRICS)\b/i,
    /\b(coup|revolution|protest|uprising)\b/i,
];
exports.POLITICAL_PATTERNS = POLITICAL_PATTERNS;
const ECONOMIC_PATTERNS = [
    /\b(GDP|inflation|recession|growth)\b/i,
    /\b(trade|export|import|tariff)\b/i,
    /\b(currency|ruble|hryvnia|yuan|dollar)\b/i,
    /\b(oil|gas|energy|pipeline)\b/i,
    /\b(bank|financial|economic|fiscal)\b/i,
    /\b(aid|assistance|funding|billion|million)\b/i,
    /\b(market|stock|bond|investment)\b/i,
    /\b(supply chain|shortage|rationing)\b/i,
];
exports.ECONOMIC_PATTERNS = ECONOMIC_PATTERNS;
const HUMANITARIAN_PATTERNS = [
    /\b(civilian|refugee|displaced|evacuation)\b/i,
    /\b(humanitarian|aid|relief|assistance)\b/i,
    /\b(hospital|medical|injured|wounded)\b/i,
    /\b(infrastructure|electricity|water|power)\b/i,
    /\b(food|hunger|famine|shortage)\b/i,
    /\b(war crime|atrocity|massacre|genocide)\b/i,
    /\b(POW|prisoner|hostage|detainee)\b/i,
];
exports.HUMANITARIAN_PATTERNS = HUMANITARIAN_PATTERNS;
const NOISE_PATTERNS = [
    /\b(click here|subscribe|follow|like|share)\b/i,
    /\b(giveaway|contest|win|prize)\b/i,
    /\b(crypto|bitcoin|NFT|token)\b/i,
    /\b(BREAKING|URGENT|EXCLUSIVE):\s*$/i, // Empty sensationalism
    /^(RT|Retweet|Forwarded)\s/i,
    /\b(meme|joke|funny|lol|lmao)\b/i,
    /\b(horoscope|astrology|zodiac)\b/i,
    /\b(celebrity|gossip|entertainment)\b/i,
];
exports.NOISE_PATTERNS = NOISE_PATTERNS;
// ============================================================
// BLOCKED SOURCES
// ============================================================
const BLOCKED_SOURCES = new Set([
    'spam_bot',
    'known_disinfo',
    'aggregator_low_quality',
]);
// ============================================================
// CLASSIFICATION LOGIC
// ============================================================
/**
 * Count pattern matches in text
 */
function countPatternMatches(text, patterns) {
    const matched = [];
    let count = 0;
    for (const pattern of patterns) {
        const matches = text.match(pattern);
        if (matches) {
            count += matches.length;
            matched.push(pattern.source.substring(0, 30));
        }
    }
    return { count, matched };
}
/**
 * Classify a signal packet deterministically.
 *
 * INVARIANT: No ML, no embeddings, no learning
 * INVARIANT: All discards logged with reason codes
 * INVARIANT: Fail closed on ambiguity
 */
function classifySignal(packet) {
    const text = (packet.text || packet.summary || packet.fullText || '').trim();
    const source = packet.source || packet.sourceId || '';
    const timestamp = Date.now();
    // ════════════════════════════════════════════════════════════
    // HARD DISCARD CHECKS (Fail Closed)
    // ════════════════════════════════════════════════════════════
    // Check: Source blocked
    if (BLOCKED_SOURCES.has(source.toLowerCase())) {
        const result = {
            relevance: 'NONE',
            domain: 'noise',
            discardReason: `Source "${source}" is blocked`,
            discardCode: 'SOURCE_BLOCKED',
            confidence: 1.0,
            matchedPatterns: [],
            timestamp
        };
        logDiscard(packet, result);
        return result;
    }
    // Check: Content too short
    if (text.length < 20) {
        const result = {
            relevance: 'NONE',
            domain: 'noise',
            discardReason: `Content too short (${text.length} chars)`,
            discardCode: 'CONTENT_TOO_SHORT',
            confidence: 1.0,
            matchedPatterns: [],
            timestamp
        };
        logDiscard(packet, result);
        return result;
    }
    // Check: Stale content (>7 days old)
    if (packet.timestamp && (Date.now() - packet.timestamp) > 7 * 24 * 60 * 60 * 1000) {
        const result = {
            relevance: 'NONE',
            domain: 'noise',
            discardReason: 'Content older than 7 days',
            discardCode: 'STALE_CONTENT',
            confidence: 1.0,
            matchedPatterns: [],
            timestamp
        };
        logDiscard(packet, result);
        return result;
    }
    // ════════════════════════════════════════════════════════════
    // NOISE DETECTION
    // ════════════════════════════════════════════════════════════
    const noiseMatches = countPatternMatches(text, NOISE_PATTERNS);
    if (noiseMatches.count >= 2) {
        const result = {
            relevance: 'NONE',
            domain: 'noise',
            discardReason: `Noise patterns detected: ${noiseMatches.matched.join(', ')}`,
            discardCode: 'SOCIAL_MEDIA_NOISE',
            confidence: 0.9,
            matchedPatterns: noiseMatches.matched,
            timestamp
        };
        logDiscard(packet, result);
        return result;
    }
    // ════════════════════════════════════════════════════════════
    // DOMAIN CLASSIFICATION
    // ════════════════════════════════════════════════════════════
    const militaryMatches = countPatternMatches(text, MILITARY_PATTERNS);
    const politicalMatches = countPatternMatches(text, POLITICAL_PATTERNS);
    const economicMatches = countPatternMatches(text, ECONOMIC_PATTERNS);
    const humanitarianMatches = countPatternMatches(text, HUMANITARIAN_PATTERNS);
    const allMatched = [
        ...militaryMatches.matched,
        ...politicalMatches.matched,
        ...economicMatches.matched,
        ...humanitarianMatches.matched
    ];
    const scores = {
        military: militaryMatches.count,
        political: politicalMatches.count,
        economic: economicMatches.count,
        humanitarian: humanitarianMatches.count
    };
    const totalScore = scores.military + scores.political + scores.economic + scores.humanitarian;
    // No geopolitical content detected
    if (totalScore === 0) {
        const result = {
            relevance: 'NONE',
            domain: 'noise',
            discardReason: 'No geopolitical keywords detected',
            discardCode: 'NO_GEOPOLITICAL_CONTENT',
            confidence: 0.8,
            matchedPatterns: [],
            timestamp
        };
        logDiscard(packet, result);
        return result;
    }
    // Determine primary domain
    const maxScore = Math.max(...Object.values(scores));
    let domain = 'noise';
    if (scores.military === maxScore)
        domain = 'military';
    else if (scores.political === maxScore)
        domain = 'political';
    else if (scores.economic === maxScore)
        domain = 'economic';
    else if (scores.humanitarian === maxScore)
        domain = 'humanitarian';
    // Determine relevance based on total matches
    let relevance;
    if (totalScore >= 5) {
        relevance = 'HIGH';
    }
    else if (totalScore >= 3) {
        relevance = 'MED';
    }
    else if (totalScore >= 1) {
        relevance = 'LOW';
    }
    else {
        relevance = 'NONE';
    }
    // Calculate confidence
    const confidence = Math.min(0.95, 0.5 + (totalScore * 0.1));
    const result = {
        relevance,
        domain,
        confidence,
        matchedPatterns: allMatched,
        timestamp
    };
    // Log classification
    firebase_functions_1.logger.info('[SignalClassifier] Classified signal', {
        id: packet.id,
        source: source.substring(0, 30),
        relevance,
        domain,
        totalScore,
        matchCount: allMatched.length
    });
    return result;
}
/**
 * Log discarded signals with full audit trail
 */
function logDiscard(packet, classification) {
    var _a;
    firebase_functions_1.logger.warn('[SignalClassifier] DISCARD', {
        packetId: packet.id,
        source: (_a = packet.source) === null || _a === void 0 ? void 0 : _a.substring(0, 30),
        discardCode: classification.discardCode,
        discardReason: classification.discardReason,
        textPreview: (packet.text || packet.summary || '').substring(0, 100),
        timestamp: classification.timestamp
    });
}
/**
 * Check if a signal should be processed (not discarded)
 */
function shouldProcessSignal(packet) {
    const classification = classifySignal(packet);
    return classification.relevance !== 'NONE';
}
/**
 * Filter an array of signals, returning only processable ones
 * Logs all discards
 */
function filterSignals(packets) {
    const processed = [];
    let discardCount = 0;
    for (const packet of packets) {
        const classification = classifySignal(packet);
        if (classification.relevance !== 'NONE') {
            processed.push(Object.assign(Object.assign({}, packet), { metadata: Object.assign(Object.assign({}, packet.metadata), { _classification: classification }) }));
        }
        else {
            discardCount++;
        }
    }
    firebase_functions_1.logger.info('[SignalClassifier] Batch filter complete', {
        input: packets.length,
        processed: processed.length,
        discarded: discardCount
    });
    return processed;
}
//# sourceMappingURL=signal-classifier.js.map