"use strict";
/**
 * TELEGRAM SOURCE REGISTRY
 *
 * Tiered trust system with explicit bias labeling.
 * This is NOT about neutrality - it's about transparency.
 *
 * Tiers:
 *   1 = High-signal, reliable, bypass quarantine, weight 1.2-1.3
 *   2 = High-volume, bias flagged, bypass quarantine, weight 0.8-1.0
 *   3 = State/official signaling, bypass quarantine, weight 0.6-0.7
 *
 * Rules:
 *   - Tier 1 can anchor assessments
 *   - Tier 2 can support assessments (requires corroboration)
 *   - Tier 3 can inform claims only, never conclusions
 *
 * Weight caps in assessments:
 *   - Tier 1 max contribution: ~50%
 *   - Tier 2 max contribution: ~35%
 *   - Tier 3 max contribution: ~15%
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TELEGRAM_SOURCES = void 0;
exports.getTelegramSourceConfig = getTelegramSourceConfig;
exports.shouldBypassQuarantine = shouldBypassQuarantine;
exports.getSourceWeight = getSourceWeight;
exports.getSourceTier = getSourceTier;
exports.getBiasLabel = getBiasLabel;
exports.getSourcesByTier = getSourcesByTier;
exports.getTier1Sources = getTier1Sources;
exports.hasTier1Source = hasTier1Source;
exports.getBiasDistribution = getBiasDistribution;
exports.checkCrossBiasCorroboration = checkCrossBiasCorroboration;
exports.calculateWeightedScore = calculateWeightedScore;
exports.getAllChannelNames = getAllChannelNames;
exports.isRegisteredChannel = isRegisteredChannel;
exports.TELEGRAM_SOURCES = {
    // ==========================================
    // TIER 1 — High-Signal / Bypass Quarantine
    // Independent, investigative, OSINT, or institutional
    // Weight: 1.2-1.3
    // ==========================================
    'altainewsradio': {
        tier: 1,
        bias: 'independent',
        languages: ['en'],
        weight: 0.85,
        bypassQuarantine: true,
        description: 'Altai News Wire - Human-curated news articles from major wire services'
    },
    'astrapress': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Russian investigative journalism',
        bypassQuarantine: true,
        weight: 1.2
    },
    'kommersant': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Russian business/news publication',
        bypassQuarantine: true,
        weight: 1.2
    },
    'interfaxonline': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Interfax news agency',
        bypassQuarantine: true,
        weight: 1.2
    },
    'meduzalive': {
        tier: 1,
        bias: 'independent',
        languages: ['ru', 'en'],
        description: 'Independent Russian journalism (exiled)',
        bypassQuarantine: true,
        weight: 1.3
    },
    'rbc_news': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'RBC Russian business news',
        bypassQuarantine: true,
        weight: 1.2
    },
    'IranintlTV': {
        tier: 1,
        bias: 'western_public',
        languages: ['fa', 'en'],
        description: 'Iran International TV',
        bypassQuarantine: true,
        weight: 1.2
    },
    'DeepStateUA': {
        tier: 1,
        bias: 'ukrainian_official',
        languages: ['uk', 'en'],
        description: 'Ukrainian deep state map project',
        bypassQuarantine: true,
        weight: 1.2
    },
    'CITeam': {
        tier: 1,
        bias: 'independent_osint',
        languages: ['en', 'ru'],
        description: 'Conflict Intelligence Team - OSINT',
        bypassQuarantine: true,
        weight: 1.3
    },
    'ButusovPlus': {
        tier: 1,
        bias: 'ukrainian_official',
        languages: ['uk', 'ru'],
        description: 'Ukrainian military journalist Yuri Butusov',
        bypassQuarantine: true,
        weight: 1.2
    },
    'GeneralStaffZSU': {
        tier: 1,
        bias: 'ukrainian_official',
        languages: ['uk'],
        description: 'General Staff of Ukrainian Armed Forces',
        bypassQuarantine: true,
        weight: 1.2
    },
    'svobodnieslova': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Free speech focused journalism',
        bypassQuarantine: true,
        weight: 1.2
    },
    'istories_media': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'iStories investigative journalism',
        bypassQuarantine: true,
        weight: 1.3
    },
    'theinsider': {
        tier: 1,
        bias: 'independent',
        languages: ['ru', 'en'],
        description: 'The Insider investigative journalism',
        bypassQuarantine: true,
        weight: 1.3
    },
    'mediazzzona': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Mediazona independent media',
        bypassQuarantine: true,
        weight: 1.2
    },
    'novaya_europe': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Novaya Gazeta Europe',
        bypassQuarantine: true,
        weight: 1.3
    },
    'novaya_pishet': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Novaya Gazeta',
        bypassQuarantine: true,
        weight: 1.3
    },
    'moscowtimes_ru': {
        tier: 1,
        bias: 'independent',
        languages: ['ru', 'en'],
        description: 'Moscow Times',
        bypassQuarantine: true,
        weight: 1.2
    },
    'bbcrussian': {
        tier: 1,
        bias: 'western_public',
        languages: ['ru'],
        description: 'BBC Russian Service',
        bypassQuarantine: true,
        weight: 1.2
    },
    'dwglavnoe': {
        tier: 1,
        bias: 'western_public',
        languages: ['ru'],
        description: 'Deutsche Welle Russian',
        bypassQuarantine: true,
        weight: 1.2
    },
    'BILD_Russian': {
        tier: 1,
        bias: 'western_public',
        languages: ['ru'],
        description: 'BILD German tabloid - Russian',
        bypassQuarantine: true,
        weight: 1.1
    },
    'radiosvoboda': {
        tier: 1,
        bias: 'western_public',
        languages: ['uk', 'ru'],
        description: 'Radio Free Europe / Radio Liberty',
        bypassQuarantine: true,
        weight: 1.2
    },
    'tvrain': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'TV Rain / Dozhd (exiled)',
        bypassQuarantine: true,
        weight: 1.2
    },
    'mozhemobyasnit': {
        tier: 1,
        bias: 'independent',
        languages: ['ru'],
        description: 'Can Explain - fact-checking',
        bypassQuarantine: true,
        weight: 1.2
    },
    // ==========================================
    // TIER 2 — High-Volume / Bias-Flagged
    // Aggregators, milblogs, tabloid-style, rapid signal
    // Weight: 0.8-1.0
    // ==========================================
    'rybar': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'Russian military blogger - detailed maps',
        bypassQuarantine: true,
        weight: 1.0
    },
    'dva_majors': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'Two Majors - Russian military commentary',
        bypassQuarantine: true,
        weight: 0.9
    },
    'bbbreaking': {
        tier: 2,
        bias: 'aggregator',
        languages: ['en', 'ru'],
        description: 'Breaking news aggregator',
        bypassQuarantine: true,
        weight: 0.8
    },
    'ru2ch': {
        tier: 2,
        bias: 'aggregator',
        languages: ['ru'],
        description: 'Russian aggregator channel',
        bypassQuarantine: true,
        weight: 0.8
    },
    'ivan_utenkov13': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'Russian military blogger',
        bypassQuarantine: true,
        weight: 0.9
    },
    'milinfolive': {
        tier: 2,
        bias: 'aggregator',
        languages: ['ru'],
        description: 'Military info aggregator',
        bypassQuarantine: true,
        weight: 0.9
    },
    'readovkanews': {
        tier: 2,
        bias: 'nationalist',
        languages: ['ru'],
        description: 'Russian nationalist news',
        bypassQuarantine: true,
        weight: 0.8
    },
    'voin_dv': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'Far East warrior - Russian military',
        bypassQuarantine: true,
        weight: 0.9
    },
    'mash': {
        tier: 2,
        bias: 'tabloid',
        languages: ['ru'],
        description: 'High volume Russian tabloid',
        bypassQuarantine: true,
        weight: 0.8
    },
    'motopatriot78': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'Russian military blogger',
        bypassQuarantine: true,
        weight: 0.9
    },
    'oko_goro': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'Russian military observer',
        bypassQuarantine: true,
        weight: 0.9
    },
    'exilenova_plus': {
        tier: 2,
        bias: 'aggregator',
        languages: ['ru'],
        description: 'Exile Nova Plus aggregator',
        bypassQuarantine: true,
        weight: 0.8
    },
    'supernova_plus': {
        tier: 2,
        bias: 'aggregator',
        languages: ['ru'],
        description: 'Supernova Plus aggregator',
        bypassQuarantine: true,
        weight: 0.8
    },
    'Ateobreaking': {
        tier: 2,
        bias: 'aggregator',
        languages: ['ru', 'en'],
        description: 'Breaking news aggregator',
        bypassQuarantine: true,
        weight: 0.8
    },
    'bazabazon': {
        tier: 2,
        bias: 'tabloid',
        languages: ['ru'],
        description: 'Baza investigative/tabloid',
        bypassQuarantine: true,
        weight: 0.9
    },
    'sotaproject': {
        tier: 2,
        bias: 'independent',
        languages: ['ru'],
        description: 'SOTA Project - protest coverage',
        bypassQuarantine: true,
        weight: 1.0
    },
    'ostorozhno_moskva': {
        tier: 2,
        bias: 'independent',
        languages: ['ru'],
        description: 'Careful Moscow - local news',
        bypassQuarantine: true,
        weight: 0.9
    },
    'kontext_channel': {
        tier: 2,
        bias: 'aggregator',
        languages: ['ru'],
        description: 'Context channel aggregator',
        bypassQuarantine: true,
        weight: 0.8
    },
    'wargonzo': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'WarGonzo - Russian war correspondent',
        bypassQuarantine: true,
        weight: 0.9
    },
    'voenacher': {
        tier: 2,
        bias: 'russian_milblog',
        languages: ['ru'],
        description: 'Voenacher - Russian military channel',
        bypassQuarantine: true,
        weight: 0.9
    },
    // ==========================================
    // TIER 3 — Official / State Signaling
    // NOT "bad" but sandboxed - used to track narrative + claims
    // Weight: 0.6-0.7
    // ==========================================
    'tass_agency': {
        tier: 3,
        bias: 'state_media',
        languages: ['ru', 'en'],
        description: 'TASS Russian state news agency',
        bypassQuarantine: true,
        weight: 0.7
    },
    'mod_russia': {
        tier: 3,
        bias: 'russian_official',
        languages: ['ru'],
        description: 'Russian Ministry of Defense',
        bypassQuarantine: true,
        weight: 0.6
    }
};
// ==========================================
// HELPER FUNCTIONS
// ==========================================
/**
 * Get source config by channel name (handles variations)
 */
