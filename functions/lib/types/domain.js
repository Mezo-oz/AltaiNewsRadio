"use strict";
/**
 * Core Type Definitions for AIE Intelligence System
 *
 * This file defines all the data structures used across the platform.
 * Import these types in any module to ensure type safety.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_ENSEMBLE_WEIGHTS = exports.COUNTRY_REGION_MAP = exports.EMERGING_CONFLICT_KEYWORDS = exports.REGIONS = void 0;
exports.isFirebaseTimestamp = isFirebaseTimestamp;
exports.toMillis = toMillis;
exports.REGIONS = [
    'ukraine', 'israel', 'iran', 'gaza', 'china',
    'syria', 'yemen', 'korea', 'venezuela', 'middle_east',
    'india_pakistan', 'thailand_cambodia', 'south_korea', 'global', 'emerging'
];
// Keywords that indicate breaking/emerging conflicts
exports.EMERGING_CONFLICT_KEYWORDS = [
    'coup', 'military takeover', 'martial law', 'state of emergency',
    'civil war', 'armed conflict', 'insurgency', 'rebellion',
    'invasion', 'border clash', 'military intervention',
    'ethnic violence', 'genocide', 'massacre', 'ethnic cleansing',
    'terrorist attack', 'bombing', 'mass shooting'
];
// Country/region mapping for auto-detection
exports.COUNTRY_REGION_MAP = {
    // Africa
    'benin': 'benin', 'niger': 'niger', 'mali': 'mali', 'burkina faso': 'burkina_faso',
    'sudan': 'sudan', 'ethiopia': 'ethiopia', 'somalia': 'somalia', 'libya': 'libya',
    'chad': 'chad', 'nigeria': 'nigeria', 'drc': 'drc', 'congo': 'drc',
    'cameroon': 'cameroon', 'central african republic': 'car', 'mozambique': 'mozambique',
    // Asia
    'myanmar': 'myanmar', 'burma': 'myanmar', 'bangladesh': 'bangladesh',
    'afghanistan': 'afghanistan', 'pakistan': 'pakistan', 'kashmir': 'india_pakistan',
    'philippines': 'philippines', 'indonesia': 'indonesia', 'thailand': 'thailand',
    // Americas
    'mexico': 'mexico', 'colombia': 'colombia', 'haiti': 'haiti', 'ecuador': 'ecuador',
    'peru': 'peru', 'brazil': 'brazil', 'nicaragua': 'nicaragua', 'guatemala': 'guatemala',
    // Europe
    'georgia': 'georgia', 'armenia': 'armenia', 'azerbaijan': 'azerbaijan',
    'moldova': 'moldova', 'transnistria': 'moldova', 'serbia': 'balkans', 'kosovo': 'balkans',
    'bosnia': 'balkans', 'belarus': 'belarus'
};
exports.DEFAULT_ENSEMBLE_WEIGHTS = {
    llm_gpt4mini: 0.20,
    llm_deepseek: 0.15,
    llm_haiku: 0.15,
    bayesian_base: 0.15,
    market_momentum: 0.10,
    osint_signals: 0.15,
    crowd_wisdom: 0.10
};
function isFirebaseTimestamp(value) {
    return (typeof value === 'object' &&
        value !== null &&
        'seconds' in value &&
        'nanoseconds' in value);
}
function toMillis(timestamp) {
    if (isFirebaseTimestamp(timestamp)) {
        return timestamp.seconds * 1000 + timestamp.nanoseconds / 1000000;
    }
    return timestamp;
}
//# sourceMappingURL=domain.js.map