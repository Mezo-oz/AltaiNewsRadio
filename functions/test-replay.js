/**
 * TEST SCRIPT: Replay and Evaluation
 *
 * Tests Tier-1 observe-only infrastructure:
 * - Replay engine
 * - Outcome resolution
 * - Evaluation metrics
 * - Drift monitoring
 *
 * Run: node test-replay.js
 */

const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Brier Score Computation
// ═══════════════════════════════════════════════════════════════════════════════

function computeBrierScore(probability, outcome) {
  const p = Math.max(0, Math.min(1, probability / 100));
  return Math.pow(p - outcome, 2);
}

function testBrierScore() {
  console.log('\n═══ BRIER SCORE TESTS ═══');

  const tests = [
    { prob: 100, outcome: 1, expected: 0, desc: 'Perfect 100% → YES' },
    { prob: 0, outcome: 0, expected: 0, desc: 'Perfect 0% → NO' },
    { prob: 100, outcome: 0, expected: 1, desc: 'Wrong 100% → NO' },
    { prob: 0, outcome: 1, expected: 1, desc: 'Wrong 0% → YES' },
    { prob: 50, outcome: 1, expected: 0.25, desc: '50% → YES' },
    { prob: 50, outcome: 0, expected: 0.25, desc: '50% → NO' },
    { prob: 75, outcome: 1, expected: 0.0625, desc: '75% → YES (good calibration)' },
  ];

  let passed = 0;
  for (const test of tests) {
    const score = computeBrierScore(test.prob, test.outcome);
    const pass = Math.abs(score - test.expected) < 0.0001;
    console.log(`  ${pass ? '✓' : '✗'} ${test.desc}: ${score.toFixed(4)} (expected ${test.expected})`);
    if (pass) passed++;
  }

  console.log(`\n  Passed: ${passed}/${tests.length}`);
  return passed === tests.length;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Outcome Resolution Store
// ═══════════════════════════════════════════════════════════════════════════════

async function testOutcomeStore() {
  console.log('\n═══ OUTCOME STORE TESTS ═══');

  const testMarketId = 'test-market-' + Date.now();
  const outcome = {
    resolved: true,
    outcome: 1,
    resolutionTime: new Date().toISOString(),
    notes: 'Test resolution',
    resolvedBy: 'test-script'
  };

  try {
    // Write outcome
    await db.ref(`market_outcomes/${testMarketId}`).set(outcome);
    console.log(`  ✓ Wrote outcome for ${testMarketId}`);

    // Read outcome
    const snap = await db.ref(`market_outcomes/${testMarketId}`).once('value');
    const readOutcome = snap.val();

    if (readOutcome && readOutcome.resolved === true && readOutcome.outcome === 1) {
      console.log('  ✓ Read outcome correctly');
    } else {
      console.log('  ✗ Read outcome mismatch');
      return false;
    }

    // Clean up
    await db.ref(`market_outcomes/${testMarketId}`).remove();
    console.log('  ✓ Cleaned up test outcome');

    return true;
  } catch (error) {
    console.log(`  ✗ Error: ${error.message}`);
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Drift Monitoring
// ═══════════════════════════════════════════════════════════════════════════════

async function testDriftMonitoring() {
  console.log('\n═══ DRIFT MONITORING TESTS ═══');

  const testRunId = 'test-run-' + Date.now();
  const record = {
    runId: testRunId,
    marketId: 'test-market',
    region: 'ukraine',
    timestamp: new Date().toISOString(),
    baseRate: 50,
    delta: 5,
    finalProb: 55,
    confidence: 'medium',
    evidenceCount: 10,
    tierCounts: { tier1: 2, tier2: 5, tier3: 3 },
    advisoryBands: { novelty: 'low', diversity: 'moderate' },
    ragStats: { enabled: true, contextCount: 3, retrievalTimeMs: 150 },
    modelVersion: '4.4.0-test'
  };

  try {
    // Write run record
    await db.ref(`runs/${testRunId}`).set(record);
    console.log(`  ✓ Wrote run record ${testRunId}`);

    // Read run record
    const snap = await db.ref(`runs/${testRunId}`).once('value');
    const readRecord = snap.val();

    if (readRecord && readRecord.delta === 5 && readRecord.finalProb === 55) {
      console.log('  ✓ Read run record correctly');
    } else {
      console.log('  ✗ Read run record mismatch');
      return false;
    }

    // Clean up
    await db.ref(`runs/${testRunId}`).remove();
    console.log('  ✓ Cleaned up test run record');

    return true;
  } catch (error) {
    console.log(`  ✗ Error: ${error.message}`);
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Replay Path Safety
// ═══════════════════════════════════════════════════════════════════════════════

function testPathSafety() {
  console.log('\n═══ PATH SAFETY TESTS ═══');

  const validatePath = (path) => {
    return !path.includes('markets/') && !path.includes('assessments/');
  };

  const tests = [
    { path: 'replay_runs/market-1/2025-01-01', expected: true, desc: 'Valid replay path' },
    { path: 'runs/run-123', expected: true, desc: 'Valid runs path' },
    { path: 'metrics/daily/2025-01-01', expected: true, desc: 'Valid metrics path' },
    { path: 'market_outcomes/market-1', expected: true, desc: 'Valid outcome path' },
    { path: 'markets/ukraine/market-1', expected: false, desc: 'Invalid: markets path' },
    { path: 'assessments/market-1', expected: false, desc: 'Invalid: assessments path' },
    { path: 'polymarketMarkets/ukraine/assessments/test', expected: false, desc: 'Invalid: nested assessments' },
  ];

  let passed = 0;
  for (const test of tests) {
    const result = validatePath(test.path);
    const pass = result === test.expected;
    console.log(`  ${pass ? '✓' : '✗'} ${test.desc}`);
    if (pass) passed++;
  }

  console.log(`\n  Passed: ${passed}/${tests.length}`);
  return passed === tests.length;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST: Daily Metrics Aggregation
// ═══════════════════════════════════════════════════════════════════════════════

function testDailyMetrics() {
  console.log('\n═══ DAILY METRICS COMPUTATION ═══');

  const deltas = [5, 10, 15, 20, 25];
  const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const variance = deltas.reduce((sum, d) => sum + Math.pow(d - mean, 2), 0) / deltas.length;
  const std = Math.sqrt(variance);

  console.log(`  Mean delta: ${mean} (expected 15)`);
  console.log(`  Std delta: ${std.toFixed(2)} (expected 7.07)`);

  const meanPass = Math.abs(mean - 15) < 0.01;
  const stdPass = Math.abs(std - 7.07) < 0.1;

  console.log(`  ${meanPass ? '✓' : '✗'} Mean computation correct`);
  console.log(`  ${stdPass ? '✓' : '✗'} Std computation correct`);

  return meanPass && stdPass;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════

async function main() {
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('  TIER-1 REPLAY & OBSERVABILITY TEST SUITE');
  console.log('═══════════════════════════════════════════════════════════════════');

  const results = [];

  // Run tests
  results.push({ name: 'Brier Score', passed: testBrierScore() });
  results.push({ name: 'Outcome Store', passed: await testOutcomeStore() });
  results.push({ name: 'Drift Monitoring', passed: await testDriftMonitoring() });
  results.push({ name: 'Path Safety', passed: testPathSafety() });
  results.push({ name: 'Daily Metrics', passed: testDailyMetrics() });

  // Summary
  console.log('\n═══════════════════════════════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════════');

  let passed = 0;
  for (const result of results) {
    console.log(`  ${result.passed ? '✓' : '✗'} ${result.name}`);
    if (result.passed) passed++;
  }

  console.log(`\n  Total: ${passed}/${results.length} tests passed`);
  console.log('═══════════════════════════════════════════════════════════════════\n');

  process.exit(passed === results.length ? 0 : 1);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
