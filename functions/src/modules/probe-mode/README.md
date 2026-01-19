# Probe Mode - Quick Start

## What is Probe Mode?

A lightweight pre-assessment system that costs ~$0.002 (vs ~$0.03 for full V4 assessment). It validates reasoning quality before running expensive full assessments.

**Use probe before every full assessment to save 10-15x on tokens.**

## How to Use

### Option 1: HTTP Endpoint (Easiest)

The endpoint is already deployed at `probeAssessment`:

```bash
# Call the probe endpoint
POST https://your-project.cloudfunctions.net/probeAssessment
{
  "region": "ukraine",
  "marketId": "market-123"
}

# Returns:
{
  "probe": {
    "marketId": "market-123",
    "baseRate": 8,
    "delta": 2,
    "probeProbability": 10,
    "probeConfidence": "low",
    "evidenceEvaluations": [...],
    "deltaRationale": "...",
    "caveats": [...],
    "flags": {...}
  },
  "decision": {
    "shouldRunFullAssessment": false,
    "reason": "Low confidence + no delta = insufficient evidence",
    "flags": {...}
  },
  "marketType": "ceasefire_30d",
  "baseRate": {...}
}
```

### Option 2: Programmatic Usage

```typescript
import { runProbe, evaluateProbe, getBaseRate, inferMarketType } from './modules/probe-mode';

async function assessWithProbe(region: string, marketId: string, geminiApiKey: string) {
  // 1. Get market data
  const market = await getMarket(region, marketId);

  // 2. Get base rate
  const marketType = inferMarketType(market.question);
  const baseRate = getBaseRate(marketType);

  // 3. Prepare evidence (max 5 items)
  const evidencePacket = articles.slice(0, 5).map((a, i) => ({
    id: String(i + 1),
    timestamp: new Date(a.publishedAt).toISOString(),
    sourceType: 'osint',
    reliabilityTier: 3,
    relevance: 'direct',
    summary: a.fullText.slice(0, 300)
  }));

  // 4. Run probe (~$0.002)
  const probe = await runProbe({
    marketId,
    question: market.question,
    timeHorizon: '30 days',
    baseRatePrior: baseRate.rate,
    baseRateRationale: baseRate.rationale,
    evidencePacket,
    marketProbability: Math.round(market.probability * 100)
  }, geminiApiKey);

  // 5. Evaluate decision
  const decision = evaluateProbe(probe, Math.round(market.probability * 100));

  // 6. Conditionally run full assessment
  if (decision.shouldRunFullAssessment) {
    return await runV4Assessment(context, geminiApiKey);
  } else {
    console.log('Skipped full assessment - saved ~$0.03');
    return { probe, decision, skipped: true };
  }
}
```

### Option 3: Integration with opsRunAssessments

Add probe gate to your ops assessment flow:

```typescript
// In opsRunAssessments.ts or similar
import { runProbe, evaluateProbe, getBaseRate, inferMarketType } from '../modules/probe-mode';

async function assessMarket(region: string, marketId: string, geminiApiKey: string) {
  const context = await buildAssessmentContext(region, market.question);

  // Run probe first
  const marketType = inferMarketType(market.question);
  const baseRate = getBaseRate(marketType);

  const probe = await runProbe({
    marketId,
    question: market.question,
    timeHorizon: '30 days',
    baseRatePrior: baseRate.rate,
    baseRateRationale: baseRate.rationale,
    evidencePacket: buildEvidencePacket(context),
    marketProbability: Math.round(market.probability * 100)
  }, geminiApiKey);

  const decision = evaluateProbe(probe);

  if (!decision.shouldRunFullAssessment) {
    logger.info('[Probe] Skipping full assessment', { reason: decision.reason });
    return { probe, decision, skipped: true };
  }

  // Only run expensive V4 if probe says it's worth it
  const assessment = await runV4Assessment(context, geminiApiKey);
  return { probe, decision, assessment, skipped: false };
}
```

## Understanding the Output

### Probe Flags

```typescript
{
  largeDeviation: false,        // |delta| > 7pp
  marketDisagreement: false,    // |probe - market| > 20pp
  lowConfidence: true,          // very_low or low confidence
  noAdjustment: false,          // delta === 0
  baseRateOverridden: false     // ⚠️ CRITICAL: hallucinated reasoning
}
```

**If `baseRateOverridden` is true, the probe is INVALID** (model applied delta without evaluating evidence).

### Decision Logic (Option B: Compound Gate)

| Condition | Run Full Assessment? |
|-----------|---------------------|
| `baseRateOverridden` | ❌ REJECT |
| `lowConfidence && noAdjustment` | ❌ No |
| `largeDeviation` (>7pp) | ✅ Yes |
| `marketDisagreement` (>20pp) | ✅ Yes |
| `high` confidence | ✅ Yes |
| `moderate` confidence AND (`|delta|` ≥ 3pp OR `marketDisagreement`) | ✅ Yes |
| `moderate` confidence BUT weak signal | ❌ No (saves ~$0.028) |
| Otherwise | ❌ No |

### Compound Gate Rationale

The compound gate for moderate confidence protects against:
- **Confidence inflation**: Model drift increasing "moderate" assignments over time
- **Weak signal waste**: Spending $0.03 on tiny deltas (e.g., moderate + delta=1pp)
- **Cost creep**: 15-30% spend increase from subtle behavioral changes

While preserving:
- All meaningful assessments (|delta| ≥ 3pp shows real signal)
- Market disagreement cases (always worth investigating)
- High confidence cases (always run regardless of delta)

## Available Base Rates

The system knows these market types:

- `ceasefire_30d` (8%) / `ceasefire_90d` (15%)
- `escalation_nuclear_threat` (2%)
- `territorial_capture_30d` (12%)
- `leadership_change_90d` (5%)
- `sanctions_new_package` (25%)
- `diplomatic_breakthrough` (10%)
- `major_offensive_30d` (20%)
- `weapons_delivery_confirmed` (35%)
- `unknown_binary` (50%) - default fallback

## Cost Savings Example

**Scenario: 100 markets assessed daily**

Without probe:
- 100 × $0.03 = **$3.00/day**
- $90/month

With probe (assume 60% skipped):
- 100 × $0.002 (probe) = $0.20
- 40 × $0.03 (full) = $1.20
- **$1.40/day** = $42/month
- **Savings: $48/month (53%)**

## Deploy

The endpoint is already exported in `functions/src/index.ts` and will deploy with:

```bash
firebase deploy --only functions:probeAssessment
```

## Next Steps

See [USAGE.md](./USAGE.md) for comprehensive examples and integration patterns.
