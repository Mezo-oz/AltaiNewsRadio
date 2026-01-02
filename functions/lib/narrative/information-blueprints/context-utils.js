"use strict";
/**
 * INFORMATION BLUEPRINTS - CONTEXT UTILITIES
 *
 * Helper functions for inferring context from region.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.inferConflict = inferConflict;
exports.inferCountry = inferCountry;
exports.inferActors = inferActors;
// ═══════════════════════════════════════════════════════════════════════════════
// CONFLICT INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Infer conflict name from region
 */
function inferConflict(region) {
    const conflictMap = {
        'ukraine': 'Ukraine Russia',
        'russia': 'Ukraine Russia',
        'gaza': 'Israel Gaza',
        'israel': 'Israel Gaza',
        'taiwan': 'Taiwan China',
        'china': 'Taiwan China',
        'iran': 'Iran',
        'yemen': 'Yemen Houthis',
        'venezuela': 'Venezuela',
        'indiapak': 'India Pakistan'
    };
    return conflictMap[region.toLowerCase()] || region;
}
// ═══════════════════════════════════════════════════════════════════════════════
// COUNTRY INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Infer primary country from region
 */
function inferCountry(region) {
    const countryMap = {
        'ukraine': 'Ukraine',
        'russia': 'Russia',
        'gaza': 'Israel',
        'israel': 'Israel',
        'taiwan': 'Taiwan',
        'china': 'China',
        'iran': 'Iran',
        'yemen': 'Yemen',
        'venezuela': 'Venezuela',
        'indiapak': 'India'
    };
    return countryMap[region.toLowerCase()] || region;
}
// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Infer key actors from region
 */
function inferActors(region) {
    const actorMap = {
        'ukraine': ['Zelensky', 'Putin', 'Biden'],
        'russia': ['Putin', 'Zelensky', 'Biden'],
        'gaza': ['Netanyahu', 'Hamas', 'Biden'],
        'israel': ['Netanyahu', 'Hamas', 'Biden'],
        'taiwan': ['Xi Jinping', 'Taiwan', 'Biden'],
        'china': ['Xi Jinping', 'Taiwan', 'Biden'],
        'iran': ['Khamenei', 'Raisi', 'Biden'],
        'yemen': ['Houthis', 'Saudi Arabia'],
        'venezuela': ['Maduro', 'Guaido']
    };
    return actorMap[region.toLowerCase()] || [];
}
//# sourceMappingURL=context-utils.js.map