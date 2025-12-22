"use strict";
/**
 * RELEVANCE GATE
 *
 * Cheap, deterministic relevance filtering.
 *
 * This is a HARD GATE:
 * - If isRelevant === false, content is excluded from reasoning
 * - No LLM calls - pure keyword/pattern matching
 * - Must be fast (runs on every ingested packet)
 *
 * Rules:
 * 1. Check for domain keywords (military, geopolitical, etc.)
 * 2. Check for region mentions
 * 3. Apply source-based adjustments
 * 4. Return deterministic result
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeRelevance = computeRelevance;
exports.hasAnyDomainRelevance = hasAnyDomainRelevance;
exports.getMatchedKeywords = getMatchedKeywords;
exports.addRegionKeywords = addRegionKeywords;
const types_1 = require("./types");
// ============================================================
// KEYWORD DICTIONARIES
// ============================================================
/**
 * Military and conflict keywords.
 */
const MILITARY_KEYWORDS = new Set([
    // Combat
    'strike', 'attack', 'assault', 'offensive', 'defensive', 'counteroffensive',
    'shelling', 'bombardment', 'missile', 'rocket', 'drone', 'artillery',
    'explosion', 'blast', 'casualties', 'killed', 'wounded', 'dead',
    'combat', 'fighting', 'battle', 'clash', 'firefight', 'skirmish',
    // Forces
    'military', 'army', 'troops', 'soldiers', 'forces', 'brigade', 'battalion',
    'regiment', 'division', 'infantry', 'armor', 'armored', 'tank', 'tanks',
    'navy', 'naval', 'fleet', 'warship', 'submarine', 'aircraft', 'fighter',
    'bomber', 'helicopter', 'airforce', 'air force', 'special forces',
    // Operations
    'operation', 'deployment', 'reinforcement', 'retreat', 'advance',
    'encirclement', 'siege', 'occupation', 'liberation', 'capture',
    'territorial', 'frontline', 'front line', 'salient', 'bridgehead',
    // Equipment
    'ammunition', 'munitions', 'weapons', 'arms', 'himars', 'patriot',
    'javelin', 'stinger', 'leopard', 'abrams', 'challenger', 'bradley',
    'f-16', 'f16', 'atacms', 'storm shadow', 'scalp', 'cruise missile',
    'ballistic', 'icbm', 'nuclear', 'chemical', 'biological',
    // Defense
    'air defense', 'anti-aircraft', 'radar', 'surveillance', 'reconnaissance',
    'intelligence', 'cyber', 'electronic warfare', 'jamming',
]);
/**
 * Geopolitical and diplomatic keywords.
 */
const GEOPOLITICAL_KEYWORDS = new Set([
    // Diplomacy
    'sanctions', 'embargo', 'treaty', 'agreement', 'negotiation', 'talks',
    'summit', 'diplomatic', 'diplomacy', 'foreign minister', 'ambassador',
    'envoy', 'delegation', 'bilateral', 'multilateral', 'alliance',
    // Politics
    'president', 'prime minister', 'minister', 'government', 'parliament',
    'congress', 'senate', 'policy', 'legislation', 'decree', 'order',
    'election', 'referendum', 'vote', 'political', 'regime', 'opposition',
    // International
    'nato', 'european union', 'eu', 'un', 'united nations', 'security council',
    'g7', 'g20', 'imf', 'world bank', 'iaea', 'osce', 'african union',
    // Economics
    'oil', 'gas', 'pipeline', 'energy', 'export', 'import', 'trade',
    'economic', 'currency', 'ruble', 'yuan', 'dollar', 'swift',
    // Humanitarian
    'humanitarian', 'refugee', 'displaced', 'evacuation', 'corridor',
    'aid', 'assistance', 'crisis', 'emergency',
]);
/**
 * Region-specific keywords (must mention to be relevant).
 */
