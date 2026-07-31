/**
 * Demonstration: Compound gate protects against confidence inflation
 */

const { runProbe, evaluateProbe, getBaseRate, inferMarketType } = require('./lib/modules/probe-mode');

async function demonstrateCompoundGate() {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (!geminiApiKey) throw new Error('GEMINI_API_KEY is not set');

  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('COMPOUND GATE DEMONSTRATION');
  console.log('═══════════════════════════════════════════════════════════════════\n');
  console.log('This demonstrates how the compound gate protects against');
  console.log('confidence inflation waste.\n');

  // Hypothetical case: moderate confidence, tiny delta
  console.log('Hypothetical Scenario:');
  console.log('  Moderate confidence BUT delta = +1pp');
  console.log('  (This could happen with future model drift/inflation)\n');

  console.log('OLD RULE: confidence ≥ moderate → RUN FULL');
  console.log('  Result: RUN FULL (~$0.03 wasted on weak signal)\n');

  console.log('NEW RULE (OPTION B): confidence ≥ moderate AND (|delta| ≥ 3 OR marketDisagreement)');
  console.log('  Result: SKIP (saves ~$0.028!)\n');

  console.log('───────────────────────────────────────────────────────────────────\n');

  // Real test showing the gate in action
  console.log('REAL TEST: Verify compound gate behavior\n');

  const question = "Will peace talks begin in Ukraine before February 2025?";
  const marketType = inferMarketType(question);
  const baseRate = getBaseRate(marketType);

  console.log(`Question: ${question}`);
  console.log(`Base Rate: ${baseRate.rate}%\n`);

  const probe = await runProbe({
    marketId: 'compound-gate-test',
    question,
    timeHorizon: '30 days',
    baseRatePrior: baseRate.rate,
    baseRateRationale: baseRate.rationale,
    evidencePacket: [
      {
        id: '1',
        timestamp: '2025-01-12T10:00:00Z',
        sourceType: 'media',
        reliabilityTier: 2,
        relevance: 'indirect',
        summary: 'Anonymous diplomatic sources suggest exploratory contacts between parties.'
      }
    ],
    marketProbability: 10
  }, geminiApiKey);

  const decision = evaluateProbe(probe, 10);

  console.log('PROBE RESULT:');
  console.log(`  Confidence: ${probe.probeConfidence}`);
  console.log(`  Delta: ${probe.delta > 0 ? '+' : ''}${probe.delta}pp`);
  console.log(`  |Delta|: ${Math.abs(probe.delta)}pp`);
  console.log(`  Market Disagreement: ${probe.flags.marketDisagreement ? 'YES' : 'No'}\n`);

  console.log('COMPOUND GATE EVALUATION:');
  console.log(`  Is confidence ≥ moderate? ${probe.probeConfidence === 'moderate' || probe.probeConfidence === 'high' ? 'YES' : 'No'}`);
  console.log(`  Is |delta| ≥ 3pp? ${Math.abs(probe.delta) >= 3 ? 'YES' : 'No'}`);
  console.log(`  Is marketDisagreement? ${probe.flags.marketDisagreement ? 'YES' : 'No'}`);

  if (probe.probeConfidence === 'moderate') {
    const passes = Math.abs(probe.delta) >= 3 || probe.flags.marketDisagreement;
    console.log(`\n  → Compound gate: ${passes ? 'PASS (run full)' : 'FAIL (skip)'}`);
  }

  console.log(`\nDECISION: ${decision.shouldRunFullAssessment ? 'RUN FULL ✅' : 'SKIP ❌'}`);
  console.log(`REASON: ${decision.reason}\n`);

  if (!decision.shouldRunFullAssessment && (probe.probeConfidence === 'moderate' || probe.probeConfidence === 'high')) {
    console.log('💰 COST SAVED: ~$0.028 (compound gate blocked weak signal)\n');
  }

  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('KEY INSIGHT');
  console.log('═══════════════════════════════════════════════════════════════════\n');
  console.log('The compound gate requires BOTH:');
  console.log('  1. Quality signal (moderate+ confidence)');
  console.log('  2. Magnitude signal (|delta| ≥ 3pp OR market disagreement)\n');
  console.log('This protects against:');
  console.log('  ✓ Confidence inflation over time');
  console.log('  ✓ Wasteful spending on weak signals');
  console.log('  ✓ Model drift increasing costs 15-30%\n');
  console.log('While preserving:');
  console.log('  ✓ All meaningful assessments');
  console.log('  ✓ Signal quality filtering');
  console.log('  ✓ Cost discipline\n');
  console.log('═══════════════════════════════════════════════════════════════════');
}

demonstrateCompoundGate().catch(err => {
  console.error('Demo failed:', err);
  process.exit(1);
});
