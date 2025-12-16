"use strict";
/**
 * ASSESSMENT SOURCE ROLE REGRESSION TEST
 *
 * Per spec: Fail build if non-narrative sources appear in assessment text.
 *
 * This test ensures:
 * 1. No article with assessmentRole !== primary_analysis|primary_reporting appears in:
 *    - Detailed Assessment
 *    - Key Drivers
 *    - Key Risks
 *
 * 2. Sources like Metaculus, Manifold, NewsNow NEVER appear in narrative text
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const assessment_data_1 = require("./assessment-data");
// 🔒 NARRATIVE ROLES - Only these should appear in assessment text
const NARRATIVE_ROLES = new Set(['primary_analysis', 'primary_reporting']);
// 🚫 BANNED SOURCES - These should NEVER appear in narrative text
const BANNED_SOURCES = [
    'Metaculus',
    'Manifold',
    'NewsNow',
    'Polymarket',
    'PredictIt',
    'Kalshi',
    'NewAtlas',
];
describe('Assessment Source Role Enforcement', () => {
    describe('formatArticlesForPrompt', () => {
        it('should exclude non-narrative sources from evidence pack', () => {
            var _a;
            const articles = [
                {
                    id: '1',
                    url: 'https://isw.org/report',
                    source: 'ISW',
                    sourceType: 'analysis',
                    reliability: 0.9,
                    reliabilityTier: 'tier1',
                    assessmentRole: 'primary_analysis',
                    title: 'ISW Report',
                    fullText: 'This is a valid ISW report with enough content to pass validation checks.',
                    wordCount: 500,
                    regions: ['ukraine'],
                    publishedAt: Date.now(),
                    fetchedAt: Date.now(),
                    ageHours: 1,
                },
                {
                    id: '2',
                    url: 'https://metaculus.com/question',
                    source: 'Metaculus',
                    sourceType: 'news',
                    reliability: 0.5,
                    reliabilityTier: 'tier3',
                    assessmentRole: 'market_context', // Should be excluded
                    title: 'Metaculus Question',
                    fullText: 'This is a prediction market question that should NOT appear in narrative.',
                    wordCount: 200,
                    regions: ['ukraine'],
                    publishedAt: Date.now(),
                    fetchedAt: Date.now(),
                    ageHours: 1,
                },
                {
                    id: '3',
                    url: 'https://t.me/rybar/12345',
                    source: 'Telegram: Rybar',
                    sourceType: 'telegram',
                    reliability: 0.7,
                    reliabilityTier: 'tier2',
                    assessmentRole: 'confirmation_only', // Should be excluded
                    title: 'Rybar Update',
                    fullText: 'Telegram content that should only be used for confirmation, not narrative.',
                    wordCount: 150,
                    regions: ['ukraine'],
                    publishedAt: Date.now(),
                    fetchedAt: Date.now(),
                    ageHours: 1,
                },
            ];
            const result = (0, assessment_data_1.formatArticlesForPrompt)(articles, { maxItems: 10 });
            // Should only include the ISW article
            expect(result.articlesIncluded.length).toBe(1);
            expect(result.articlesIncluded[0].source).toBe('ISW');
            // Selection stats should show excluded articles
            expect((_a = result.selectionStats) === null || _a === void 0 ? void 0 : _a.dropped.nonNarrativeRole).toBe(2);
        });
        it('should degrade confidence when insufficient narrative sources', () => {
            var _a, _b;
            const articles = [
                {
                    id: '1',
                    url: 'https://t.me/channel/1',
                    source: 'Telegram: Channel1',
                    sourceType: 'telegram',
                    reliability: 0.7,
                    reliabilityTier: 'tier2',
                    assessmentRole: 'confirmation_only',
                    title: 'Telegram 1',
                    fullText: 'Confirmation only content.',
                    wordCount: 200,
                    regions: ['ukraine'],
                    publishedAt: Date.now(),
                    fetchedAt: Date.now(),
                    ageHours: 1,
                },
            ];
            const result = (0, assessment_data_1.formatArticlesForPrompt)(articles, { maxItems: 10 });
            // Should degrade confidence
            expect((_a = result.selectionStats) === null || _a === void 0 ? void 0 : _a.confidenceDegraded).toBe(true);
            expect((_b = result.selectionStats) === null || _b === void 0 ? void 0 : _b.degradationReason).toContain('narrative');
        });
        it('should NOT include banned sources in promptText', () => {
            const articles = BANNED_SOURCES.map((source, i) => ({
                id: String(i),
                url: `https://${source.toLowerCase()}.com`,
                source,
                sourceType: 'news',
                reliability: 0.5,
                reliabilityTier: 'tier3',
                assessmentRole: 'experimental',
                title: `${source} Content`,
                fullText: `Content from ${source} that should NEVER appear.`,
                wordCount: 200,
                regions: ['ukraine'],
                publishedAt: Date.now(),
                fetchedAt: Date.now(),
                ageHours: 1,
            }));
            const result = (0, assessment_data_1.formatArticlesForPrompt)(articles, { maxItems: 20 });
            // Should include NONE of the banned sources
            expect(result.articlesIncluded.length).toBe(0);
            // Prompt text should not contain any banned source names
            for (const source of BANNED_SOURCES) {
                expect(result.promptText).not.toContain(source);
            }
        });
    });
    describe('Source Registry Validation', () => {
        it('should have assessmentRole defined for all sources', async () => {
            // Import SOURCE_REGISTRY
            const { SOURCE_REGISTRY } = await Promise.resolve().then(() => __importStar(require('./unified-ingestion')));
            for (const [domain, config] of Object.entries(SOURCE_REGISTRY)) {
                expect(config.assessmentRole).toBeDefined();
                expect(['primary_analysis', 'primary_reporting', 'confirmation_only', 'market_context', 'experimental'])
                    .toContain(config.assessmentRole);
            }
        });
        it('should classify ISW as primary_analysis', async () => {
            const { SOURCE_REGISTRY } = await Promise.resolve().then(() => __importStar(require('./unified-ingestion')));
            expect(SOURCE_REGISTRY['understandingwar.org'].assessmentRole).toBe('primary_analysis');
        });
        it('should classify BBC as primary_reporting', async () => {
            const { SOURCE_REGISTRY } = await Promise.resolve().then(() => __importStar(require('./unified-ingestion')));
            expect(SOURCE_REGISTRY['bbc.com'].assessmentRole).toBe('primary_reporting');
        });
    });
});
/**
 * PROHIBITED PHRASES TEST
 *
 * Per spec: LLM must not use these phrases in assessment text
 */