function getTelegramSourceConfig(channelName) {
    if (!channelName)
        return null;
    // Normalize the input
    const normalized = normalizeTelegramChannelName(channelName);
    // Direct match
    if (exports.TELEGRAM_SOURCES[normalized]) {
        return exports.TELEGRAM_SOURCES[normalized];
    }
    // Try case-insensitive match
    const lower = normalized.toLowerCase();
    for (const [key, config] of Object.entries(exports.TELEGRAM_SOURCES)) {
        if (key.toLowerCase() === lower) {
            return config;
        }
    }
    return null;
}
/**
 * Normalize channel name (strips prefixes, whitespace)
 */
function normalizeTelegramChannelName(name) {
    return name
        .replace(/^Telegram:\s*/i, '')
        .replace(/^@/, '')
        .trim();
}
/**
 * Check if a channel should bypass quarantine
 */
function shouldBypassQuarantine(channelName) {
    var _a;
    const config = getTelegramSourceConfig(channelName);
    return (_a = config === null || config === void 0 ? void 0 : config.bypassQuarantine) !== null && _a !== void 0 ? _a : false;
}
/**
 * Get evidence weight for a source
 */
function getSourceWeight(channelName) {
    var _a;
    const config = getTelegramSourceConfig(channelName);
    return (_a = config === null || config === void 0 ? void 0 : config.weight) !== null && _a !== void 0 ? _a : 0.5; // Unknown sources get low weight
}
/**
 * Get source tier
 */
