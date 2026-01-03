"use strict";
/**
 * Precursor Signal Extraction Module
 *
 * Extracts precursor signals from OSINT packets using deterministic patterns
 * and optional LLM classification (bounded, for labeling only).
 *
 * INVARIANTS:
 * - Deterministic patterns run first
 * - LLM classification is OPTIONAL and bounded (labeling only)
 * - All signals include canonical source IDs
 * - Signals are mapped to relevant market classes
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractPrecursorSignals = extractPrecursorSignals;
exports.getSourceCredibility = getSourceCredibility;
exports.canonicalizeSourceId = canonicalizeSourceId;
exports.checkConfirmatoryPatterns = checkConfirmatoryPatterns;
exports.checkPrecursorPatterns = checkPrecursorPatterns;
exports.inferMarketClass = inferMarketClass;
const firebase_functions_1 = require("firebase-functions");
const types_1 = require("./types");
// ============================================================
// KNOWN SOURCE PATTERNS (for credibility scoring)
// ============================================================
const HIGH_CREDIBILITY_SOURCES = [
    'reuters', 'associated press', 'afp', 'bbc', 'cnn',
    'new york times', 'washington post', 'guardian',
    'isw', 'institute for the study of war',
    'pentagon', 'state department', 'ministry of defence',
    'white house', 'kremlin', 'nato', 'un', 'osce'
];
const MEDIUM_CREDIBILITY_SOURCES = [
    'kyiv independent', 'meduza', 'al jazeera', 'france 24', 'dw',
    'financial times', 'economist', 'politico', 'axios',
    'defense one', 'janes', 'war on the rocks'
];
const LOW_CREDIBILITY_SOURCES = [
    'telegram', 'twitter', 'x.com', 'reddit', 'unknown'
];
/**
 * Calculate credibility score for a source.
 */
function getSourceCredibility(source) {
    const s = source.toLowerCase();
    if (HIGH_CREDIBILITY_SOURCES.some(p => s.includes(p))) {
        return 0.9;
    }
    if (MEDIUM_CREDIBILITY_SOURCES.some(p => s.includes(p))) {
        return 0.7;
    }
    if (LOW_CREDIBILITY_SOURCES.some(p => s.includes(p))) {
        return 0.4;
    }
    // Unknown source
    return 0.3;
}
/**
 * Determine signal strength based on pattern match count and source credibility.
 */
function determineStrength(matchCount, avgCredibility) {
    if (matchCount >= 3 && avgCredibility >= 0.7) {
        return 'STRONG';
    }
    if (matchCount >= 2 || avgCredibility >= 0.6) {
        return 'MODERATE';
    }
    return 'WEAK';
}
/**
 * Get recency weight for a signal based on age.
 */
function getRecencyWeight(timestamp) {
    const ageHours = (Date.now() - timestamp) / (1000 * 60 * 60);
    const { RECENCY_WEIGHT } = types_1.SIGNAL_SCORING;
    if (ageHours <= RECENCY_WEIGHT.FRESH.maxHours) {
        return RECENCY_WEIGHT.FRESH.weight;
    }
    if (ageHours <= RECENCY_WEIGHT.RECENT.maxHours) {
        return RECENCY_WEIGHT.RECENT.weight;
    }
    if (ageHours <= RECENCY_WEIGHT.MODERATE.maxHours) {
        return RECENCY_WEIGHT.MODERATE.weight;
    }
    return RECENCY_WEIGHT.STALE.weight;
}
/**
 * Calculate signal score using deterministic formula.
 *
 * signalScore = strengthWeight * credibility * recencyWeight * directionSign
 */
function calculateSignalScore(signal) {
    const strengthWeight = types_1.SIGNAL_SCORING.STRENGTH_WEIGHT[signal.strength];
    const recencyWeight = getRecencyWeight(signal.timestamp);
    const directionSign = signal.direction === 'UP' ? 1 : -1;
    let score = strengthWeight * signal.credibility * recencyWeight * directionSign;
    // Apply NEGATIVE_EVIDENCE constraints
    if (signal.type === 'NEGATIVE_EVIDENCE') {
        // Cap negative evidence contribution
        const maxContribution = types_1.NEGATIVE_EVIDENCE_RULES.MAX_SCORE_CONTRIBUTION;
        score = Math.sign(score) * Math.min(Math.abs(score), maxContribution);
    }
    return score;
}
/**
 * Canonicalize source ID.
 */
function canonicalizeSourceId(source, packetId) {
    const base = source.toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '');
    if (packetId) {
        return `${base}:${packetId}`;
    }
    return base;
}
/**
 * Check text against confirmatory patterns for a market class.
 */
