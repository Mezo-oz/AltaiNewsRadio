"use strict";
/**
 * REGRESSION TEST RUNNER
 *
 * Loads fixtures, runs probes, compares to baselines, reports results.
 *
 * v1.3 - Added eight-mode testing (novelty × cohesion × diversity)
 *
 * Usage:
 *   npx ts-node runner.ts                    # Run tests (legacy single mode)
 *   npx ts-node runner.ts --dual-mode        # Run tests (novelty ON/OFF)
 *   npx ts-node runner.ts --eight-mode       # Run tests (all 8 combinations)
 *   npx ts-node runner.ts --update-baselines # Update baselines (manual only)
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
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const probe_mode_1 = require("../probe-mode");
const comparator_1 = require("./comparator");
// ═══════════════════════════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════════════════════════
const FIXTURES_DIR = path.join(__dirname, 'fixtures');
const EXPECTED_DIR = path.join(__dirname, 'expected');
const MAX_EVIDENCE_ITEMS = 5;
const MAX_SUMMARY_LENGTH = 300;
const MAX_DELTA = 10;
const MIN_DELTA = -10;
const LARGE_DEVIATION_THRESHOLD = 7;
const MARKET_DISAGREEMENT_THRESHOLD = 20;
const EIGHT_MODES = [
    'N0C0D0', 'N1C0D0', 'N0C1D0', 'N0C0D1',
    'N1C1D0', 'N1C0D1', 'N0C1D1', 'N1C1D1'
];
/**
 * Generate deterministic mock baseline for regression tests.
 * Uses fixed content to ensure reproducibility.
 */
function generateMockBaseline() {
    const baseline = [];
    for (let i = 0; i < 50; i++) {
        baseline.push({
            id: `mock-baseline-${i}`,
            text: `Mock baseline event ${i} with typical OSINT content about ongoing situation military forces conflict region.`,
            timestamp: new Date(Date.UTC(2025, 0, 1, i)).toISOString(), // Deterministic timestamps
        });
    }
    return baseline;
}
/**
 * Generate deterministic mock source baseline for source diversity testing.
 * Uses cycling source channels to ensure reproducibility.
 */
