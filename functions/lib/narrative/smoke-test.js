"use strict";
/**
 * NARRATIVE LAYER SMOKE TESTS
 *
 * Tests the Global Full Set implementation for:
 * - CEASEFIRE_OR_TRUCE_PROCESS
 * - TERRITORIAL_CAPTURE
 * - SANCTIONS_POLICY
 * - COUP_ATTEMPT
 * - COMMODITY_PRICE_MOVEMENT
 *
 * Run with: npx ts-node src/narrative/smoke-test.ts
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runSmokeTests = runSmokeTests;
const event_classifier_1 = require("./event-classifier");
const information_blueprints_1 = require("./information-blueprints");
const query_templates_1 = require("./query-templates");
const artifact_schemas_1 = require("./artifact-schemas");
const forbidden_language_validator_1 = require("./forbidden-language-validator");
const TEST_CASES = [
    {
        name: 'Ceasefire Test',
        eventClass: 'CEASEFIRE_OR_TRUCE_PROCESS',
        marketQuestion: 'Will there be a ceasefire in Ukraine by June 2025?',
        region: 'ukraine',
        expectedTemplates: ['QT_PEACE_TALKS_STATUS_30D', 'QT_BATTLEFIELD_TREND_SUMMARY_90D']
    },
    {
        name: 'Territorial Capture Test',
        eventClass: 'TERRITORIAL_CAPTURE',
        marketQuestion: 'Will Russia capture Kharkiv by December 2025?',
        region: 'ukraine',
        expectedTemplates: ['QT_FRONTLINE_SNAPSHOT_7D', 'QT_BATTLEFIELD_TREND_SUMMARY_90D']
    },
    {
        name: 'Sanctions Test',
        eventClass: 'SANCTIONS_POLICY',
        marketQuestion: 'Will the US impose new sanctions on Russia by Q2 2025?',
        region: 'russia',
        expectedTemplates: ['QT_SANCTIONS_CHANGES_90D', 'QT_ECONOMIC_PRESSURE_90D']
    },
    {
        name: 'Coup Test',
        eventClass: 'COUP_ATTEMPT',
        marketQuestion: 'Will there be a coup attempt in Russia by 2026?',
        region: 'russia',
        expectedTemplates: ['QT_ELITE_FRACTURE_90D', 'QT_DOMESTIC_UNREST_60D']
    },
    {
        name: 'Commodity Test',
        eventClass: 'COMMODITY_PRICE_MOVEMENT',
        marketQuestion: 'Will oil prices exceed $100/barrel by Q1 2025?',
        region: 'global',
        expectedTemplates: ['QT_OIL_PRICES_30D', 'QT_COMMODITY_PRICE_30D']
    }
];
// ═══════════════════════════════════════════════════════════════════════════════
// TEST FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
function testEventClassification() {
    console.log('\n=== Testing Event Classification ===\n');
    let passed = 0;
    let failed = 0;
    for (const tc of TEST_CASES) {
        const result = (0, event_classifier_1.classifyMarketEvent)(tc.marketQuestion);
        const success = result.eventClass === tc.eventClass;
        console.log(`${success ? '✓' : '✗'} ${tc.name}`);
        console.log(`  Question: ${tc.marketQuestion}`);
        console.log(`  Expected: ${tc.eventClass}`);
        console.log(`  Got: ${result.eventClass} (${result.confidence})`);
        if (success)
            passed++;
        else
            failed++;
    }
    console.log(`\nClassification: ${passed}/${passed + failed} passed`);
    return failed === 0;
}
function testBlueprints() {
    console.log('\n=== Testing Blueprints ===\n');
    let passed = 0;
    let failed = 0;
    for (const tc of TEST_CASES) {
        const blueprint = (0, information_blueprints_1.getBlueprintV2)(tc.eventClass);
        const hasBlueprint = blueprint && blueprint.retrievalTasks.length > 0;
        console.log(`${hasBlueprint ? '✓' : '✗'} ${tc.name}`);
        console.log(`  Event Class: ${tc.eventClass}`);
        console.log(`  Tasks: ${blueprint.retrievalTasks.length}`);
        console.log(`  Required: ${blueprint.retrievalTasks.filter(t => t.required).length}`);
        if (hasBlueprint)
            passed++;
        else
            failed++;
    }
    console.log(`\nBlueprints: ${passed}/${passed + failed} passed`);
    return failed === 0;
}
function testQueryTemplates() {
    console.log('\n=== Testing Query Templates ===\n');
    let passed = 0;
    let failed = 0;
    for (const tc of TEST_CASES) {
        const context = (0, information_blueprints_1.createMarketContext)('test-market', tc.marketQuestion, tc.region, tc.eventClass);
        const blueprint = (0, information_blueprints_1.getBlueprintV2)(tc.eventClass);
        const errors = [];
        for (const task of blueprint.retrievalTasks) {
            try {
                const params = task.getParams(context);
                const { query } = (0, query_templates_1.compileQuery)(task.queryTemplateId, params);
                if (!query || query.length < 10) {
                    errors.push(`Empty query for ${task.queryTemplateId}`);
                }
            }
            catch (e) {
                errors.push(`${task.queryTemplateId}: ${e.message}`);
            }
        }
        const success = errors.length === 0;
        console.log(`${success ? '✓' : '✗'} ${tc.name}`);
        if (errors.length > 0) {
            errors.forEach(e => console.log(`  Error: ${e}`));
            failed++;
        }
        else {
            console.log(`  All ${blueprint.retrievalTasks.length} queries compiled`);
            passed++;
        }
    }
    console.log(`\nQuery Templates: ${passed}/${passed + failed} passed`);
    return failed === 0;
}
function testArtifactValidation() {
    var _a, _b;
    console.log('\n=== Testing Artifact Validation ===\n');
    // Create sample oil prices artifact
    const oilPricesArtifact = {
        artifactType: 'oil_prices',
        scope: 'global',
        asOf: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        ttlDays: 1,
        source: {
            provider: 'manual',
            tier: 'A',
            publisher: 'EIA'
        },
        extraction: {
            method: 'manual_entry'
        },
        value: {
            benchmarks: [
                {
                    name: 'Brent',
                    avgPrice: 78.5,
                    lastPrice: 79.2,
                    range: [75.0, 82.0],
                    currency: 'USD',
                    unit: 'barrel'
                },
                {
                    name: 'WTI',
                    avgPrice: 74.3,
                    lastPrice: 75.1,
                    range: [71.0, 78.0],
                    currency: 'USD',
                    unit: 'barrel'
                }
            ],
            period: 'January 2025'
        }
    };
    const oilResult = (0, artifact_schemas_1.validateArtifactV2)('oil_prices', oilPricesArtifact);
    console.log(`${oilResult.valid ? '✓' : '✗'} Oil Prices artifact validation`);
    if (!oilResult.valid) {
        console.log(`  Errors: ${(_a = oilResult.errors) === null || _a === void 0 ? void 0 : _a.join(', ')}`);
    }
    // Create sample peace process artifact
    const peaceProcessArtifact = {
        artifactType: 'peace_process_status',
        scope: 'region',
        region: 'ukraine',
        asOf: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        ttlDays: 2,
        source: {
            provider: 'manual',
            tier: 'B'
        },
        extraction: {
            method: 'manual_entry'
        },
        value: {
            conflict: 'Ukraine Russia',
            status: 'stalled',
            meetings: [],
            mediators: ['Turkey', 'China'],
            keyObstacles: ['Territorial disputes', 'Security guarantees'],
            lastUpdate: new Date().toISOString()
        }
    };
    const peaceResult = (0, artifact_schemas_1.validateArtifactV2)('peace_process_status', peaceProcessArtifact);
    console.log(`${peaceResult.valid ? '✓' : '✗'} Peace Process artifact validation`);
    if (!peaceResult.valid) {
        console.log(`  Errors: ${(_b = peaceResult.errors) === null || _b === void 0 ? void 0 : _b.join(', ')}`);
    }
    const passed = (oilResult.valid ? 1 : 0) + (peaceResult.valid ? 1 : 0);
    console.log(`\nArtifact Validation: ${passed}/2 passed`);
    return passed === 2;
}
function testForbiddenLanguage() {
    console.log('\n=== Testing Forbidden Language Validator ===\n');
    const testCases = [
        { text: 'The conflict is ongoing.', shouldPass: true },
        { text: 'Peace is likely by June.', shouldPass: false },
        { text: 'There is a 35% chance of ceasefire.', shouldPass: false },
        { text: 'The outcome is expected to be positive.', shouldPass: false },
        { text: 'Forces continue operations in the region.', shouldPass: true },
        { text: 'This is a coin flip situation.', shouldPass: false },
        { text: 'The situation remains on track to escalate.', shouldPass: false },
        { text: 'Historical precedents show varied outcomes.', shouldPass: true }
    ];
    let passed = 0;
    let failed = 0;
    for (const tc of testCases) {
        const result = (0, forbidden_language_validator_1.containsForbiddenContent)(tc.text);
        const actualPass = !result.forbidden;
        const success = actualPass === tc.shouldPass;
        console.log(`${success ? '✓' : '✗'} "${tc.text.substring(0, 40)}..."`);
        if (!success) {
            console.log(`  Expected: ${tc.shouldPass ? 'pass' : 'fail'}, Got: ${actualPass ? 'pass' : 'fail'}`);
            if (result.violations.length > 0) {
                console.log(`  Violations: ${result.violations[0]}`);
            }
            failed++;
        }
        else {
            passed++;
        }
    }
    console.log(`\nForbidden Language: ${passed}/${passed + failed} passed`);
    return failed === 0;
}
function testNarrativeValidation() {
    console.log('\n=== Testing Narrative Validation ===\n');
    // Good narrative
    const goodNarrative = {
        bluf: 'The conflict remains in a state of attrition. Front lines have seen minimal movement over the past 90 days.',
        deepAssessment: {
            whereHaveWeSeenThisBefore: 'Similar conflicts include the Iran-Iraq War (1980-1988).',
            whatsHappeningNow: 'Forces continue positional warfare near key cities.',
            whyDoTheseIndicatorsMatter: 'Territorial stability indicates negotiating positions.',
            thingsThatCouldAlterThisAssessment: 'A major offensive could change the situation.',
            whatWereWatching: 'Force deployments, diplomatic signals, ammunition flows.'
        },
        missingData: ['battlefield_trend: Data is 45 days old']
    };
    const goodResult = (0, forbidden_language_validator_1.validateNarrative)(goodNarrative);
    console.log(`${goodResult.valid ? '✓' : '✗'} Good narrative validation`);
    console.log(`  Critical: ${goodResult.criticalCount}, Warnings: ${goodResult.warningCount}`);
    // Bad narrative (contains probability language)
    const badNarrative = {
        bluf: 'A ceasefire is likely by June. There is a 60% chance of peace.',
        deepAssessment: {
            whereHaveWeSeenThisBefore: 'This is expected to succeed.',
            whatsHappeningNow: 'Peace is on track to happen.',
            whyDoTheseIndicatorsMatter: 'These indicators suggest it will work.',
            thingsThatCouldAlterThisAssessment: 'Odds are good for peace.',
            whatWereWatching: 'The situation favors a positive outcome.'
        },
        missingData: []
    };
    const badResult = (0, forbidden_language_validator_1.validateNarrative)(badNarrative);
    console.log(`${!badResult.valid ? '✓' : '✗'} Bad narrative correctly rejected`);
    console.log(`  Critical: ${badResult.criticalCount}, Warnings: ${badResult.warningCount}`);
    const passed = (goodResult.valid ? 1 : 0) + (!badResult.valid ? 1 : 0);
    console.log(`\nNarrative Validation: ${passed}/2 passed`);
    return passed === 2;
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════
async function runSmokeTests() {
    console.log('╔════════════════════════════════════════════════════════════════╗');
    console.log('║           NARRATIVE LAYER V2 SMOKE TESTS                       ║');
    console.log('╚════════════════════════════════════════════════════════════════╝');
    const results = [];
    // Run tests
    results.push(testEventClassification());
    results.push(testBlueprints());
    results.push(testQueryTemplates());
    results.push(testArtifactValidation());
    results.push(testForbiddenLanguage());
    results.push(testNarrativeValidation());
    // Summary
    const passed = results.filter(r => r).length;
    const total = results.length;
    console.log('\n╔════════════════════════════════════════════════════════════════╗');
    console.log(`║  SUMMARY: ${passed}/${total} test suites passed                              ║`);
    console.log('╚════════════════════════════════════════════════════════════════╝');
    if (passed < total) {
        console.log('\n⚠️  Some tests failed. Review output above.');
        process.exit(1);
    }
    else {
        console.log('\n✅ All smoke tests passed!');
    }
}
// Run if called directly
if (require.main === module) {
    runSmokeTests().catch(console.error);
}
//# sourceMappingURL=smoke-test.js.map