function checkConfirmatoryPatterns(text, marketClass) {
    const matches = [];
    const t = text.toLowerCase();
    // Check market-specific patterns
    const patterns = types_1.CONFIRMATORY_PATTERNS[marketClass] || [];
    for (const pattern of patterns) {
        if (t.includes(pattern)) {
            matches.push(pattern);
        }
    }
    // Check all patterns if market class is 'other'
    if (marketClass === 'other') {
        for (const [_cls, clsPatterns] of Object.entries(types_1.CONFIRMATORY_PATTERNS)) {
            for (const pattern of clsPatterns) {
                if (t.includes(pattern) && !matches.includes(pattern)) {
                    matches.push(pattern);
                }
            }
        }
    }
    return matches;
}
/**
 * Check text against precursor patterns for a market class.
 */
function checkPrecursorPatterns(text, marketClass, source, timestamp, url, packetId) {
    const matches = [];
    const t = text.toLowerCase();
    const credibility = getSourceCredibility(source);
    // Get patterns for this market class
    const classPatterns = types_1.PRECURSOR_PATTERNS[marketClass];
    if (!classPatterns) {
        // Fallback: check all patterns
        for (const [_cls, typePatterns] of Object.entries(types_1.PRECURSOR_PATTERNS)) {
            for (const [signalType, patterns] of Object.entries(typePatterns)) {
                for (const pattern of patterns) {
                    if (t.includes(pattern)) {
                        // Determine direction based on signal type and pattern
                        const direction = determineDirection(signalType, pattern);
                        matches.push({
                            type: signalType,
                            pattern,
                            direction,
                            text: text.substring(0, 200),
                            source,
                            credibility,
                            timestamp,
                            url,
                            packetId
                        });
                    }
                }
            }
        }
        return matches;
    }
    // Check market-class-specific patterns
    for (const [signalType, patterns] of Object.entries(classPatterns)) {
        for (const pattern of patterns) {
            if (t.includes(pattern)) {
                const direction = determineDirection(signalType, pattern);
                matches.push({
                    type: signalType,
                    pattern,
                    direction,
                    text: text.substring(0, 200),
                    source,
                    credibility,
                    timestamp,
                    url,
                    packetId
                });
            }
        }
    }
    return matches;
}
/**
 * Determine signal direction based on type and pattern.
 */
function determineDirection(type, pattern) {
    // NEGATIVE_EVIDENCE always indicates DOWN
    if (type === 'NEGATIVE_EVIDENCE') {
        return 'DOWN';
    }
    // Patterns that typically indicate DOWN direction
    const downPatterns = [
        'no ', 'stalled', 'failed', 'rejected', 'refused',
        'breakdown', 'collapsed', 'withdrew', 'cancelled',
        'de-escalation', 'reduced', 'lower', 'returned to barracks'
    ];
    for (const dp of downPatterns) {
        if (pattern.includes(dp)) {
            return 'DOWN';
        }
    }
    // Most precursor signals indicate UP (toward event happening)
    return 'UP';
}
// ============================================================
// SIGNAL AGGREGATION
// ============================================================
/**
 * Aggregate pattern matches into deduplicated signals.
 */
function aggregateMatches(matches) {
    // Group by type + direction
    const groups = new Map();
    for (const match of matches) {
        const key = `${match.type}:${match.direction}`;
        if (!groups.has(key)) {
            groups.set(key, []);
        }
        groups.get(key).push(match);
    }
    // Convert groups to signals
    const signals = [];
    for (const [key, groupMatches] of groups) {
        const [type, direction] = key.split(':');
        // Calculate average credibility
        const avgCredibility = groupMatches.reduce((sum, m) => sum + m.credibility, 0) / groupMatches.length;
        // Determine strength
        const strength = determineStrength(groupMatches.length, avgCredibility);
        // Get most recent timestamp
        const latestTimestamp = Math.max(...groupMatches.map(m => m.timestamp || 0));
        // Collect unique source IDs
        const sourceIds = [...new Set(groupMatches.map(m => canonicalizeSourceId(m.source, m.packetId)))];
        // Get best excerpt (from highest credibility source)
        const bestMatch = groupMatches.sort((a, b) => b.credibility - a.credibility)[0];
        signals.push({
            type,
            direction,
            strength,
            credibility: avgCredibility,
            timestamp: latestTimestamp,
            sourceIds,
            excerpt: bestMatch.text,
            url: bestMatch.url,
            rawPacketId: bestMatch.packetId,
            tags: [...new Set(groupMatches.map(m => m.pattern))]
        });
    }
    // Sort by credibility * strength weight
    const strengthWeight = {
        STRONG: 3,
        MODERATE: 2,
        WEAK: 1
    };
    signals.sort((a, b) => (b.credibility * strengthWeight[b.strength]) -
        (a.credibility * strengthWeight[a.strength]));
    return signals;
}
// ============================================================
// MAIN EXTRACTION FUNCTION
// ============================================================
/**
 * Extract precursor signals from OSINT packets.
 *
 * @param input - Extraction input with packets and market info
 * @returns ExtractionResult with signals and evidence tier candidate
 */