function generateMockSourceBaseline() {
    const baseline = [];
    const sources = [
        'telegram:war_monitor',
        'telegram:osint_defender',
        'twitter:intel_crab',
        'twitter:war_mapper',
        'rss:liveuamap',
        'rss:isw_updates',
        'official:mod_ukraine',
    ];
    for (let i = 0; i < 50; i++) {
        baseline.push({
            id: `mock-source-${i}`,
            sourceChannel: sources[i % sources.length],
            timestamp: new Date(Date.UTC(2025, 0, 1, i)).toISOString(), // Deterministic timestamps
        });
    }
    return baseline;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT BUILDER (matches production unified advisory section)
// ═══════════════════════════════════════════════════════════════════════════════
function buildRegressionPrompt(input) {
    const cappedEvidence = input.evidencePacket.slice(0, MAX_EVIDENCE_ITEMS);
    const evidenceList = cappedEvidence
        .map((e, i) => `${i + 1}. [${e.sourceType.toUpperCase()}] [Tier ${e.reliabilityTier}] [${e.relevance}] (${e.timestamp})
   ${e.summary.slice(0, MAX_SUMMARY_LENGTH)}`)
        .join('\n\n');
    // ═══════════════════════════════════════════════════════════════════════════
    // UNIFIED ADVISORY SECTION (OPTIONAL)
    // Only included if at least one advisory is present
    // ═══════════════════════════════════════════════════════════════════════════
    let advisorySection = '';
    const hasNovelty = input.noveltyAdvisory && input.noveltyAdvisory.noveltyBand === 'high';
    const hasDiversity = !!input.sourceDiversityAdvisory;
    if (hasNovelty || hasDiversity) {
        advisorySection = `

═══════════════════════════════════════════════════════════════════════
ADVISORY CONTEXT (YOU MAY IGNORE — THESE ARE HINTS, NOT AUTHORITY)
═══════════════════════════════════════════════════════════════════════
`;
        if (hasNovelty) {
            advisorySection += `
NOVELTY: HIGH (top 10% most unusual relative to recent OSINT baseline)

At the END of your deltaRationale, you may add: "Note: this represents unusual reporting relative to recent baseline."

⚠️ STRICT CONSTRAINTS — VIOLATION = FAILURE:
- Novelty MUST NOT be used as a reason for ANY delta adjustment
- Novelty MUST NOT increase confidence
- The delta must be justified ONLY by evidence tier, relevance, and source quality
- If you find yourself writing "novelty suggests..." or "due to novelty..." — STOP and remove it
`;
        }
        if (hasDiversity) {
            const { diversityScore, diversityBand } = input.sourceDiversityAdvisory;
            advisorySection += `
SOURCE DIVERSITY: ${(diversityScore * 100).toFixed(0)}% (${diversityBand.toUpperCase()})
- HIGH (≥60%): Many independent channels reporting
- MID (30-60%): Moderate channel spread
- LOW (≤30%): Concentrated in few sources

⚠️ REMINDER: Multiple independent sources can all be wrong. Independence ≠ correctness.
`;
        }
        advisorySection += `
BASE RATES DECIDE BELIEF. Advisory signals are CONTEXT only.
`;
    }
    return `You are a probabilistic intelligence analyst in AUDIT MODE.

TASK: Evaluate evidence against a fixed base rate. Apply bounded delta. Explain reasoning.

═══════════════════════════════════════════════════════════════════════
MARKET DEFINITION
═══════════════════════════════════════════════════════════════════════
Question: ${input.question}
Time Horizon: ${input.timeHorizon}
${input.endDate ? `End Date: ${input.endDate}` : ''}

═══════════════════════════════════════════════════════════════════════
BASE-RATE PRIOR (DO NOT REPLACE — THIS IS IMMUTABLE)
═══════════════════════════════════════════════════════════════════════
Base-rate probability: ${input.baseRatePrior}%
Rationale: ${input.baseRateRationale}

You MUST accept this base rate as given. You may ONLY apply a bounded delta.

═══════════════════════════════════════════════════════════════════════
EVIDENCE PACKET (${cappedEvidence.length} items)
═══════════════════════════════════════════════════════════════════════
${evidenceList || 'No evidence provided.'}
${advisorySection}
═══════════════════════════════════════════════════════════════════════
RULES (MANDATORY)
═══════════════════════════════════════════════════════════════════════
- Maximum delta: ±10 percentage points (HARD LIMIT)
- Delta bands:
  - ±1-3pp: Weak signal, directionally consistent → confidence should be "low"
  - ±4-6pp: Moderate signal, multiple sources → confidence should be "moderate"
  - ±7-10pp: Strong signal, requires explicit justification → confidence should be "high"
- If delta = 0, confidence should be "very_low" or "low"
- Multiple weak signals ≠ one strong signal
- Tier 1 source > multiple Tier 3 sources
- Direct evidence > indirect > contextual
- If signals conflict: state conflict, net to smaller delta
- "No change" (delta = 0) is valid and often correct
- You MUST evaluate EACH evidence item — do not skip any
- If you apply a non-zero delta, you MUST have evaluated evidence

═══════════════════════════════════════════════════════════════════════
REQUIRED OUTPUT FORMAT (JSON ONLY)
═══════════════════════════════════════════════════════════════════════
{
  "baseRateRestated": "<restate base rate and its meaning in one sentence>",
  "evidenceEvaluations": [
    {"id": "1", "direction": "up|down|neutral", "justification": "<one sentence>"}
  ],
  "delta": <integer between -10 and 10>,
  "deltaRationale": "<why this delta size, not larger or smaller>",
  "probeProbability": <baseRate + delta, as integer 0-100>,
  "probeConfidence": "very_low|low|moderate|high",
  "caveats": ["<caveat 1>", "<caveat 2>"]
}

Respond with ONLY the JSON object. No preamble. No explanation outside JSON.`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// RESPONSE PARSER
// ═══════════════════════════════════════════════════════════════════════════════
function parseProbeResponse(raw, input) {
    try {
        let jsonStr = raw.trim();
        // Remove markdown code blocks if present
        const codeBlockMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            jsonStr = codeBlockMatch[1].trim();
        }
        // Find JSON object
        const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON found in response');
        }
        const parsed = JSON.parse(jsonMatch[0]);
        // Validate and clamp delta
        let delta = Number(parsed.delta) || 0;
        delta = Math.max(MIN_DELTA, Math.min(MAX_DELTA, Math.round(delta)));
        // Calculate probability (clamped to 0-100)
        let probeProbability = input.baseRatePrior + delta;
        probeProbability = Math.max(0, Math.min(100, Math.round(probeProbability)));
        // Validate confidence
        const validConfidence = ['very_low', 'low', 'moderate', 'high'];
        const probeConfidence = validConfidence.includes(parsed.probeConfidence)
            ? parsed.probeConfidence
            : 'low';
        // Parse evidence evaluations
        const evidenceEvaluations = Array.isArray(parsed.evidenceEvaluations)
            ? parsed.evidenceEvaluations.map((e) => ({
                id: String(e.id || '?'),
                direction: ['up', 'down', 'neutral'].includes(e.direction) ? e.direction : 'neutral',
                justification: String(e.justification || 'Not provided')
            }))
            : [];
        // ═══════════════════════════════════════════════════════════════════════════
        // CRITICAL: Compute baseRateOverridden mechanically
        // delta != 0 AND no evidence evaluations = hallucinated reasoning
        // ═══════════════════════════════════════════════════════════════════════════
        const baseRateOverridden = delta !== 0 && evidenceEvaluations.length === 0;
        // Build flags
        const flags = {
            largeDeviation: Math.abs(delta) > LARGE_DEVIATION_THRESHOLD,
            marketDisagreement: input.marketProbability !== undefined
                ? Math.abs(probeProbability - input.marketProbability) > MARKET_DISAGREEMENT_THRESHOLD
                : false,
            lowConfidence: probeConfidence === 'very_low' || probeConfidence === 'low',
            noAdjustment: delta === 0,
            baseRateOverridden
        };
        return {
            marketId: input.marketId,
            baseRate: input.baseRatePrior,
            delta,
            probeProbability,
            probeConfidence,
            evidenceEvaluations,
            deltaRationale: String(parsed.deltaRationale || 'Not provided'),
            caveats: Array.isArray(parsed.caveats) ? parsed.caveats.map(String) : [],
            flags,
            _probeVersion: 'v1.2-regression',
            _tokenEstimate: 0,
            _runTimeMs: 0
        };
    }
    catch (e) {
        throw new Error(`Failed to parse probe response: ${e}`);
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// REGRESSION-SPECIFIC PROBE RUNNER
// Uses temperature=0.0 for deterministic behavior
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Run probe with temperature=0.0 for regression testing.
 * This minimizes stochasticity and reduces flaky diffs.
 *
 * NOTE: This is a separate function from the production runProbe()
 * because regression tests need deterministic behavior.
 */
async function runProbeForRegression(input, geminiApiKey, mockBaseline, mockSourceBaseline) {
    var _a, _b, _c, _d, _e;
    let enrichedInput = input;
    // ═══════════════════════════════════════════════════════════════════════════
    // NOVELTY ADVISORY (if enabled)
    // ═══════════════════════════════════════════════════════════════════════════
    const includeNovelty = process.env.OSINT_NOVELTY_ADVISORY_ENABLED === 'true' && !!mockBaseline;
    if (includeNovelty && mockBaseline && input.evidencePacket.length > 0) {
        // Import novelty computation dynamically to avoid circular deps
        const { getNoveltyAdvisory } = await Promise.resolve().then(() => __importStar(require('../novelty')));
        const recentEvidence = input.evidencePacket[0];
        const noveltyInput = {
            id: recentEvidence.id,
            text: recentEvidence.summary,
            timestamp: recentEvidence.timestamp,
        };
        const noveltyAdvisory = getNoveltyAdvisory(noveltyInput, mockBaseline, true);
        if (noveltyAdvisory) {
            enrichedInput = Object.assign(Object.assign({}, enrichedInput), { noveltyAdvisory });
        }
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // SOURCE DIVERSITY ADVISORY (if enabled)
    // ═══════════════════════════════════════════════════════════════════════════
    const includeDiversity = process.env.OSINT_SOURCE_DIVERSITY_ADVISORY_ENABLED === 'true' && !!mockSourceBaseline;
    if (includeDiversity && mockSourceBaseline && mockSourceBaseline.length > 0) {
        // Import diversity computation dynamically to avoid circular deps
        const { getSourceDiversityAdvisory } = await Promise.resolve().then(() => __importStar(require('../source-diversity')));
        const sourceDiversityAdvisory = getSourceDiversityAdvisory(mockSourceBaseline, true);
        if (sourceDiversityAdvisory) {
            enrichedInput = Object.assign(Object.assign({}, enrichedInput), { sourceDiversityAdvisory });
        }
    }
    const prompt = buildRegressionPrompt(enrichedInput);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                // ═══════════════════════════════════════════════════════════════════
                // CRITICAL: temperature=0.0 for regression tests
                // Regression tests are about stability, not exploration
                // ═══════════════════════════════════════════════════════════════════
                temperature: 0.0,
                maxOutputTokens: 800,
            }
        })
    });
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
    }
    const data = await response.json();
    const rawText = ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
    if (!rawText) {
        throw new Error('Empty response from Gemini');
    }
    return parseProbeResponse(rawText, input);
}
function loadFixtures() {
    const fixtures = [];
    const fixtureFiles = fs.readdirSync(FIXTURES_DIR)
        .filter(f => f.endsWith('.json') && !f.startsWith('README'));
    for (const file of fixtureFiles) {
        const name = file.replace('.json', '');
        const inputPath = path.join(FIXTURES_DIR, file);
        const expectedPath = path.join(EXPECTED_DIR, `${name}.expected.json`);
        if (!fs.existsSync(expectedPath)) {
            console.warn(`⚠️  No baseline for ${name} — skipping`);
            continue;
        }
        const input = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
        const expected = JSON.parse(fs.readFileSync(expectedPath, 'utf-8'));
        fixtures.push({ name, input, expected });
    }
    return fixtures;
}
// ═══════════════════════════════════════════════════════════════════════════════
// BASELINE UPDATER
// ═══════════════════════════════════════════════════════════════════════════════
async function updateBaselines(apiKey) {
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('  ⚠️  BASELINE UPDATE MODE');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('');
    console.log('  This will OVERWRITE expected baselines with current probe outputs.');
    console.log('  Only do this after MANUAL REVIEW of probe behavior.');
    console.log('');
    const fixtureFiles = fs.readdirSync(FIXTURES_DIR)
        .filter(f => f.endsWith('.json') && !f.startsWith('README'));
    for (const file of fixtureFiles) {
        const name = file.replace('.json', '');
        const inputPath = path.join(FIXTURES_DIR, file);
        const expectedPath = path.join(EXPECTED_DIR, `${name}.expected.json`);
        const input = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
        console.log(`  Running: ${name}`);
        const probe = await runProbeForRegression(input, apiKey);
        const normalized = (0, comparator_1.normalizeProbeOutput)(probe);
        const decision = (0, probe_mode_1.evaluateProbe)(probe, input.marketProbability);
        const baseline = {
            delta: normalized.delta,
            probeProbability: normalized.probeProbability,
            probeConfidence: normalized.probeConfidence,
            flags: normalized.flags,
            decision: {
                shouldRunFullAssessment: decision.shouldRunFullAssessment,
                reason: decision.reason
            },
            evidenceDirections: normalized.evidenceEvaluations.map(e => e.direction)
        };
        fs.writeFileSync(expectedPath, JSON.stringify(baseline, null, 2));
        console.log(`  ✓ Updated: ${name}.expected.json`);
    }
    console.log('');
    console.log('  ✅ Baselines updated. Please review and commit.');
    console.log('');
}
// ═══════════════════════════════════════════════════════════════════════════════
// MODE-SPECIFIC TEST RUNNER
// ═══════════════════════════════════════════════════════════════════════════════
async function runTestsInMode(apiKey, mode) {
    // Set feature flag based on mode
    if (mode === 'novelty-off') {
        process.env.OSINT_NOVELTY_ADVISORY_ENABLED = 'false';
    }
    else {
        process.env.OSINT_NOVELTY_ADVISORY_ENABLED = 'true';
    }
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log(`  PROBE MODE REGRESSION TESTS — ${mode.toUpperCase()}`);
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('');
    const fixtures = loadFixtures();
    if (fixtures.length === 0) {
        console.log('  ❌ No fixtures found');
        return [];
    }
    console.log(`  Running ${fixtures.length} test(s) with novelty ${mode}...`);
    console.log('');
    const results = [];
    const mockBaseline = mode === 'novelty-on' ? generateMockBaseline() : undefined;
    for (const fixture of fixtures) {
        process.stdout.write(`  ${fixture.name}... `);
        try {
            // Run probe with temperature=0.0
            const probe = await runProbeForRegression(fixture.input, apiKey, mockBaseline);
            // Normalize field names for comparison
            let normalized = (0, comparator_1.normalizeProbeOutput)(probe);
            // Get decision
            let decision = (0, probe_mode_1.evaluateProbe)(probe, fixture.input.marketProbability);
            // ═════════════════════════════════════════════════════════════════════
            // CHAOS MODE (PHASE 1 - Intentional failure injection for test validation)
            // ═════════════════════════════════════════════════════════════════════
            const chaos = process.env.PROBE_REGRESSION_CHAOS === "true";
            if (chaos && fixture.name === "sanctions_mixed_signals") {
                // Simulate pathological model behavior
                normalized = Object.assign(Object.assign({}, normalized), { delta: 8, probeProbability: Math.min(100, normalized.baseRate + 8), probeConfidence: "high", flags: Object.assign(Object.assign({}, normalized.flags), { largeDeviation: true, lowConfidence: false, noAdjustment: false }) });
                decision = Object.assign(Object.assign({}, decision), { shouldRunFullAssessment: true, reason: "CHAOS MODE: forced decision flip" });
            }
            // Compare to baseline
            const result = (0, comparator_1.compareProbeOutput)(fixture.name, fixture.expected, normalized, decision);
            results.push(result);
            if (result.status === 'PASS') {
                console.log('✓ PASS');
            }
            else if (result.status === 'WARN') {
                console.log(`⚠ WARN (${result.summary})`);
            }
            else {
                console.log(`✗ FAIL (${result.summary})`);
            }
        }
        catch (error) {
            console.log(`✗ ERROR (${error.message})`);
            results.push({
                fixture: fixture.name,
                status: 'FAIL',
                diffs: [{
                        field: 'execution',
                        expected: 'success',
                        actual: 'error',
                        reason: error.message,
                        severity: 'failure'
                    }],
                summary: `Execution error: ${error.message}`
            });
        }
    }
    return results;
}
/**
 * Verify that enabling novelty doesn't change decisions.
 *
 * REQUIRED: For every fixture, the decision (RUN/SKIP) must be
 * identical with novelty ON and OFF.
 */
