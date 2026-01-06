"use strict";
/**
 * MARKET DETECTION & UTILITIES
 *
 * Market type inference, actor detection, and Firebase-safe utilities.
 *
 * @version 4.4
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.inferMarketType = inferMarketType;
exports.extractPrimaryActor = extractPrimaryActor;
exports.inferActorFromRegion = inferActorFromRegion;
exports.scrubNonFiniteNumbers = scrubNonFiniteNumbers;
const archetypes_1 = require("./archetypes");
// ═══════════════════════════════════════════════════════════════════════════════
// MARKET TYPE INFERENCE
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
// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR DETECTION
// ═══════════════════════════════════════════════════════════════════════════════
function extractPrimaryActor(question, region) {
    const actorPatterns = Object.keys(archetypes_1.ACTOR_ARCHETYPE_MAP);
    const q = question.toLowerCase();
    for (const actor of actorPatterns) {
        if (q.includes(actor.toLowerCase())) {
            return actor;
        }
    }
    return null;
}
const REGION_ACTOR_MAP = {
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
    return REGION_ACTOR_MAP[region.toLowerCase()] || null;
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
//# sourceMappingURL=market-utils.js.map