describe('Prohibited Phrases Check', () => {
    const PROHIBITED_PHRASES = [
        'furthermore',
        'moreover',
        'additionally',
        'it is clear that',
        'this suggests that',
        'in conclusion',
    ];
    it('should reject assessments containing prohibited phrases', () => {
        const sampleAssessment = `
      Furthermore, the situation has escalated. Moreover, analysts believe 
      this suggests that conflict will continue. It is clear that the current 
      trajectory is concerning. Additionally, we note several factors.
      In conclusion, the outlook remains uncertain.
    `;
        const violations = [];
        for (const phrase of PROHIBITED_PHRASES) {
            if (sampleAssessment.toLowerCase().includes(phrase.toLowerCase())) {
                violations.push(phrase);
            }
        }
        // This sample SHOULD have violations (for testing)
        expect(violations.length).toBeGreaterThan(0);
        expect(violations).toContain('furthermore');
        expect(violations).toContain('moreover');
        expect(violations).toContain('additionally');
    });
    // Helper function to check for prohibited phrases
    function checkProhibitedPhrases(text) {
        const violations = [];
        const lowerText = text.toLowerCase();
        for (const phrase of PROHIBITED_PHRASES) {
            if (lowerText.includes(phrase.toLowerCase())) {
                violations.push(phrase);
            }
        }
        return violations;
    }
    it('should have a helper function to check prohibited phrases', () => {
        expect(checkProhibitedPhrases('This is a clean assessment.')).toEqual([]);
        expect(checkProhibitedPhrases('Furthermore, this is problematic.')).toContain('furthermore');
    });
});
//# sourceMappingURL=assessment-source-role.test.js.map