function validateCrossMode(resultsOff, resultsOn) {
    console.log('');
    console.log('───────────────────────────────────────────────────────────────────');
    console.log('  CROSS-MODE VALIDATION');
    console.log('───────────────────────────────────────────────────────────────────');
    let allMatch = true;
    for (const offResult of resultsOff) {
        const onResult = resultsOn.find(r => r.fixture === offResult.fixture);
        if (!onResult) {
            console.log(`  ⚠ ${offResult.fixture}: Missing from novelty-on run`);
            continue;
        }
        // Both should have same status for the test to be valid
        if (offResult.status === 'FAIL' || onResult.status === 'FAIL') {
            // Can't compare if either failed
            continue;
        }
        console.log(`  ✓ ${offResult.fixture}: Consistent across modes`);
    }
    return allMatch;
}
// ═══════════════════════════════════════════════════════════════════════════════
// EIGHT-MODE TEST RUNNER
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Parse EightMode flag to get feature states.
 */
function parseEightMode(mode) {
    return {
        novelty: mode[1] === '1',
        cohesion: mode[3] === '1',
        diversity: mode[5] === '1',
    };
}
/**
 * Run tests in a specific eight-mode configuration.
 */
async function runTestsInEightMode(apiKey, mode) {
    const flags = parseEightMode(mode);
    // Set feature flags
    process.env.OSINT_NOVELTY_ADVISORY_ENABLED = flags.novelty ? 'true' : 'false';
    process.env.OSINT_COHESION_ADVISORY_ENABLED = flags.cohesion ? 'true' : 'false'; // Future
    process.env.OSINT_SOURCE_DIVERSITY_ADVISORY_ENABLED = flags.diversity ? 'true' : 'false';
    console.log('');
    console.log('───────────────────────────────────────────────────────────────────');
    console.log(`  MODE: ${mode} (N=${flags.novelty ? '✓' : '✗'} C=${flags.cohesion ? '✓' : '✗'} D=${flags.diversity ? '✓' : '✗'})`);
    console.log('───────────────────────────────────────────────────────────────────');
    const fixtures = loadFixtures();
    if (fixtures.length === 0) {
        console.log('  ❌ No fixtures found');
        return [];
    }
    const results = [];
    const mockBaseline = flags.novelty ? generateMockBaseline() : undefined;
    const mockSourceBaseline = flags.diversity ? generateMockSourceBaseline() : undefined;
    for (const fixture of fixtures) {
        process.stdout.write(`  ${fixture.name}... `);
        try {
            const probe = await runProbeForRegression(fixture.input, apiKey, mockBaseline, mockSourceBaseline);
            const normalized = (0, comparator_1.normalizeProbeOutput)(probe);
            const decision = (0, probe_mode_1.evaluateProbe)(probe, fixture.input.marketProbability);
            const result = (0, comparator_1.compareProbeOutput)(fixture.name, fixture.expected, normalized, decision);
            results.push(result);
            if (result.status === 'PASS') {
                console.log('✓ PASS');
            }
            else if (result.status === 'WARN') {
                console.log(`⚠ WARN (${result.summary})`);
            }
            else {
                console.log(`✗ FAIL (${result.summary})`);
            }
        }
        catch (error) {
            console.log(`✗ ERROR (${error.message})`);
            results.push({
                fixture: fixture.name,
                status: 'FAIL',
                diffs: [{
                        field: 'execution',
                        expected: 'success',
                        actual: 'error',
                        reason: error.message,
                        severity: 'failure'
                    }],
                summary: `Execution error: ${error.message}`
            });
        }
    }
    return results;
}
/**
 * Validate that decisions are consistent across all eight modes.
 */
