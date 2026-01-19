/**
 * Test probe endpoint with a real market
 */

const admin = require('firebase-admin');
const fetch = require('node-fetch');

// Initialize Firebase Admin
const serviceAccount = require('./functions/serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

async function testProbeEndpoint() {
  console.log('🔍 Finding a market to test...\n');

  // Get list of regions
  const regionsSnap = await db.ref('markets').once('value');
  const regions = regionsSnap.val();

  if (!regions) {
    console.log('❌ No markets found in database');
    return;
  }

  // Find first available market
  let testMarket = null;
  let testRegion = null;
  let testMarketId = null;

  for (const [region, markets] of Object.entries(regions)) {
    if (markets && typeof markets === 'object') {
      for (const [marketId, market] of Object.entries(markets)) {
        if (market && market.question) {
          testMarket = market;
          testRegion = region;
          testMarketId = marketId;
          break;
        }
      }
      if (testMarket) break;
    }
  }

  if (!testMarket) {
    console.log('❌ No valid markets found');
    return;
  }

  console.log('📊 Selected Market:');
  console.log(`   Region: ${testRegion}`);
  console.log(`   ID: ${testMarketId}`);
  console.log(`   Question: ${testMarket.question}`);
  console.log(`   Current Probability: ${Math.round((testMarket.probability || 0) * 100)}%`);
  console.log('');

  // Call probe endpoint
  console.log('🚀 Calling probe endpoint...\n');

  try {
    const response = await fetch('http://localhost:5001/anrtestmap/us-central1/probeAssessment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-key' // You'll need a valid API key
      },
      body: JSON.stringify({
        region: testRegion,
        marketId: testMarketId
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`❌ HTTP ${response.status}: ${errorText}`);
      return;
    }

    const result = await response.json();

    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('  PROBE RESULT');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('');
    console.log(`Market Type:         ${result.marketType}`);
    console.log(`Base Rate:           ${result.baseRate.rate}%`);
    console.log(`Base Rate Source:    ${result.baseRate.rationale}`);
    console.log('');
    console.log(`Evidence Items:      ${result.evidenceCount}`);
    console.log('');
    console.log(`Delta:               ${result.probe.delta > 0 ? '+' : ''}${result.probe.delta}pp`);
    console.log(`Probe Probability:   ${result.probe.probeProbability}% (base ${result.probe.baseRate}% + ${result.probe.delta}pp)`);
    console.log(`Market Probability:  ${Math.round((testMarket.probability || 0) * 100)}%`);
    console.log(`Confidence:          ${result.probe.probeConfidence}`);
    console.log('');
    console.log('Flags:');
    console.log(`  Large Deviation:     ${result.probe.flags.largeDeviation ? '⚠️  YES' : '✓ No'}`);
    console.log(`  Market Disagreement: ${result.probe.flags.marketDisagreement ? '⚠️  YES' : '✓ No'}`);
    console.log(`  Low Confidence:      ${result.probe.flags.lowConfidence ? '⚠️  YES' : '✓ No'}`);
    console.log(`  No Adjustment:       ${result.probe.flags.noAdjustment ? '⚠️  YES' : '✓ No'}`);
    console.log(`  Base Rate Override:  ${result.probe.flags.baseRateOverridden ? '❌ YES (INVALID)' : '✓ No'}`);
    console.log('');
    console.log('Decision:');
    console.log(`  Run Full Assessment: ${result.decision.shouldRunFullAssessment ? '✅ YES' : '❌ NO'}`);
    console.log(`  Reason: ${result.decision.reason}`);
    console.log('');
    console.log('Evidence Evaluations:');
    result.probe.evidenceEvaluations.forEach((ev, i) => {
      const arrow = ev.direction === 'up' ? '↑' : ev.direction === 'down' ? '↓' : '→';
      console.log(`  ${i + 1}. ${arrow} ${ev.direction.toUpperCase()}: ${ev.justification}`);
    });
    console.log('');
    console.log('Delta Rationale:');
    console.log(`  ${result.probe.deltaRationale}`);
    console.log('');
    console.log('Caveats:');
    result.probe.caveats.forEach((caveat, i) => {
      console.log(`  ${i + 1}. ${caveat}`);
    });
    console.log('');
    console.log('Performance:');
    console.log(`  Estimated Tokens: ${result.probe._tokenEstimate}`);
    console.log(`  Runtime: ${result.probe._runTimeMs}ms`);
    console.log(`  Version: ${result.probe._probeVersion}`);
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');

  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }

  process.exit(0);
}

testProbeEndpoint().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
