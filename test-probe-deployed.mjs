/**
 * Test probe endpoint with deployed function
 */

import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import fetch from 'node-fetch';

// Initialize Firebase Admin
const serviceAccount = JSON.parse(readFileSync('./functions/serviceAccountKey.json', 'utf8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

async function testProbeWithDeployedFunction() {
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

  // Get API key
  const apiKeysSnap = await db.ref('apiKeys').once('value');
  const apiKeys = apiKeysSnap.val();

  let testApiKey = null;
  if (apiKeys) {
    for (const [userId, userKeys] of Object.entries(apiKeys)) {
      for (const [keyId, keyData] of Object.entries(userKeys)) {
        if (keyData && keyData.key && keyData.scopes && keyData.scopes.assessments) {
          testApiKey = keyData.key;
          console.log(`🔑 Found API key: ${keyId}`);
          break;
        }
      }
      if (testApiKey) break;
    }
  }

  if (!testApiKey) {
    console.log('⚠️  No API key found - using test mode (may fail auth)');
  }

  // Call deployed probe endpoint
  console.log('🚀 Calling deployed probe endpoint...\n');

  const url = 'https://us-central1-anrtestmap.cloudfunctions.net/probeAssessment';

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(testApiKey && { 'Authorization': `Bearer ${testApiKey}` })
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
    if (result.probe.caveats && result.probe.caveats.length > 0) {
      console.log('Caveats:');
      result.probe.caveats.forEach((caveat, i) => {
        console.log(`  ${i + 1}. ${caveat}`);
      });
      console.log('');
    }
    console.log('Performance:');
    console.log(`  Estimated Tokens: ${result.probe._tokenEstimate}`);
    console.log(`  Runtime: ${result.probe._runTimeMs}ms`);
    console.log(`  Version: ${result.probe._probeVersion}`);
    console.log(`  Cost: ~$${(result.probe._tokenEstimate / 1000000 * 0.075).toFixed(4)}`);
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');

  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
    console.log(error.stack);
  }

  process.exit(0);
}

testProbeWithDeployedFunction().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