const REGION_KEYWORDS = {
    ukraine: new Set([
        'ukraine', 'ukrainian', 'kyiv', 'kiev', 'kharkiv', 'odesa', 'odessa',
        'zaporizhzhia', 'kherson', 'mariupol', 'bakhmut', 'donetsk', 'luhansk',
        'donbas', 'crimea', 'sevastopol', 'dnipro', 'lviv', 'zelenskyy', 'zelensky',
        'azov', 'wagner', 'prigozhin', 'putin', 'kremlin', 'russia', 'russian',
        'moscow', 'minsk', 'belarus', 'belarusian', 'black sea',
    ]),
    taiwan: new Set([
        'taiwan', 'taiwanese', 'taipei', 'china', 'chinese', 'beijing', 'prc',
        'roc', 'strait', 'xi jinping', 'tsai', 'pla', 'peoples liberation army',
        'one china', 'reunification', 'independence', 'cross-strait',
    ]),
    'middle-east': new Set([
        'israel', 'israeli', 'palestine', 'palestinian', 'gaza', 'hamas',
        'hezbollah', 'iran', 'iranian', 'tehran', 'saudi', 'arabia', 'yemen',
        'houthi', 'syria', 'syrian', 'iraq', 'iraqi', 'lebanon', 'lebanese',
        'jordan', 'egypt', 'idf', 'netanyahu', 'ayatollah', 'khamenei',
        'west bank', 'tel aviv', 'jerusalem', 'red sea', 'strait of hormuz',
    ]),
    korea: new Set([
        'north korea', 'dprk', 'south korea', 'rok', 'pyongyang', 'seoul',
        'kim jong un', 'korean', 'dmz', 'demilitarized', '38th parallel',
        'ballistic', 'icbm', 'nuclear test',
    ]),
    global: new Set([
    // Empty - global region doesn't require specific keywords
    ]),
};
/**
 * Noise keywords that reduce relevance.
 */
const NOISE_KEYWORDS = new Set([
    'subscribe', 'follow', 'like', 'share', 'retweet', 'click here',
    'buy now', 'sale', 'discount', 'promo', 'giveaway', 'contest',
    'horoscope', 'zodiac', 'celebrity', 'entertainment', 'sports score',
    'recipe', 'weather forecast', 'stock price', 'crypto',
]);
// ============================================================
// RELEVANCE COMPUTATION
// ============================================================
/**
 * Check if text contains any keywords from a set.
 */
function containsKeywords(text, keywords) {
    const lowerText = text.toLowerCase();
    const matched = [];
    for (const keyword of keywords) {
        // Word boundary check for multi-word keywords
        if (keyword.includes(' ')) {
            if (lowerText.includes(keyword)) {
                matched.push(keyword);
            }
        }
        else {
            // Single word - use word boundary regex
            const regex = new RegExp(`\\b${keyword}\\b`, 'i');
            if (regex.test(lowerText)) {
                matched.push(keyword);
            }
        }
    }
    return matched;
}
/**
 * Count keyword matches with diminishing returns.
 */
function scoreKeywordMatches(matches) {
    if (matches.length === 0)
        return 0;
    // First few matches count more, diminishing returns after
    // 1 match = 0.3, 2 = 0.5, 3 = 0.65, 5 = 0.8, 10+ = ~0.95
    return 1 - Math.exp(-matches.length * 0.3);
}
/**
 * Get region-specific keywords for context.
 */
function getRegionKeywords(region) {
    if (!region)
        return new Set();
    const normalized = region.toLowerCase().replace(/[_\s]+/g, '-');
    return REGION_KEYWORDS[normalized] || new Set();
}
/**
 * Compute relevance for content.
 *
 * This is the HARD GATE. Must be:
 * - Deterministic (same input → same output)
 * - Fast (no LLM calls)
 * - Auditable (factors recorded)
 */