function getSourceTier(channelName) {
    var _a;
    const config = getTelegramSourceConfig(channelName);
    return (_a = config === null || config === void 0 ? void 0 : config.tier) !== null && _a !== void 0 ? _a : null;
}
/**
 * Get bias label for display
 */
function getBiasLabel(channelName) {
    const config = getTelegramSourceConfig(channelName);
    if (!config)
        return null;
    const biasLabels = {
        'independent': 'Independent',
        'independent_osint': 'Independent OSINT',
        'western_public': 'Western Public Media',
        'russian_milblog': 'Russian Military Blogger',
        'ukrainian_official': 'Ukrainian Official',
        'russian_official': 'Russian Official',
        'state_media': 'State Media',
        'nationalist': 'Nationalist',
        'aggregator': 'Aggregator',
        'tabloid': 'Tabloid',
        'unknown': 'Unknown'
    };
    return biasLabels[config.bias];
}
/**
 * Get all sources by tier
 */
function getSourcesByTier(tier) {
    return Object.entries(exports.TELEGRAM_SOURCES)
        .filter(([_, config]) => config.tier === tier)
        .map(([name, _]) => name);
}
/**
 * Get tier 1 sources (for assessment anchoring)
 */
function getTier1Sources() {
    return getSourcesByTier(1);
}
/**
 * Check if sources include at least one Tier 1
 */