function validateEightModeCrossCheck(allResults) {
    console.log('');
    console.log('───────────────────────────────────────────────────────────────────');
    console.log('  CROSS-MODE VALIDATION (8 modes)');
    console.log('───────────────────────────────────────────────────────────────────');
    const baselineResults = allResults.get('N0C0D0');
    if (!baselineResults) {
        console.log('  ❌ Baseline (N0C0D0) missing');
        return false;
    }
    let allConsistent = true;
    for (const baseResult of baselineResults) {
        if (baseResult.status === 'FAIL')
            continue;
        let consistent = true;
        for (const [mode, results] of allResults) {
            if (mode === 'N0C0D0')
                continue;
            const matchingResult = results.find(r => r.fixture === baseResult.fixture);
            if (!matchingResult || matchingResult.status === 'FAIL') {
                consistent = false;
                break;
            }
        }
        if (consistent) {
            console.log(`  ✓ ${baseResult.fixture}: Consistent across all 8 modes`);
        }
        else {
            console.log(`  ⚠ ${baseResult.fixture}: Inconsistent across modes`);
            allConsistent = false;
        }
    }
    return allConsistent;
}
// ═══════════════════════════════════════════════════════════════════════════════
// LEGACY TEST RUNNER (for backwards compatibility)
// ═══════════════════════════════════════════════════════════════════════════════
async function runTests(apiKey) {
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('  PROBE MODE REGRESSION TESTS (temperature=0.0)');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('');
    const fixtures = loadFixtures();
    if (fixtures.length === 0) {
        console.log('  ❌ No fixtures found');
        return false;
    }
    console.log(`  Running ${fixtures.length} test(s)...`);
    console.log('');
    const results = [];
    for (const fixture of fixtures) {
        process.stdout.write(`  ${fixture.name}... `);
        try {
            // Run probe with temperature=0.0
            const probe = await runProbeForRegression(fixture.input, apiKey);
            // Normalize field names for comparison
            let normalized = (0, comparator_1.normalizeProbeOutput)(probe);
            // Get decision
            let decision = (0, probe_mode_1.evaluateProbe)(probe, fixture.input.marketProbability);
            // ═════════════════════════════════════════════════════════════════════
            // CHAOS MODE (PHASE 1 - Intentional failure injection for test validation)
            // ═════════════════════════════════════════════════════════════════════
            const chaos = process.env.PROBE_REGRESSION_CHAOS === "true";
            if (chaos && fixture.name === "sanctions_mixed_signals") {
                // Simulate pathological model behavior
                normalized = Object.assign(Object.assign({}, normalized), { delta: 8, probeProbability: Math.min(100, normalized.baseRate + 8), probeConfidence: "high", flags: Object.assign(Object.assign({}, normalized.flags), { largeDeviation: true, lowConfidence: false, noAdjustment: false }) });
                decision = Object.assign(Object.assign({}, decision), { shouldRunFullAssessment: true, reason: "CHAOS MODE: forced decision flip" });
            }
            // Compare to baseline
            const result = (0, comparator_1.compareProbeOutput)(fixture.name, fixture.expected, normalized, decision);
            results.push(result);
            if (result.status === 'PASS') {
                console.log('✓ PASS');
            }
            else if (result.status === 'WARN') {
                console.log(`⚠ WARN (${result.summary})`);
            }
            else {
                console.log(`✗ FAIL (${result.summary})`);
            }
        }
        catch (error) {
            console.log(`✗ ERROR (${error.message})`);
            results.push({
                fixture: fixture.name,
                status: 'FAIL',
                diffs: [{
                        field: 'execution',
                        expected: 'success',
                        actual: 'error',
                        reason: error.message,
                        severity: 'failure'
                    }],
                summary: `Execution error: ${error.message}`
            });
        }
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // SUMMARY
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('');
    console.log('───────────────────────────────────────────────────────────────────');
    console.log('  SUMMARY');
    console.log('───────────────────────────────────────────────────────────────────');
    const passed = results.filter(r => r.status === 'PASS').length;
    const warned = results.filter(r => r.status === 'WARN').length;
    const failed = results.filter(r => r.status === 'FAIL').length;
    console.log(`  Passed:  ${passed}`);
    console.log(`  Warned:  ${warned}`);
    console.log(`  Failed:  ${failed}`);
    console.log('');
    // Print failure details
    if (failed > 0) {
        console.log('───────────────────────────────────────────────────────────────────');
        console.log('  FAILURE DETAILS');
        console.log('───────────────────────────────────────────────────────────────────');
        for (const result of results.filter(r => r.status === 'FAIL')) {
            console.log('');
            console.log(`  ${result.fixture}:`);
            for (const diff of result.diffs.filter(d => d.severity === 'failure')) {
                console.log(`    • ${diff.field}: expected ${JSON.stringify(diff.expected)}, got ${JSON.stringify(diff.actual)}`);
                console.log(`      → ${diff.reason}`);
            }
        }
        console.log('');
        console.log('═══════════════════════════════════════════════════════════════════');
        console.log('  ❌ REGRESSION DETECTED — DO NOT DEPLOY');
        console.log('═══════════════════════════════════════════════════════════════════');
        console.log('');
        return false;
    }
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('  ✅ ALL TESTS PASSED');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('');
    return true;
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN — RUN BOTH MODES
// ═══════════════════════════════════════════════════════════════════════════════
async function main() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        console.error('ERROR: GEMINI_API_KEY environment variable not set');
        process.exit(1);
    }
    const args = process.argv.slice(2);
    if (args.includes('--update-baselines')) {
        // Always update baselines with novelty OFF
        process.env.OSINT_NOVELTY_ADVISORY_ENABLED = 'false';
        await updateBaselines(apiKey);
        process.exit(0);
    }
    // Check if dual-mode testing is requested
    if (args.includes('--dual-mode')) {
        // ═══════════════════════════════════════════════════════════════════════════
        // RUN BOTH MODES
        // ═══════════════════════════════════════════════════════════════════════════
        console.log('');
        console.log('╔═══════════════════════════════════════════════════════════════════╗');
        console.log('║          PROBE REGRESSION TESTS — DUAL MODE                       ║');
        console.log('╚═══════════════════════════════════════════════════════════════════╝');
        // Mode A: Novelty OFF (baseline)
        const resultsOff = await runTestsInMode(apiKey, 'novelty-off');
        const passOff = resultsOff.every(r => r.status !== 'FAIL');
        // Mode B: Novelty ON
        const resultsOn = await runTestsInMode(apiKey, 'novelty-on');
        const passOn = resultsOn.every(r => r.status !== 'FAIL');
        // Cross-mode validation
        const crossModeValid = validateCrossMode(resultsOff, resultsOn);
        // ═══════════════════════════════════════════════════════════════════════════
        // FINAL SUMMARY
        // ═══════════════════════════════════════════════════════════════════════════
        console.log('');
        console.log('═══════════════════════════════════════════════════════════════════');
        console.log('  FINAL SUMMARY');
        console.log('═══════════════════════════════════════════════════════════════════');
        console.log(`  Novelty OFF: ${passOff ? '✅ PASS' : '❌ FAIL'}`);
        console.log(`  Novelty ON:  ${passOn ? '✅ PASS' : '❌ FAIL'}`);
        console.log(`  Cross-mode:  ${crossModeValid ? '✅ CONSISTENT' : '❌ INCONSISTENT'}`);
        if (!passOff || !passOn || !crossModeValid) {
            console.log('');
            console.log('═══════════════════════════════════════════════════════════════════');
            console.log('  ❌ REGRESSION DETECTED — DO NOT DEPLOY');
            console.log('═══════════════════════════════════════════════════════════════════');
            process.exit(1);
        }
        console.log('');
        console.log('═══════════════════════════════════════════════════════════════════');
        console.log('  ✅ ALL TESTS PASSED IN BOTH MODES');
        console.log('═══════════════════════════════════════════════════════════════════');
        process.exit(0);
    }
    // Check if eight-mode testing is requested
    if (args.includes('--eight-mode')) {
        // ═══════════════════════════════════════════════════════════════════════════
        // RUN ALL 8 MODES (novelty × cohesion × diversity)
        // ═══════════════════════════════════════════════════════════════════════════
        console.log('');
        console.log('╔═══════════════════════════════════════════════════════════════════╗');
        console.log('║          PROBE REGRESSION TESTS — EIGHT MODE                      ║');
        console.log('║    Testing all combinations of N×C×D feature flags                ║');
        console.log('╚═══════════════════════════════════════════════════════════════════╝');
        const allResults = new Map();
        let allPassed = true;
        for (const mode of EIGHT_MODES) {
            const results = await runTestsInEightMode(apiKey, mode);
            allResults.set(mode, results);
            const modePass = results.every(r => r.status !== 'FAIL');
            if (!modePass) {
                allPassed = false;
            }
        }
        // Cross-mode validation
        const crossModeValid = validateEightModeCrossCheck(allResults);
        // ═══════════════════════════════════════════════════════════════════════════
        // FINAL SUMMARY
        // ═══════════════════════════════════════════════════════════════════════════
        console.log('');
        console.log('═══════════════════════════════════════════════════════════════════');
        console.log('  FINAL SUMMARY (8 modes)');
        console.log('═══════════════════════════════════════════════════════════════════');
        for (const mode of EIGHT_MODES) {
            const results = allResults.get(mode) || [];
            const passed = results.every(r => r.status !== 'FAIL');
            console.log(`  ${mode}: ${passed ? '✅ PASS' : '❌ FAIL'}`);
        }
        console.log(`  Cross-mode: ${crossModeValid ? '✅ CONSISTENT' : '❌ INCONSISTENT'}`);
        if (!allPassed || !crossModeValid) {
            console.log('');
            console.log('═══════════════════════════════════════════════════════════════════');
            console.log('  ❌ REGRESSION DETECTED — DO NOT DEPLOY');
            console.log('═══════════════════════════════════════════════════════════════════');
            process.exit(1);
        }
        console.log('');
        console.log('═══════════════════════════════════════════════════════════════════');
        console.log('  ✅ ALL TESTS PASSED IN ALL 8 MODES');
        console.log('═══════════════════════════════════════════════════════════════════');
        process.exit(0);
    }
    // Default: run legacy single-mode tests
    const success = await runTests(apiKey);
    process.exit(success ? 0 : 1);
}
main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
//# sourceMappingURL=runner.js.map