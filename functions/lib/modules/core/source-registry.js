"use strict";
/**
 * SOURCE REGISTRY - SINGLE SOURCE OF TRUTH
 *
 * Canonical registry for all OSINT sources.
 * Tier, display name, language, and metadata in one place.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SOURCE_REGISTRY = exports.SOURCE_TIER_DESCRIPTIONS = void 0;
exports.getSource = getSource;
exports.getSourceTier = getSourceTier;
exports.getSourceDisplayName = getSourceDisplayName;
exports.getSourcesByTier = getSourcesByTier;
exports.getSourcesByCountry = getSourcesByCountry;
exports.getActiveSources = getActiveSources;
exports.getTierWeight = getTierWeight;
exports.SOURCE_TIER_DESCRIPTIONS = {
    1: 'Primary Independent',
    2: 'Military/Regional Bloggers',
    3: 'State Media'
};
// ═══════════════════════════════════════════════════════════════════════════════
// REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════
exports.SOURCE_REGISTRY = {
    // ═══════════════════════════ TIER 1: PRIMARY INDEPENDENT ═══════════════════════════
    meduzalive: {
        id: 'meduzalive',
        displayName: 'Meduza',
        tier: 1,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'medaborman',
        active: true,
        notes: 'Independent Russian outlet (Latvia-based)'
    },
    kommersant: {
        id: 'kommersant',
        displayName: 'Kommersant',
        tier: 1,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'kommersant',
        active: true
    },
    rbc_news: {
        id: 'rbc_news',
        displayName: 'RBC',
        tier: 1,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'raborman',
        active: true
    },
    theins_ru: {
        id: 'theins_ru',
        displayName: 'The Insider',
        tier: 1,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'the_ins_ru',
        active: true,
        notes: 'Investigative journalism'
    },
    tvrain: {
        id: 'tvrain',
        displayName: 'TV Rain',
        tier: 1,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'tvrain',
        active: true
    },
    bbcrussian: {
        id: 'bbcrussian',
        displayName: 'BBC Russian',
        tier: 1,
        language: 'ru',
        country: 'international',
        type: 'telegram',
        telegramUsername: 'bbcrussian',
        active: true
    },
    // ═══════════════════════════ TIER 2: MILITARY/REGIONAL BLOGGERS ═══════════════════════════
    rybar: {
        id: 'rybar',
        displayName: 'Rybar',
        tier: 2,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'ryaborman',
        active: true,
        notes: 'Pro-Russian military blogger'
    },
    dva_majors: {
        id: 'dva_majors',
        displayName: 'Two Majors',
        tier: 2,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'dva_majors',
        active: true,
        notes: 'Pro-Russian military commentary'
    },
    DeepStateUA: {
        id: 'DeepStateUA',
        displayName: 'DeepState',
        tier: 2,
        language: 'uk',
        country: 'ukraine',
        type: 'telegram',
        telegramUsername: 'DeepStateUA',
        active: true,
        notes: 'Ukrainian OSINT/mapping project'
    },
    legloklast_legal: {
        id: 'legloklast_legal',
        displayName: 'Legitimny',
        tier: 2,
        language: 'uk',
        country: 'ukraine',
        type: 'telegram',
        telegramUsername: 'legitimniy',
        active: true
    },
    // ═══════════════════════════ TIER 3: STATE MEDIA ═══════════════════════════
    tass_agency: {
        id: 'tass_agency',
        displayName: 'TASS',
        tier: 3,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'taborman',
        active: true,
        notes: 'Russian state news agency'
    },
    ria_novosti: {
        id: 'ria_novosti',
        displayName: 'RIA Novosti',
        tier: 3,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'riaborman',
        active: true,
        notes: 'Russian state media'
    },
    rt_russian: {
        id: 'rt_russian',
        displayName: 'RT Russian',
        tier: 3,
        language: 'ru',
        country: 'russia',
        type: 'telegram',
        telegramUsername: 'rt_russian',
        active: true
    },
    ukrinform: {
        id: 'ukrinform',
        displayName: 'Ukrinform',
        tier: 3,
        language: 'uk',
        country: 'ukraine',
        type: 'telegram',
        telegramUsername: 'ukrinform_news',
        active: true,
        notes: 'Ukrainian state news agency'
    }
};
// ═══════════════════════════════════════════════════════════════════════════════
// LOOKUP FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
function getSource(sourceId) {
    return exports.SOURCE_REGISTRY[sourceId] || null;
}
function getSourceTier(sourceId) {
    var _a, _b;
    return (_b = (_a = exports.SOURCE_REGISTRY[sourceId]) === null || _a === void 0 ? void 0 : _a.tier) !== null && _b !== void 0 ? _b : 2;
}
function getSourceDisplayName(sourceId) {
    var _a, _b;
    return (_b = (_a = exports.SOURCE_REGISTRY[sourceId]) === null || _a === void 0 ? void 0 : _a.displayName) !== null && _b !== void 0 ? _b : sourceId;
}
function getSourcesByTier(tier) {
    return Object.values(exports.SOURCE_REGISTRY).filter(s => s.tier === tier && s.active);
}
function getSourcesByCountry(country) {
    return Object.values(exports.SOURCE_REGISTRY).filter(s => s.country === country && s.active);
}
function getActiveSources() {
    return Object.values(exports.SOURCE_REGISTRY).filter(s => s.active);
}
function getTierWeight(tier) {
    const weights = { 1: 1.0, 2: 0.7, 3: 0.4 };
    return weights[tier];
}
//# sourceMappingURL=source-registry.js.map