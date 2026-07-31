/**
 * Direct probe test - bypasses HTTP endpoint
 */

const { runProbe, evaluateProbe, getBaseRate, inferMarketType } = require('./lib/modules/probe-mode');

async function testProbeDirect() {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (!geminiApiKey) throw new Error('GEMINI_API_KEY is not set');

  console.log('🧪 Testing probe directly...\n');

  // Test case 1: Ukraine ceasefire
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('Test 1: Ukraine Ceasefire (Low Signal)');
  console.log('═══════════════════════════════════════════════════════════════════\n');

  const question1 = "Will there be a ceasefire in Ukraine before March 2025?";
  const marketType1 = inferMarketType(question1);
  const baseRate1 = getBaseRate(marketType1);

  console.log(`Question: ${question1}`);
  console.log(`Market Type: ${marketType1}`);
  console.log(`Base Rate: ${baseRate1.rate}%`);
  console.log(`Base Rate Rationale: ${baseRate1.rationale}\n`);

  const probe1 = await runProbe({
    marketId: 'test-ukraine-ceasefire',
    question: question1,
    timeHorizon: '60 days',
    baseRatePrior: baseRate1.rate,
    baseRateRationale: baseRate1.rationale,
    evidencePacket: [
      {
        id: '1',
        timestamp: '2025-01-10T10:00:00Z',
        sourceType: 'official',
        reliabilityTier: 1,
        relevance: 'direct',
        summary: 'Ukrainian President reiterates no negotiations while Russian troops remain on Ukrainian territory.'
      },
      {
        id: '2',
        timestamp: '2025-01-11T08:00:00Z',
        sourceType: 'osint',
        reliabilityTier: 3,
        relevance: 'contextual',
        summary: 'Satellite imagery shows continued Russian military buildup in Belgorod region.'
      }
    ],
    marketProbability: 15
  }, geminiApiKey);

  const decision1 = evaluateProbe(probe1, 15);

  console.log('PROBE RESULT:');
  console.log(`  Base Rate: ${probe1.baseRate}%`);
  console.log(`  Delta: ${probe1.delta > 0 ? '+' : ''}${probe1.delta}pp`);
  console.log(`  Probe Probability: ${probe1.probeProbability}%`);
  console.log(`  Market Probability: 15%`);
  console.log(`  Confidence: ${probe1.probeConfidence}`);
  console.log(`\nFlags:`);
  console.log(`  Large Deviation: ${probe1.flags.largeDeviation ? 'YES' : 'No'}`);
  console.log(`  Market Disagreement: ${probe1.flags.marketDisagreement ? 'YES' : 'No'}`);
  console.log(`  Low Confidence: ${probe1.flags.lowConfidence ? 'YES' : 'No'}`);
  console.log(`  No Adjustment: ${probe1.flags.noAdjustment ? 'YES' : 'No'}`);
  console.log(`  Base Rate Overridden: ${probe1.flags.baseRateOverridden ? 'YES (INVALID!)' : 'No'}`);
  console.log(`\nDecision:`);
  console.log(`  Run Full Assessment: ${decision1.shouldRunFullAssessment ? 'YES ✅' : 'NO ❌'}`);
  console.log(`  Reason: ${decision1.reason}`);
  console.log(`\nEvidence Evaluations:`);
  probe1.evidenceEvaluations.forEach((ev, i) => {
    const arrow = ev.direction === 'up' ? '↑' : ev.direction === 'down' ? '↓' : '→';
    console.log(`  ${i + 1}. ${arrow} ${ev.direction.toUpperCase()}: ${ev.justification}`);
  });
  console.log(`\nDelta Rationale: ${probe1.deltaRationale}`);
  console.log(`\nPerformance:`);
  console.log(`  Runtime: ${probe1._runTimeMs}ms`);
  console.log(`  Est. Tokens: ${probe1._tokenEstimate}`);
  console.log(`  Est. Cost: ~$${(probe1._tokenEstimate / 1000000 * 0.075).toFixed(4)}`);
  console.log('');

  // Test case 2: Mixed signals
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('Test 2: US Sanctions (Mixed Signals)');
  console.log('═══════════════════════════════════════════════════════════════════\n');

  const question2 = "Will the US announce new sanctions on Russia before February 2025?";
  const marketType2 = inferMarketType(question2);
  const baseRate2 = getBaseRate(marketType2);

  console.log(`Question: ${question2}`);
  console.log(`Market Type: ${marketType2}`);
  console.log(`Base Rate: ${baseRate2.rate}%\n`);

  const probe2 = await runProbe({
    marketId: 'test-sanctions',
    question: question2,
    timeHorizon: '30 days',
    baseRatePrior: baseRate2.rate,
    baseRateRationale: baseRate2.rationale,
    evidencePacket: [
      {
        id: '1',
        timestamp: '2025-01-10T16:00:00Z',
        sourceType: 'official',
        reliabilityTier: 1,
        relevance: 'direct',
        summary: 'Treasury Secretary states administration is reviewing additional sanctions options.'
      },
      {
        id: '2',
        timestamp: '2025-01-11T10:00:00Z',
        sourceType: 'media',
        reliabilityTier: 2,
        relevance: 'direct',
        summary: 'WSJ reports business lobby pushing back on further sanctions, citing European concerns.'
      },
      {
        id: '3',
        timestamp: '2025-01-12T08:00:00Z',
        sourceType: 'expert',
        reliabilityTier: 2,
        relevance: 'indirect',
        summary: 'Think tank analysis suggests sanctions fatigue among allies may slow new measures.'
      }
    ],
    marketProbability: 30
  }, geminiApiKey);

  const decision2 = evaluateProbe(probe2, 30);

  console.log('PROBE RESULT:');
  console.log(`  Base Rate: ${probe2.baseRate}%`);
  console.log(`  Delta: ${probe2.delta > 0 ? '+' : ''}${probe2.delta}pp`);
  console.log(`  Probe Probability: ${probe2.probeProbability}%`);
  console.log(`  Market Probability: 30%`);
  console.log(`  Confidence: ${probe2.probeConfidence}`);
  console.log(`\nDecision:`);
  console.log(`  Run Full Assessment: ${decision2.shouldRunFullAssessment ? 'YES ✅' : 'NO ❌'}`);
  console.log(`  Reason: ${decision2.reason}`);
  console.log(`\nEvidence Evaluations:`);
  probe2.evidenceEvaluations.forEach((ev, i) => {
    const arrow = ev.direction === 'up' ? '↑' : ev.direction === 'down' ? '↓' : '→';
    console.log(`  ${i + 1}. ${arrow} ${ev.direction.toUpperCase()}: ${ev.justification}`);
  });
  console.log(`\nDelta Rationale: ${probe2.deltaRationale}`);
  console.log('');

  // Test case 3: No evidence
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('Test 3: No Evidence (Should Flag baseRateOverridden if delta != 0)');
  console.log('═══════════════════════════════════════════════════════════════════\n');

  const question3 = "Will Russia capture Kharkiv before April 2025?";
  const marketType3 = inferMarketType(question3);
  const baseRate3 = getBaseRate(marketType3);

  console.log(`Question: ${question3}`);
  console.log(`Market Type: ${marketType3}`);
  console.log(`Base Rate: ${baseRate3.rate}%\n`);

  const probe3 = await runProbe({
    marketId: 'test-territorial',
    question: question3,
    timeHorizon: '90 days',
    baseRatePrior: baseRate3.rate,
    baseRateRationale: baseRate3.rationale,
    evidencePacket: [],
    marketProbability: 8
  }, geminiApiKey);

  const decision3 = evaluateProbe(probe3, 8);

  console.log('PROBE RESULT:');
  console.log(`  Base Rate: ${probe3.baseRate}%`);
  console.log(`  Delta: ${probe3.delta > 0 ? '+' : ''}${probe3.delta}pp`);
  console.log(`  Probe Probability: ${probe3.probeProbability}%`);
  console.log(`  Confidence: ${probe3.probeConfidence}`);
  console.log(`\nFlags:`);
  console.log(`  Base Rate Overridden: ${probe3.flags.baseRateOverridden ? '❌ YES (INVALID!)' : '✅ No'}`);
  console.log(`\nDecision:`);
  console.log(`  Run Full Assessment: ${decision3.shouldRunFullAssessment ? 'YES ✅' : 'NO ❌'}`);
  console.log(`  Reason: ${decision3.reason}`);
  console.log('');

  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('✅ All tests complete!');
  console.log('═══════════════════════════════════════════════════════════════════');
}

testProbeDirect().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