function extractPrecursorSignals(input) {
    var _a;
    const startTime = Date.now();
    const { region, marketId, marketQuestion, marketClass, packets } = input;
    // Determine effective market class
    const effectiveClass = marketClass || inferMarketClass(marketQuestion);
    firebase_functions_1.logger.info('[PrecursorExtractor] Starting extraction', {
        region,
        marketId,
        marketClass: effectiveClass,
        packetCount: packets.length
    });
    const allPrecursorMatches = [];
    const allConfirmatoryMatches = [];
    let patternsChecked = 0;
    // Filter packets by recency window
    const now = Date.now();
    const precursorCutoff = now - types_1.RECENCY_WINDOWS.PRECURSOR_HOURS * 60 * 60 * 1000;
    const confirmatoryCutoff = now - types_1.RECENCY_WINDOWS.CONFIRMATORY_HOURS * 60 * 60 * 1000;
    // Process each packet
    for (const packet of packets) {
        const text = packet.text || '';
        const source = packet.source || 'unknown';
        const timestamp = packet.timestamp || Date.now();
        const url = packet.url;
        const packetId = packet.id;
        // Check confirmatory patterns (only for recent packets)
        if (timestamp >= confirmatoryCutoff) {
            const confirmatoryMatches = checkConfirmatoryPatterns(text, effectiveClass);
            allConfirmatoryMatches.push(...confirmatoryMatches);
        }
        // Check precursor patterns (within precursor window)
        if (timestamp >= precursorCutoff) {
            const precursorMatches = checkPrecursorPatterns(text, effectiveClass, source, timestamp, url, packetId);
            allPrecursorMatches.push(...precursorMatches);
        }
        patternsChecked += (((_a = types_1.CONFIRMATORY_PATTERNS[effectiveClass]) === null || _a === void 0 ? void 0 : _a.length) || 0);
    }
    // Aggregate precursor matches into signals
    let signals = aggregateMatches(allPrecursorMatches);
    // Apply NEGATIVE_EVIDENCE constraints
    signals = signals.map(s => {
        if (s.type === 'NEGATIVE_EVIDENCE' && s.strength === 'STRONG') {
            // Demote to MODERATE per NEGATIVE_EVIDENCE_RULES
            return Object.assign(Object.assign({}, s), { strength: types_1.NEGATIVE_EVIDENCE_RULES.MAX_STRENGTH });
        }
        return s;
    });
    // Deduplicate confirmatory matches
    const uniqueConfirmatoryMatches = [...new Set(allConfirmatoryMatches)];
    // Calculate scoring statistics
    const scoring = calculateScoringStats(signals);
    // Determine evidence tier candidate with diversity checks
    let evidenceTierCandidate;
    if (uniqueConfirmatoryMatches.length >= types_1.SIGNAL_SCORING.CONFIRMATORY_COUNT_THRESHOLD) {
        evidenceTierCandidate = 'CONFIRMATORY';
    }
    else if (canQualifyForPrecursorOnly(signals, scoring)) {
        evidenceTierCandidate = 'PRECURSOR_ONLY';
    }
    else {
        evidenceTierCandidate = 'NONE';
    }
    const processingTimeMs = Date.now() - startTime;
    firebase_functions_1.logger.info('[PrecursorExtractor] Extraction complete', {
        marketId,
        evidenceTierCandidate,
        signalCount: signals.length,
        confirmatoryMatches: uniqueConfirmatoryMatches.length,
        scoring,
        processingTimeMs
    });
    return {
        signals,
        evidenceTierCandidate,
        confirmatoryMatches: uniqueConfirmatoryMatches,
        scoring,
        debug: {
            packetsAnalyzed: packets.length,
            patternsChecked,
            precursorMatches: allPrecursorMatches.length,
            confirmatoryMatches: uniqueConfirmatoryMatches.length,
            processingTimeMs
        }
    };
}
/**
 * Calculate scoring statistics for signals.
 */
