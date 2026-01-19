/**
 * Simple probe endpoint test with hardcoded market
 */

async function testProbe() {
  // Use a known market - you can change these values
  const testRegion = 'ukraine';
  const testMarketId = 'probe-test-1';

  console.log('🚀 Testing probe endpoint...\n');
  console.log(`Region: ${testRegion}`);
  console.log(`Market ID: ${testMarketId}`);
  console.log('');

  const url = 'https://us-central1-anrtestmap.cloudfunctions.net/probeAssessment';

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-probe-d84faacb53d3305237a95dfbebc8f9c8'
      },
      body: JSON.stringify({
        region: testRegion,
        marketId: testMarketId
      })
    });

    console.log(`📡 Response status: ${response.status}\n`);

    const text = await response.text();

    if (!response.ok) {
      console.log(`❌ Error response:\n${text}`);
      return;
    }

    const result = JSON.parse(text);

    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('  PROBE RESULT');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('');
    console.log(`Market Type:         ${result.marketType}`);
    console.log(`Base Rate:           ${result.baseRate.rate}%`);
    console.log(`Base Rate Source:    ${result.baseRate.rationale.substring(0, 80)}...`);
    console.log('');
    console.log(`Evidence Items:      ${result.evidenceCount}`);
    console.log('');
    console.log(`Delta:               ${result.probe.delta > 0 ? '+' : ''}${result.probe.delta}pp`);
    console.log(`Probe Probability:   ${result.probe.probeProbability}%`);
    console.log(`Confidence:          ${result.probe.probeConfidence}`);
    console.log('');
    console.log('Flags:');
    console.log(`  Large Deviation:     ${result.probe.flags.largeDeviation ? '⚠️  YES' : '✓ No'}`);
    console.log(`  Market Disagreement: ${result.probe.flags.marketDisagreement ? '⚠️  YES' : '✓ No'}`);
    console.log(`  Low Confidence:      ${result.probe.flags.lowConfidence ? '⚠️  YES' : '✓ No'}`);
    console.log(`  No Adjustment:       ${result.probe.flags.noAdjustment ? '⚠️  YES' : '✓ No'}`);
    console.log(`  Base Rate Override:  ${result.probe.flags.baseRateOverridden ? '❌ YES' : '✓ No'}`);
    console.log('');
    console.log('Decision:');
    console.log(`  Run Full Assessment: ${result.decision.shouldRunFullAssessment ? '✅ YES' : '❌ NO'}`);
    console.log(`  Reason: ${result.decision.reason}`);
    console.log('');
    console.log('Evidence Evaluations:');
    result.probe.evidenceEvaluations.forEach((ev, i) => {
      const arrow = ev.direction === 'up' ? '↑' : ev.direction === 'down' ? '↓' : '→';
      console.log(`  ${i + 1}. ${arrow} ${ev.justification}`);
    });
    console.log('');
    console.log('Delta Rationale:');
    console.log(`  ${result.probe.deltaRationale}`);
    console.log('');
    console.log('Performance:');
    console.log(`  Runtime: ${result.probe._runTimeMs}ms`);
    console.log(`  Est. Tokens: ${result.probe._tokenEstimate}`);
    console.log(`  Est. Cost: ~$${(result.probe._tokenEstimate / 1000000 * 0.075).toFixed(4)}`);
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');

  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
}

testProbe();
