"use strict";
// unified-ingestion/core/constants.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.REGION_KEYWORDS = exports.CIRCUIT_BREAKER_CONFIG = exports.QUARANTINE_THRESHOLDS = exports.MIN_CONTENT_RATIO = exports.MIN_WORD_COUNT = exports.COVERAGE_THRESHOLD = void 0;
exports.detectRegions = detectRegions;
// ============================================================
// INGESTION THRESHOLDS
// ============================================================
exports.COVERAGE_THRESHOLD = 0.8;
exports.MIN_WORD_COUNT = 100;
exports.MIN_CONTENT_RATIO = 0.7;
exports.QUARANTINE_THRESHOLDS = {
    minLetterRatio: 0.55,
    maxBoilerplateCount: 4,
    minUniqueLineRatio: 0.5,
};
exports.CIRCUIT_BREAKER_CONFIG = {
    maxConsecutiveFailures: 5,
    pauseDurationMs: 6 * 60 * 60 * 1000,
    maxArticlesPerSourcePerRun: 15,
    maxTotalFetchesPerCategoryRun: 100,
};
// ============================================================
// REGION DETECTION KEYWORDS
// ============================================================
exports.REGION_KEYWORDS = {
    ukraine: [
        'ukraine', 'ukrainian', 'kyiv', 'kiev', 'zelensky', 'zelenskyy',
        'donbas', 'donbass', 'crimea', 'kharkiv', 'odesa', 'odessa',
        'bakhmut', 'avdiivka', 'kherson', 'zaporizhzhia'
    ],
    russia: [
        'russia', 'russian', 'putin', 'kremlin', 'moscow', 'lavrov',
        'shoigu', 'gerasimov'
    ],
    iran: [
        'iran', 'iranian', 'tehran', 'irgc', 'khamenei', 'raisi'
    ],
    israel: [
        'israel', 'israeli', 'idf', 'netanyahu', 'jerusalem', 'tel aviv'
    ],
    gaza: [
        'gaza', 'hamas', 'rafah', 'khan younis', 'jabalia'
    ],
    yemen: [
        'yemen', 'yemeni', 'houthi', 'sanaa', 'aden', 'red sea'
    ],
    syria: [
        'syria', 'syrian', 'assad', 'damascus', 'idlib', 'aleppo'
    ],
    china: [
        'china', 'chinese', 'beijing', 'pla', 'xi jinping', 'taiwan strait'
    ],
    taiwan: [
        'taiwan', 'taipei', 'tsai'
    ],
    global: []
};
function detectRegions(text) {
    const lower = text.toLowerCase();
    const hits = [];
    for (const [region, keywords] of Object.entries(exports.REGION_KEYWORDS)) {
        if (keywords.some(k => lower.includes(k))) {
            hits.push(region);
        }
    }
    return hits.length ? hits : ['global'];
}
//# sourceMappingURL=constants.js.map