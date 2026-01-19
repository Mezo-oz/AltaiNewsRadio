# Probe Mode - Usage Guide

## Overview

Probe Mode is a lightweight pre-assessment system that validates reasoning quality before running expensive full assessments. It costs ~$0.002 per probe vs ~$0.03 per full V4 assessment (10-15x savings).

## Quick Start

### 1. Basic Usage

```typescript
import { runProbe, evaluateProbe, getBaseRate, inferMarketType } from './modules/probe-mode';

async function basicProbeExample(geminiApiKey: string) {
  // Step 1: Infer market type from question
  const question = "Will there be a ceasefire in Ukraine before March 2025?";
  const marketType = inferMarketType(question);
  // Returns: 'ceasefire_30d'

  // Step 2: Get historical base rate
  const baseRate = getBaseRate(marketType);
  // Returns: { rate: 8, rationale: "...", sources: [...] }

  // Step 3: Build evidence packet from your data
  const evidencePacket = [
    {
      id: '1',
      timestamp: '2025-01-10T10:00:00Z',
      sourceType: 'official',
      reliabilityTier: 1,
      relevance: 'direct',
      summary: 'Ukrainian President states no negotiations while Russian troops on Ukrainian territory.'
    },
    {
      id: '2',
      timestamp: '2025-01-11T14:00:00Z',
      sourceType: 'media',
      reliabilityTier: 2,
      relevance: 'indirect',
      summary: 'Reuters reports back-channel discussions between US and Russian officials.'
    }
  ];

  // Step 4: Run probe
  const probe = await runProbe({
    marketId: 'ukraine-ceasefire-march',
    question,
    timeHorizon: '60 days',
    endDate: '2025-03-01',
    baseRatePrior: baseRate.rate,
    baseRateRationale: baseRate.rationale,
    evidencePacket,
    marketProbability: 18  // Optional: current market price for comparison
  }, geminiApiKey);

  // Step 5: Evaluate whether to run full assessment
  const decision = evaluateProbe(probe, 18);

  console.log('Probe Result:', {
    baseRate: probe.baseRate,
    delta: probe.delta,
    probeProbability: probe.probeProbability,
    confidence: probe.probeConfidence,
    shouldRunFull: decision.shouldRunFullAssessment,
    reason: decision.reason
  });

  return { probe, decision };
}
```

### 2. Integration with Existing Assessment Pipeline

```typescript
import { runProbe, evaluateProbe, getBaseRate, inferMarketType } from './modules/probe-mode';
import { buildAssessmentContext } from './modules/assessment-data';
import { runV4Assessment } from './modules/deep-assessment-v4/assessment-runner';

async function assessWithProbe(
  region: string,
  marketId: string,
  geminiApiKey: string
) {
  const db = getDb();

  // 1. Fetch market data
  const marketSnap = await db.ref(`markets/${region}/${marketId}`).once('value');
  const market = marketSnap.val();

  if (!market) {
    throw new Error('Market not found');
  }

  // 2. Build context (existing function)
  const context = await buildAssessmentContext(region, market.question);

  // 3. Determine base rate
  const marketType = inferMarketType(market.question);
  const baseRate = getBaseRate(marketType);

  // 4. Convert tier3Articles to evidence packet (top 5 most recent)
  const evidencePacket = context.tier3Articles
    .slice(0, 5)
    .map((article, i) => ({
      id: String(i + 1),
      timestamp: article.publishedAt || article.fetchedAt,
      sourceType: 'osint' as const,
      reliabilityTier: 3 as const,
      relevance: 'direct' as const,
      summary: (article.fullText || article.title).slice(0, 300)
    }));

  // 5. Run probe (~$0.002)
  const probe = await runProbe({
    marketId,
    question: market.question,
    timeHorizon: market.timeHorizon || '30 days',
    endDate: market.endDate,
    baseRatePrior: baseRate.rate,
    baseRateRationale: baseRate.rationale,
    evidencePacket,
    marketProbability: Math.round((market.probability || 0.5) * 100)
  }, geminiApiKey);

  // 6. Evaluate probe result
  const decision = evaluateProbe(probe, Math.round((market.probability || 0.5) * 100));

  logger.info('[Probe] Decision', {
    marketId,
    baseRate: probe.baseRate,
    delta: probe.delta,
    probeProbability: probe.probeProbability,
    confidence: probe.probeConfidence,
    shouldRunFull: decision.shouldRunFullAssessment,
    reason: decision.reason
  });

  // 7. Conditionally run full assessment (~$0.03)
  if (decision.shouldRunFullAssessment) {
    logger.info('[Assessment] Running full V4 assessment');
    const fullAssessment = await runV4Assessment(context, geminiApiKey);

    return {
      probe,
      decision,
      fullAssessment,
      skipped: false
    };
  }

  logger.info('[Assessment] Skipped - saved ~$0.03');
  return {
    probe,
    decision,
    fullAssessment: null,
    skipped: true,
    reason: decision.reason
  };
}
```

### 3. Create a Probe Endpoint

Add this to `functions/src/modules/probe-mode/endpoint.ts`:

```typescript
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getDb, setCorsHeaders } from '../../utils';
import { requireApiKey } from '../../api/auth/requireApiKey';
import { buildAssessmentContext } from '../assessment-data';
import { runProbe, evaluateProbe, getBaseRate, inferMarketType } from './index';

const geminiApiKey = defineSecret('GEMINI_API_KEY');
const API_KEYS_FIRESTORE_DB_ID = defineSecret('API_KEYS_FIRESTORE_DB_ID');

export const probeAssessment = onRequest({
  cors: true,
  memory: '512MiB',
  timeoutSeconds: 60,
  secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const db = getDb();

  // API key auth
  const { scopes } = await requireApiKey(req);
  if (!scopes.assessments) {
    res.status(403).json({ error: "Missing scope: assessments" });
    return;
  }

  try {
    const { region, marketId } = req.body || req.query;
    if (!region || !marketId) {
      res.status(400).json({ error: 'Missing region or marketId' });
      return;
    }

    // Fetch market
    const marketSnap = await db.ref(`markets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();

    if (!market) {
      res.status(404).json({ error: 'Market not found' });
      return;
    }

    // Build context
    const context = await buildAssessmentContext(region, market.question);

    // Get base rate
    const marketType = inferMarketType(market.question);
    const baseRate = getBaseRate(marketType);

    // Build evidence packet
    const evidencePacket = context.tier3Articles
      .slice(0, 5)
      .map((article, i) => ({
        id: String(i + 1),
        timestamp: article.publishedAt || article.fetchedAt,
        sourceType: 'osint' as const,
        reliabilityTier: 3 as const,
        relevance: 'direct' as const,
        summary: (article.fullText || article.title).slice(0, 300)
      }));

    // Run probe
    const probe = await runProbe({
      marketId,
      question: market.question,
      timeHorizon: market.timeHorizon || '30 days',
      endDate: market.endDate,
      baseRatePrior: baseRate.rate,
      baseRateRationale: baseRate.rationale,
      evidencePacket,
      marketProbability: Math.round((market.probability || 0.5) * 100)
    }, geminiApiKey.value());

    // Evaluate
    const decision = evaluateProbe(probe, Math.round((market.probability || 0.5) * 100));

    res.json({
      probe,
      decision,
      marketType,
      baseRate
    });

  } catch (error: any) {
    logger.error('[Probe] Failed', { error: error.message });
    res.status(500).json({ error: error.message || 'Probe failed' });
  }
});
```

Then export it in `functions/src/index.ts`:

```typescript
export { probeAssessment } from './modules/probe-mode/endpoint';
```

## Decision Matrix

The probe automatically decides whether to run full assessment:

| Condition | Run Full? | Reason |
|-----------|-----------|--------|
| `baseRateOverridden` | ❌ REJECT | Delta without evidence (hallucinated) |
| `lowConfidence && noAdjustment` | ❌ No | Insufficient evidence |
| `largeDeviation` (│delta│ > 7) | ✅ Yes | Needs narrative explanation |
| `marketDisagreement` (>20pp) | ✅ Yes | Model vs market divergence |
| `probeConfidence >= moderate` | ✅ Yes | Sufficient signal |
| Otherwise | ❌ No | Save tokens |

## Probe Output Structure

```typescript
{
  marketId: "ukraine-ceasefire-march",
  baseRate: 8,                      // Historical base rate
  delta: 2,                         // Adjustment from evidence (-10 to +10)
  probeProbability: 10,             // baseRate + delta (NOT canonical)
  probeConfidence: "low",           // very_low | low | moderate | high

  evidenceEvaluations: [
    {
      id: "1",
      direction: "down",
      justification: "Official rejection reduces probability"
    }
  ],

  deltaRationale: "Why this delta size...",
  caveats: ["Back-channel reports unverified", ...],

  flags: {
    largeDeviation: false,
    marketDisagreement: false,
    lowConfidence: true,
    noAdjustment: false,
    baseRateOverridden: false
  },

  _probeVersion: "v1.1",
  _tokenEstimate: 650,
  _runTimeMs: 1243
}
```

## Available Base Rates

- `ceasefire_30d` (8%) - Ceasefire within 30 days
- `ceasefire_90d` (15%) - Ceasefire within 90 days
- `escalation_nuclear_threat` (2%) - Nuclear threat to use
- `territorial_capture_30d` (12%) - Territorial change in 30 days
- `leadership_change_90d` (5%) - Unscheduled leadership change
- `sanctions_new_package` (25%) - New sanctions package
- `diplomatic_breakthrough` (10%) - Diplomatic progress
- `major_offensive_30d` (20%) - Major offensive in 30 days
- `weapons_delivery_confirmed` (35%) - Weapons delivery on time
- `unknown_binary` (50%) - Default for unknown events

## Cost Tracking

```typescript
interface ProbeMetrics {
  totalProbes: number;
  totalFullAssessments: number;
  totalSkipped: number;
  tokensSaved: number;  // (skipped × 8000) - (skipped × 600)
  costSaved: number;    // tokensSaved × rate
}
```

## Best Practices

1. **Always run probe before full assessment** - 10-15x cost savings
2. **Use top 5 most relevant articles** - Probe caps at 5 evidence items
3. **Trust the decision logic** - It's calibrated to catch hallucinations
4. **Monitor flags** - `baseRateOverridden` = hallucinated reasoning
5. **Don't persist probeProbability** - It's a gate check, not canonical forecast