function hasTier1Source(sources) {
    return sources.some(source => getSourceTier(source) === 1);
}
/**
 * Get bias distribution from a list of sources
 */
function getBiasDistribution(sources) {
    const distribution = {};
    for (const source of sources) {
        const config = getTelegramSourceConfig(source);
        if (config) {
            distribution[config.bias] = (distribution[config.bias] || 0) + 1;
        }
    }
    return distribution;
}
/**
 * Check if claim is corroborated across bias lines
 * (e.g., both Rybar AND DeepStateUA report same thing)
 */
function checkCrossBiasCorroboration(sources) {
    const biases = new Set();
    for (const source of sources) {
        const config = getTelegramSourceConfig(source);
        if (config) {
            biases.add(config.bias);
        }
    }
    // Group biases into camps
    const hasRussianPro = biases.has('russian_milblog') || biases.has('state_media') ||
        biases.has('nationalist') || biases.has('russian_official');
    const hasUkrainian = biases.has('ukrainian_official');
    const hasIndependent = biases.has('independent') || biases.has('independent_osint');
    const hasWestern = biases.has('western_public');
    const opposingPairs = [];
    if (hasRussianPro && hasUkrainian)
        opposingPairs.push('Russian + Ukrainian');
    if (hasRussianPro && hasWestern)
        opposingPairs.push('Russian + Western');
    if (hasIndependent && hasRussianPro)
        opposingPairs.push('Independent + Pro-Russian');
    if (hasIndependent && hasUkrainian)
        opposingPairs.push('Independent + Ukrainian');
    // Count distinct bias groups
    let biasGroups = 0;
    if (hasRussianPro)
        biasGroups++;
    if (hasUkrainian)
        biasGroups++;
    if (hasIndependent)
        biasGroups++;
    if (hasWestern)
        biasGroups++;
    return {
        corroborated: opposingPairs.length > 0 || biasGroups >= 2,
        opposingBiases: opposingPairs,
        biasGroups
    };
}
/**
 * Calculate weighted evidence score from sources
 * Respects tier contribution caps
 */
function calculateWeightedScore(sources) {
    const TIER_CAPS = { 1: 0.50, 2: 0.35, 3: 0.15 };
    const tierTotals = { 1: 0, 2: 0, 3: 0 };
    let totalWeight = 0;
    for (const source of sources) {
        const config = getTelegramSourceConfig(source);
        if (config) {
            tierTotals[config.tier] += config.weight;
            totalWeight += config.weight;
        }
    }
    // Apply caps
    let cappedScore = 0;
    for (const tier of [1, 2, 3]) {
        const contribution = totalWeight > 0 ? tierTotals[tier] / totalWeight : 0;
        const cappedContribution = Math.min(contribution, TIER_CAPS[tier]);
        cappedScore += cappedContribution * tierTotals[tier];
    }
    return {
        totalWeight,
        tierContributions: {
            1: tierTotals[1],
            2: tierTotals[2],
            3: tierTotals[3]
        },
        cappedScore
    };
}
/**
 * Get all registered channel names
 */
function getAllChannelNames() {
    return Object.keys(exports.TELEGRAM_SOURCES);
}
/**
 * Check if a channel is registered
 */
function isRegisteredChannel(channelName) {
    return getTelegramSourceConfig(channelName) !== null;
}
//# sourceMappingURL=telegram-sources.js.map