function computeRelevance(context) {
    const { text, source, region } = context;
    const factors = [];
    let score = 0;
    // Normalize text for matching
    const normalizedText = text.toLowerCase();
    // 1. Check for noise keywords (early exit if too noisy)
    const noiseMatches = containsKeywords(text, NOISE_KEYWORDS);
    if (noiseMatches.length > 3) {
        return {
            isRelevant: false,
            score: 0,
            reason: 'Excessive noise keywords detected',
            factors: [`noise_matches: ${noiseMatches.join(', ')}`],
        };
    }
    // 2. Check military keywords
    const militaryMatches = containsKeywords(text, MILITARY_KEYWORDS);
    if (militaryMatches.length > 0) {
        const militaryScore = scoreKeywordMatches(militaryMatches);
        score += militaryScore * 0.5; // Up to 0.5 from military
        factors.push(`military_keywords: ${militaryMatches.length} (${militaryMatches.slice(0, 5).join(', ')})`);
    }
    // 3. Check geopolitical keywords
    const geoMatches = containsKeywords(text, GEOPOLITICAL_KEYWORDS);
    if (geoMatches.length > 0) {
        const geoScore = scoreKeywordMatches(geoMatches);
        score += geoScore * 0.3; // Up to 0.3 from geopolitical
        factors.push(`geopolitical_keywords: ${geoMatches.length} (${geoMatches.slice(0, 5).join(', ')})`);
    }
    // 4. Check region-specific keywords
    const regionKeywords = getRegionKeywords(region);
    if (regionKeywords.size > 0) {
        const regionMatches = containsKeywords(text, regionKeywords);
        if (regionMatches.length > 0) {
            const regionScore = scoreKeywordMatches(regionMatches);
            score += regionScore * 0.3; // Up to 0.3 from region
            factors.push(`region_keywords: ${regionMatches.length} (${regionMatches.slice(0, 5).join(', ')})`);
        }
        else {
            // Region specified but no region keywords found - penalty
            score *= 0.5;
            factors.push('region_mismatch: no region keywords found');
        }
    }
    // 5. Source tier adjustment
    const sourceTier = context.sourceTier || 2;
    if (sourceTier === 1) {
        score *= 1.2; // Boost for tier 1
        factors.push('source_tier_boost: tier1 (+20%)');
    }
    else if (sourceTier === 3) {
        score *= 0.8; // Penalty for tier 3
        factors.push('source_tier_penalty: tier3 (-20%)');
    }
    // 6. Trusted sources get minimum floor
    const trustedSources = ['isw', 'reuters', 'ap', 'bbc', 'afp', 'dw'];
    if (trustedSources.some(s => source.toLowerCase().includes(s))) {
        if (score < 0.4 && (militaryMatches.length > 0 || geoMatches.length > 0)) {
            score = Math.max(score, 0.4);
            factors.push('trusted_source_floor: 0.4');
        }
    }
    // 7. Clamp score to [0, 1]
    score = Math.max(0, Math.min(1, score));
    // 8. Apply threshold
    const isRelevant = score >= types_1.RELEVANCE_THRESHOLD;
    // Build reason
    let reason;
    if (!isRelevant) {
        if (militaryMatches.length === 0 && geoMatches.length === 0) {
            reason = 'No domain-relevant keywords found';
        }
        else {
            reason = `Relevance score ${score.toFixed(2)} below threshold ${types_1.RELEVANCE_THRESHOLD}`;
        }
    }
    else {
        reason = `Relevant: score ${score.toFixed(2)}`;
    }
    return {
        isRelevant,
        score,
        reason,
        factors,
    };
}
// ============================================================
// HELPERS
// ============================================================
/**
 * Quick check if text has any domain relevance (for filtering).
 */
function hasAnyDomainRelevance(text) {
    const militaryMatches = containsKeywords(text, MILITARY_KEYWORDS);
    const geoMatches = containsKeywords(text, GEOPOLITICAL_KEYWORDS);
    return militaryMatches.length > 0 || geoMatches.length > 0;
}
/**
 * Get all matched keywords for debugging.
 */
function getMatchedKeywords(text) {
    return {
        military: containsKeywords(text, MILITARY_KEYWORDS),
        geopolitical: containsKeywords(text, GEOPOLITICAL_KEYWORDS),
        noise: containsKeywords(text, NOISE_KEYWORDS),
    };
}
/**
 * Add custom keywords to a category (for region-specific expansion).
 */
function addRegionKeywords(region, keywords) {
    const normalized = region.toLowerCase().replace(/[_\s]+/g, '-');
    if (!REGION_KEYWORDS[normalized]) {
        REGION_KEYWORDS[normalized] = new Set();
    }
    for (const kw of keywords) {
        REGION_KEYWORDS[normalized].add(kw.toLowerCase());
    }
}
//# sourceMappingURL=relevance.js.map