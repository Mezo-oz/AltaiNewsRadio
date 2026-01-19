/**
 * PROBE MODE - HTTP ENDPOINT
 *
 * Lightweight pre-assessment probe endpoint.
 * Cost: ~$0.002 per probe vs ~$0.03 per full assessment
 */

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

    logger.info('[Probe] Starting', { region, marketId, question: market.question });

    // Build context
    const context = await buildAssessmentContext(region, market.question);

    // Get base rate
    const marketType = inferMarketType(market.question);
    const baseRate = getBaseRate(marketType);

    logger.info('[Probe] Base rate', { marketType, baseRate: baseRate.rate });

    // Build evidence packet from top 5 tier3 articles
    const evidencePacket = context.tier3Articles
      .slice(0, 5)
      .map((article, i) => ({
        id: String(i + 1),
        timestamp: new Date(article.publishedAt || article.fetchedAt).toISOString(),
        sourceType: 'osint' as const,
        reliabilityTier: 3 as const,
        relevance: 'direct' as const,
        summary: (article.fullText || article.title || '').slice(0, 300)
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

    // Evaluate decision
    const decision = evaluateProbe(probe, Math.round((market.probability || 0.5) * 100));

    logger.info('[Probe] Complete', {
      marketId,
      baseRate: probe.baseRate,
      delta: probe.delta,
      probeProbability: probe.probeProbability,
      confidence: probe.probeConfidence,
      shouldRunFull: decision.shouldRunFullAssessment,
      reason: decision.reason,
      flags: probe.flags
    });

    res.json({
      probe,
      decision,
      marketType,
      baseRate,
      evidenceCount: evidencePacket.length
    });

  } catch (error: any) {
    logger.error('[Probe] Failed', { error: error.message, stack: error.stack });
    res.status(500).json({ error: error.message || 'Probe failed' });
  }
});
