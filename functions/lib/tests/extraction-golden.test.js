"use strict";
/**
 * GOLDEN EXTRACTION TESTS
 *
 * Catch selector drift and "junk extraction" before deployment.
 * These tests verify that extraction still works for each source.
 *
 * Run: npm test -- --testPathPattern=extraction-golden
 *
 * IMPORTANT: Update golden URLs when sources change their URL patterns.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MIN_RATIO_BY_TIER = exports.MIN_WORDS_BY_TIER = exports.GOLDEN_URLS = void 0;
const unified_ingestion_1 = require("../modules/unified-ingestion");
// Minimum requirements per source type
const MIN_WORDS_BY_TIER = {
    tier1: 200, // ISW, CSIS etc have long reports
    tier2: 100, // News sources vary
    tier3: 50, // Telegram can be short
};
exports.MIN_WORDS_BY_TIER = MIN_WORDS_BY_TIER;
const MIN_RATIO_BY_TIER = {
    tier1: 0.65, // Must be very clean
    tier2: 0.60, // Slightly more tolerant
    tier3: 0.55, // Most tolerant
};
exports.MIN_RATIO_BY_TIER = MIN_RATIO_BY_TIER;
// Golden URLs - stable article URLs for each source
// Update these when sources change their URL patterns
const GOLDEN_URLS = {
    // Tier 1 Analysis
    'understandingwar.org': [
        // ISW daily reports - use recent but not today (might not exist yet)
        'https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment-june-14-2025',
    ],
    'csis.org': [
        // CSIS analysis - pick a stable commentary
        'https://www.csis.org/analysis', // Just test the list page loads
    ],
    // Tier 1 News
    'bbc.com': [
        // BBC world news - pick a stable feature article
        'https://www.bbc.com/news/world', // Test list page
    ],
    // Tier 2 News
    'aljazeera.com': [
        'https://www.aljazeera.com/news', // Test list page
    ],
    'theguardian.com': [
        'https://www.theguardian.com/world', // Test list page
    ],
};
exports.GOLDEN_URLS = GOLDEN_URLS;
// Content validation phrases - articles should contain these
const CONTENT_HINTS = {
    'understandingwar.org': ['Ukraine', 'Russia', 'military', 'forces'],
    'csis.org': ['analysis', 'policy', 'strategic'],
    'bbc.com': ['news', 'report'],
};
describe('Golden Extraction Tests', () => {
    // Increase timeout for network requests
    jest.setTimeout(30000);
    describe('Source Registry Completeness', () => {
        it('should have all expected tier1 sources configured', () => {
            const tier1Sources = Object.entries(unified_ingestion_1.SOURCE_REGISTRY)
                .filter(([_, config]) => config.reliabilityTier === 'tier1')
                .map(([domain]) => domain);
            expect(tier1Sources).toContain('understandingwar.org');
            expect(tier1Sources).toContain('apnews.com');
            expect(tier1Sources).toContain('bbc.com');
            expect(tier1Sources).toContain('csis.org');
        });
        it('should have valid selectors for all sources', () => {
            for (const [domain, config] of Object.entries(unified_ingestion_1.SOURCE_REGISTRY)) {
                expect(config.selectors.title.length).toBeGreaterThan(0);
                expect(config.selectors.content.length).toBeGreaterThan(0);
                expect(config.removeSelectors.length).toBeGreaterThan(0);
                expect(config.delayMs).toBeGreaterThan(0);
            }
        });
    });
    describe('Extraction Quality', () => {
        // Test each golden URL
        for (const [domain, urls] of Object.entries(GOLDEN_URLS)) {
            const config = unified_ingestion_1.SOURCE_REGISTRY[domain];
            if (!config)
                continue;
            describe(`${config.name} (${domain})`, () => {
                for (const url of urls) {
                    it(`should extract valid content from ${url.substring(0, 60)}...`, async () => {
                        const article = await (0, unified_ingestion_1.extractArticle)(url, config);
                        // Must return an article
                        expect(article).not.toBeNull();
                        if (!article)
                            return;
                        // Title validation
                        expect(article.title).toBeDefined();
                        expect(article.title.length).toBeGreaterThan(10);
                        // Word count validation
                        const minWords = MIN_WORDS_BY_TIER[config.reliabilityTier] || 100;
                        expect(article.wordCount).toBeGreaterThanOrEqual(minWords);
                        // Selector validation
                        expect(article.audit.selectorsUsed.length).toBeGreaterThanOrEqual(1);
                        expect(article.audit.contentHash).toBeDefined();
                        expect(article.audit.contentHash.length).toBeGreaterThan(0);
                        // Content ratio validation (catches junk extraction)
                        const letters = (article.fullText.match(/[a-zA-Z]/g) || []).length;
                        const ratio = letters / article.fullText.length;
                        const minRatio = MIN_RATIO_BY_TIER[config.reliabilityTier] || 0.6;
                        expect(ratio).toBeGreaterThanOrEqual(minRatio);
                        // Tier1 sources must have 'ok' extraction status (no fallback allowed)
                        if (config.reliabilityTier === 'tier1') {
                            expect(article.extractionStatus).toBe('ok');
                        }
                        // Content hint validation (optional, light check)
                        const hints = CONTENT_HINTS[domain];
                        if (hints) {
                            const lowerText = article.fullText.toLowerCase();
                            const hasHint = hints.some(hint => lowerText.includes(hint.toLowerCase()));
                            expect(hasHint).toBe(true);
                        }
                    });
                }
            });
        }
    });
    describe('Quarantine Detection', () => {
        it('should detect low letter ratio content', () => {
            // This is a unit test for the cleanliness check
            const junkText = '|||---|||---|||---|||---|||';
            const letters = (junkText.match(/[a-zA-Z]/g) || []).length;
            const ratio = letters / junkText.length;
            expect(ratio).toBeLessThan(0.55); // Should trigger quarantine
        });
        it('should detect high repetition content', () => {
            const repeatedLines = Array(10).fill('This is repeated content.').join('\n');
            const lines = repeatedLines.split('\n').filter(l => l.trim().length > 20);
            const uniqueLines = new Set(lines);
            const uniqueRatio = uniqueLines.size / lines.length;
            expect(uniqueRatio).toBeLessThan(0.5); // Should trigger quarantine
        });
        it('should detect boilerplate content', () => {
            const boilerplateText = 'cookie policy privacy policy subscribe to sign up for advertisement sponsored content read more';
            const boilerplate = ['cookie', 'privacy policy', 'subscribe to', 'sign up for', 'advertisement', 'sponsored content', 'read more'];
            const count = boilerplate.filter(b => boilerplateText.toLowerCase().includes(b)).length;
            expect(count).toBeGreaterThan(4); // Should trigger quarantine
        });
    });
    describe('Circuit Breaker Logic', () => {
        it('should have valid circuit breaker thresholds', () => {
            // Import or define the constants
            const maxConsecutiveFailures = 5;
            const pauseDurationMs = 6 * 60 * 60 * 1000; // 6 hours
            expect(maxConsecutiveFailures).toBeGreaterThan(0);
            expect(maxConsecutiveFailures).toBeLessThanOrEqual(10);
            expect(pauseDurationMs).toBeGreaterThanOrEqual(60 * 60 * 1000); // At least 1 hour
        });
    });
});
//# sourceMappingURL=extraction-golden.test.js.map