function calculateScoringStats(signals) {
    if (signals.length === 0) {
        return {
            upScore: 0,
            downScore: 0,
            netScore: 0,
            avgCredibility: 0,
            distinctSources: 0,
            maxSingleSourceContribution: 0
        };
    }
    let upScore = 0;
    let downScore = 0;
    const sourceScores = new Map();
    let totalCredibility = 0;
    const allSources = new Set();
    for (const signal of signals) {
        const score = calculateSignalScore(signal);
        if (score > 0) {
            upScore += score;
        }
        else {
            downScore += Math.abs(score);
        }
        totalCredibility += signal.credibility;
        // Track per-source contribution
        for (const sourceId of signal.sourceIds) {
            allSources.add(sourceId);
            const currentScore = sourceScores.get(sourceId) || 0;
            sourceScores.set(sourceId, currentScore + Math.abs(score));
        }
    }
    const netScore = upScore - downScore;
    const avgCredibility = totalCredibility / signals.length;
    const distinctSources = allSources.size;
    // Calculate max single source contribution as percentage
    const totalAbsScore = upScore + downScore;
    let maxSingleSourceContribution = 0;
    if (totalAbsScore > 0) {
        for (const [, score] of sourceScores) {
            maxSingleSourceContribution = Math.max(maxSingleSourceContribution, score / totalAbsScore);
        }
    }
    return {
        upScore,
        downScore,
        netScore,
        avgCredibility,
        distinctSources,
        maxSingleSourceContribution
    };
}
/**
 * Check if signals qualify for PRECURSOR_ONLY tier.
 * Applies source diversity and quality requirements.
 */
function canQualifyForPrecursorOnly(signals, scoring) {
    // Import directly at top of file already handles SOURCE_DIVERSITY_RULES
    const SOURCE_DIVERSITY_RULES = {
        MAX_SINGLE_SOURCE_CONTRIBUTION: 0.40,
        MIN_DISTINCT_SOURCES: 2,
        HIGH_CREDIBILITY_EXCEPTION: 0.80,
        MIN_AVG_CREDIBILITY: 0.45,
        MIN_SIGNAL_COUNT: 2,
        MIN_NET_SCORE: 0.8
    };
    // Check minimum signal count
    if (signals.length < SOURCE_DIVERSITY_RULES.MIN_SIGNAL_COUNT) {
        return false;
    }
    // Check average credibility
    if (scoring.avgCredibility < SOURCE_DIVERSITY_RULES.MIN_AVG_CREDIBILITY) {
        return false;
    }
    // Check net score magnitude
    if (Math.abs(scoring.netScore) < SOURCE_DIVERSITY_RULES.MIN_NET_SCORE) {
        return false;
    }
    // Check source diversity (unless high-credibility exception)
    const hasHighCredibilitySource = signals.some(s => s.credibility >= SOURCE_DIVERSITY_RULES.HIGH_CREDIBILITY_EXCEPTION);
    if (!hasHighCredibilitySource && scoring.distinctSources < SOURCE_DIVERSITY_RULES.MIN_DISTINCT_SOURCES) {
        return false;
    }
    // Check max single source contribution
    if (scoring.maxSingleSourceContribution > SOURCE_DIVERSITY_RULES.MAX_SINGLE_SOURCE_CONTRIBUTION) {
        return false;
    }
    // Check NEGATIVE_EVIDENCE alone rule
    const nonNegativeSignals = signals.filter(s => s.type !== 'NEGATIVE_EVIDENCE');
    if (nonNegativeSignals.length === 0) {
        // NEGATIVE_EVIDENCE alone cannot produce PRECURSOR_ONLY
        return false;
    }
    return true;
}
/**
 * Infer market class from question text.
 */
function inferMarketClass(question) {
    const q = question.toLowerCase();
    if (q.includes('ceasefire') || q.includes('peace') || q.includes('truce') ||
        q.includes('armistice') || q.includes('negotiate')) {
        return 'ceasefire';
    }
    if (q.includes('attack') || q.includes('invade') || q.includes('strike') ||
        q.includes('military') || q.includes('war') || q.includes('troops')) {
        return 'military_escalation';
    }
    if (q.includes('president') || q.includes('leader') || q.includes('power') ||
        q.includes('resign') || q.includes('ousted') || q.includes('coup')) {
        return 'leadership_change';
    }
    if (q.includes('capture') || q.includes('control') || q.includes('territory') ||
        q.includes('annex') || q.includes('withdraw')) {
        return 'territorial_control';
    }
    if (q.includes('sanction')) {
        return 'sanctions';
    }
    if (q.includes('treaty') || q.includes('agreement') || q.includes('diplomatic')) {
        return 'diplomacy';
    }
    return 'other';
}
//# sourceMappingURL=extract-precursor-signals.js.map