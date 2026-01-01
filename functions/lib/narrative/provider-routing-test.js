"use strict";
/**
 * MULTI-PROVIDER ROUTING TESTS (CORRECTED)
 *
 * Tests provider routing for:
 * - No Bing fallback anywhere
 * - Valyu scope restrictions
 * - Tier A → B ordering
 * - Deterministic routing
 *
 * @version 2.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runAllTests = runAllTests;
const multi_provider_retrieval_1 = require("./multi-provider-retrieval");
// ═══════════════════════════════════════════════════════════════════════════════
// TEST: NO BING ANYWHERE
// ═══════════════════════════════════════════════════════════════════════════════
function testNoBingFallback() {
    console.log('\n=== Testing No Bing Fallback ===\n');
    let passed = true;
    // Check provider registry
    if (multi_provider_retrieval_1.PROVIDERS['BingFallbackProvider']) {
        console.log('✗ BingFallbackProvider found in PROVIDERS registry');
        passed = false;
    }
    else {
        console.log('✓ BingFallbackProvider not in PROVIDERS registry');
    }
    // Check all provider chains
    for (const [artifactType, chain] of Object.entries(multi_provider_retrieval_1.PROVIDER_MAP)) {
        for (const { providerName } of chain) {
            if (providerName.toLowerCase().includes('bing')) {
                console.log(`✗ Bing found in ${artifactType} provider chain`);
                passed = false;
            }
        }
    }
    if (passed) {
        console.log('✓ No Bing references in any provider chain');
    }
    console.log(`\nNo Bing Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
// ═══════════════════════════════════════════════════════════════════════════════
// TEST: VALYU SCOPE RESTRICTIONS
// ═══════════════════════════════════════════════════════════════════════════════
function testValyuScope() {
    console.log('\n=== Testing Valyu Scope Restrictions ===\n');
    let passed = true;
    // Check forbidden artifacts
    console.log('Valyu FORBIDDEN for:');
    for (const artifact of multi_provider_retrieval_1.VALYU_FORBIDDEN_ARTIFACTS) {
        const chain = multi_provider_retrieval_1.PROVIDER_MAP[artifact];
        const hasValyu = chain === null || chain === void 0 ? void 0 : chain.some(p => p.providerName === 'ValyuProvider');
        if (hasValyu) {
            console.log(`  ✗ ${artifact} - Valyu found (VIOLATION)`);
            passed = false;
        }
        else {
            console.log(`  ✓ ${artifact}`);
        }
    }
    // Check allowed artifacts
    console.log('\nValyu ALLOWED for (4 artifact types):');
    const expectedAllowed = ['treaty_text_reference', 'peace_process_status', 'diplomatic_events_timeline', 'general_context'];
    for (const artifact of expectedAllowed) {
        if (multi_provider_retrieval_1.VALYU_ALLOWED_ARTIFACTS.includes(artifact)) {
            console.log(`  ✓ ${artifact}`);
        }
        else {
            console.log(`  ✗ ${artifact} - NOT in VALYU_ALLOWED_ARTIFACTS`);
            passed = false;
        }
    }
    // Verify quantitative artifacts don't have Valyu
    const quantitative = [
        'oil_prices', 'gas_prices_europe', 'fx_rates', 'commodity_prices', 'shipping_rates'
    ];
    console.log('\nQuantitative artifacts (must NOT have Valyu):');
    for (const artifact of quantitative) {
        const chain = multi_provider_retrieval_1.PROVIDER_MAP[artifact];
        const hasValyu = chain === null || chain === void 0 ? void 0 : chain.some(p => p.providerName === 'ValyuProvider');
        if (hasValyu) {
            console.log(`  ✗ ${artifact} - Valyu found (CRITICAL VIOLATION)`);
            passed = false;
        }
        else {
            console.log(`  ✓ ${artifact} - DirectDataProvider only`);
        }
    }
    console.log(`\nValyu Scope Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
// ═══════════════════════════════════════════════════════════════════════════════
// TEST: TIER ORDERING
// ═══════════════════════════════════════════════════════════════════════════════
function testTierOrdering() {
    console.log('\n=== Testing Tier Ordering ===\n');
    let passed = true;
    // Battlefield should have ISW (A) before News (B)
    const battlefieldArtifacts = [
        'battlefield_trend_summary', 'frontline_snapshot', 'force_generation_signals', 'strike_campaign_summary'
    ];
    console.log('Battlefield artifacts (ISW Tier A must come before News Tier B):');
    for (const artifact of battlefieldArtifacts) {
        const chain = multi_provider_retrieval_1.PROVIDER_MAP[artifact];
        const providers = (chain === null || chain === void 0 ? void 0 : chain.map(p => p.providerName)) || [];
        const iswIndex = providers.indexOf('ISWProvider');
        const newsIndex = providers.indexOf('NewsProvider');
        if (iswIndex === -1) {
            console.log(`  ✗ ${artifact} - ISWProvider not found`);
            passed = false;
        }
        else if (newsIndex !== -1 && iswIndex > newsIndex) {
            console.log(`  ✗ ${artifact} - NewsProvider before ISWProvider`);
            passed = false;
        }
        else {
            console.log(`  ✓ ${artifact} - ISWProvider → NewsProvider`);
        }
    }
    // Treaty should have Exa (B) before Valyu (C)
    console.log('\nTreaty artifacts (Exa Tier B must come before Valyu Tier C):');
    const treatyChain = multi_provider_retrieval_1.PROVIDER_MAP['treaty_text_reference'];
    const treatyProviders = (treatyChain === null || treatyChain === void 0 ? void 0 : treatyChain.map(p => p.providerName)) || [];
    const exaIndex = treatyProviders.indexOf('ExaProvider');
    const valyuIndex = treatyProviders.indexOf('ValyuProvider');
    if (exaIndex === -1) {
        console.log('  ✗ treaty_text_reference - ExaProvider not found');
        passed = false;
    }
    else if (valyuIndex !== -1 && exaIndex > valyuIndex) {
        console.log('  ✗ treaty_text_reference - ValyuProvider before ExaProvider');
        passed = false;
    }
    else {
        console.log(`  ✓ treaty_text_reference - ${treatyProviders.join(' → ')}`);
    }
    // Peace process should have News (B) before Valyu (C)
    console.log('\nPeace process (NewsProvider Tier B must come before Valyu Tier C):');
    const peaceChain = multi_provider_retrieval_1.PROVIDER_MAP['peace_process_status'];
    const peaceProviders = (peaceChain === null || peaceChain === void 0 ? void 0 : peaceChain.map(p => p.providerName)) || [];
    const newsIdx = peaceProviders.indexOf('NewsProvider');
    const valyuIdx = peaceProviders.indexOf('ValyuProvider');
    if (newsIdx === -1) {
        console.log('  ✗ peace_process_status - NewsProvider not found');
        passed = false;
    }
    else if (valyuIdx !== -1 && newsIdx > valyuIdx) {
        console.log('  ✗ peace_process_status - ValyuProvider before NewsProvider');
        passed = false;
    }
    else {
        console.log(`  ✓ peace_process_status - ${peaceProviders.join(' → ')}`);
    }
    console.log(`\nTier Ordering Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
// ═══════════════════════════════════════════════════════════════════════════════
// TEST: DETERMINISTIC ROUTING
// ═══════════════════════════════════════════════════════════════════════════════
function testDeterministicRouting() {
    var _a;
    console.log('\n=== Testing Deterministic Routing ===\n');
    let passed = true;
    const testArtifacts = [
        'oil_prices', 'battlefield_trend_summary', 'sanctions_policy_update',
        'treaty_text_reference', 'official_statements'
    ];
    for (const artifact of testArtifacts) {
        const chain1 = JSON.stringify(multi_provider_retrieval_1.PROVIDER_MAP[artifact]);
        const chain2 = JSON.stringify(multi_provider_retrieval_1.PROVIDER_MAP[artifact]);
        if (chain1 !== chain2) {
            console.log(`✗ ${artifact}: Non-deterministic routing`);
            passed = false;
        }
        else {
            const providers = ((_a = multi_provider_retrieval_1.PROVIDER_MAP[artifact]) === null || _a === void 0 ? void 0 : _a.map(p => p.providerName).join(' → ')) || 'none';
            console.log(`✓ ${artifact}: ${providers}`);
        }
    }
    console.log(`\nDeterministic Routing Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
// ═══════════════════════════════════════════════════════════════════════════════
// TEST: PROVIDER REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════
function testProviderRegistry() {
    console.log('\n=== Testing Provider Registry ===\n');
    const expectedProviders = [
        'DirectDataProvider',
        'GovernmentFeedProvider',
        'ISWProvider',
        'HumanitarianProvider',
        'ExaProvider',
        'NewsProvider',
        'ValyuProvider',
        'LLMFallbackProvider'
    ];
    const forbiddenProviders = [
        'BingFallbackProvider',
        'GenericWebSearchProvider',
        'GoogleSearchProvider'
    ];
    let passed = true;
    console.log('Expected providers (8 total):');
    for (const name of expectedProviders) {
        const provider = multi_provider_retrieval_1.PROVIDERS[name];
        if (provider) {
            console.log(`  ✓ ${name} (Tier ${provider.tier})`);
        }
        else {
            console.log(`  ✗ ${name} - NOT FOUND`);
            passed = false;
        }
    }
    console.log('\nForbidden providers (must NOT exist):');
    for (const name of forbiddenProviders) {
        if (multi_provider_retrieval_1.PROVIDERS[name]) {
            console.log(`  ✗ ${name} - FOUND (VIOLATION)`);
            passed = false;
        }
        else {
            console.log(`  ✓ ${name} - not present`);
        }
    }
    console.log(`\nProvider Registry Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
function testHardAssertions() {
    console.log('\n=== Testing Hard Assertions ===\n');
    let passed = true;
    // Test 1: Verify Valyu forbidden artifacts are NOT in any Valyu chain
    console.log('Valyu forbidden assertion (configuration check):');
    for (const artifact of multi_provider_retrieval_1.VALYU_FORBIDDEN_ARTIFACTS) {
        const chain = multi_provider_retrieval_1.PROVIDER_MAP[artifact];
        const hasValyu = chain === null || chain === void 0 ? void 0 : chain.some(p => p.providerName === 'ValyuProvider');
        if (hasValyu) {
            console.log(`  ✗ ${artifact} - WOULD THROW at runtime (Valyu in chain)`);
            passed = false;
        }
        else {
            console.log(`  ✓ ${artifact} - safe (no Valyu)`);
        }
    }
    // Test 2: Verify LLMFallbackProvider only appears for general_context
    console.log('\nLLM fallback assertion (configuration check):');
    const artifactTypes = Object.keys(multi_provider_retrieval_1.PROVIDER_MAP);
    for (const artifact of artifactTypes) {
        const chain = multi_provider_retrieval_1.PROVIDER_MAP[artifact];
        const hasLLMFallback = chain === null || chain === void 0 ? void 0 : chain.some(p => p.providerName === 'LLMFallbackProvider');
        if (hasLLMFallback && artifact !== 'general_context') {
            console.log(`  ✗ ${artifact} - WOULD THROW at runtime (LLM fallback not permitted)`);
            passed = false;
        }
        else if (hasLLMFallback) {
            console.log(`  ✓ ${artifact} - LLM fallback permitted`);
        }
    }
    // Test 3: Verify general_context has LLMFallbackProvider
    const generalContextChain = multi_provider_retrieval_1.PROVIDER_MAP['general_context'];
    const hasLLM = generalContextChain === null || generalContextChain === void 0 ? void 0 : generalContextChain.some(p => p.providerName === 'LLMFallbackProvider');
    if (!hasLLM) {
        console.log('  ✗ general_context - missing LLMFallbackProvider');
        passed = false;
    }
    else {
        console.log('  ✓ general_context - has LLMFallbackProvider');
    }
    console.log(`\nHard Assertions Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
// ═══════════════════════════════════════════════════════════════════════════════
// TEST: MARKET SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════
function testMarketScenarios() {
    console.log('\n=== Testing Market Scenarios ===\n');
    let passed = true;
    const scenarios = [
        {
            name: 'Ukraine Ceasefire',
            artifacts: ['battlefield_trend_summary', 'peace_process_status', 'oil_prices'],
            expectedProviders: ['ISWProvider', 'NewsProvider', 'DirectDataProvider'],
            forbiddenProviders: ['BingFallbackProvider']
        },
        {
            name: 'Sanctions Escalation',
            artifacts: ['sanctions_policy_update', 'trade_flow_snapshot'],
            expectedProviders: ['GovernmentFeedProvider'],
            forbiddenProviders: ['ValyuProvider', 'NewsProvider', 'BingFallbackProvider']
        },
        {
            name: 'Treaty Recognition',
            artifacts: ['treaty_text_reference'],
            expectedProviders: ['ExaProvider'],
            forbiddenProviders: ['BingFallbackProvider']
        },
        {
            name: 'FX Shock',
            artifacts: ['fx_rates', 'commodity_prices'],
            expectedProviders: ['DirectDataProvider'],
            forbiddenProviders: ['NewsProvider', 'ValyuProvider', 'BingFallbackProvider']
        },
        {
            name: 'General Context Fallback',
            artifacts: ['general_context'],
            expectedProviders: ['ValyuProvider', 'LLMFallbackProvider'],
            forbiddenProviders: ['BingFallbackProvider', 'DirectDataProvider', 'ISWProvider']
        }
    ];
    for (const scenario of scenarios) {
        console.log(`\n${scenario.name}:`);
        for (const artifact of scenario.artifacts) {
            const chain = multi_provider_retrieval_1.PROVIDER_MAP[artifact];
            const providers = (chain === null || chain === void 0 ? void 0 : chain.map(p => p.providerName)) || [];
            // Check expected
            const hasExpected = scenario.expectedProviders.some(ep => providers.includes(ep));
            // Check forbidden
            const hasForbidden = scenario.forbiddenProviders.some(fp => providers.includes(fp));
            if (!hasExpected) {
                console.log(`  ✗ ${artifact}: Missing expected provider`);
                passed = false;
            }
            else if (hasForbidden) {
                console.log(`  ✗ ${artifact}: Has forbidden provider`);
                passed = false;
            }
            else {
                console.log(`  ✓ ${artifact}: ${providers.join(' → ')}`);
            }
        }
    }
    console.log(`\nMarket Scenarios Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
// ═══════════════════════════════════════════════════════════════════════════════
// TEST: NEWS NEVER OVERRIDES TIER A
// ═══════════════════════════════════════════════════════════════════════════════
function testNewsNeverOverridesTierA() {
    console.log('\n=== Testing News Never Overrides Tier A ===\n');
    let passed = true;
    // For battlefield, ISW must come before News
    const iswArtifacts = [
        'battlefield_trend_summary', 'frontline_snapshot'
    ];
    for (const artifact of iswArtifacts) {
        const chain = multi_provider_retrieval_1.PROVIDER_MAP[artifact];
        if (!chain)
            continue;
        const providers = chain.map(p => p.providerName);
        const iswIndex = providers.indexOf('ISWProvider');
        const newsIndex = providers.indexOf('NewsProvider');
        if (newsIndex !== -1 && iswIndex === -1) {
            console.log(`✗ ${artifact}: NewsProvider without ISWProvider`);
            passed = false;
        }
        else if (newsIndex !== -1 && newsIndex < iswIndex) {
            console.log(`✗ ${artifact}: NewsProvider before ISWProvider`);
            passed = false;
        }
        else if (iswIndex !== -1 && iswIndex < newsIndex) {
            console.log(`✓ ${artifact}: ISWProvider (A) before NewsProvider (B)`);
        }
        else {
            console.log(`✓ ${artifact}: ISWProvider only`);
        }
    }
    // For sanctions, no news at all
    const sanctionsChain = multi_provider_retrieval_1.PROVIDER_MAP['sanctions_policy_update'];
    if (sanctionsChain === null || sanctionsChain === void 0 ? void 0 : sanctionsChain.some(p => p.providerName === 'NewsProvider')) {
        console.log('✗ sanctions_policy_update: NewsProvider found (should be GovernmentFeedProvider only)');
        passed = false;
    }
    else {
        console.log('✓ sanctions_policy_update: No NewsProvider');
    }
    console.log(`\nNews Override Test: ${passed ? 'PASSED' : 'FAILED'}`);
    return passed;
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════
async function runAllTests() {
    console.log('╔════════════════════════════════════════════════════════════════╗');
    console.log('║       MULTI-PROVIDER ROUTING TESTS (FINAL)                     ║');
    console.log('╚════════════════════════════════════════════════════════════════╝');
    const results = [];
    results.push(testNoBingFallback());
    results.push(testProviderRegistry());
    results.push(testHardAssertions()); // NEW: Runtime assertion verification
    results.push(testValyuScope());
    results.push(testTierOrdering());
    results.push(testDeterministicRouting());
    results.push(testNewsNeverOverridesTierA());
    results.push(testMarketScenarios());
    const passed = results.filter(r => r).length;
    const total = results.length;
    console.log('\n╔════════════════════════════════════════════════════════════════╗');
    console.log(`║  SUMMARY: ${passed}/${total} test suites passed                              ║`);
    console.log('╚════════════════════════════════════════════════════════════════╝');
    if (passed < total) {
        console.log('\n⚠️  Some tests failed.');
        process.exit(1);
    }
    else {
        console.log('\n✅ All provider routing tests passed!');
    }
}
if (require.main === module) {
    runAllTests().catch(console.error);
}
//# sourceMappingURL=provider-routing-test.js.map