/**
 * DEEP ASSESSMENT V4 - HTTP ENDPOINTS
 * 
 * Firebase Cloud Function endpoints for V4 assessments.
 * 
 * @version 4.4
 */

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getDb, setCorsHeaders } from '../../utils';
import { requireApiKey } from '../../api/auth/requireApiKey';
import { checkActiveSubscription } from '../../middleware/require-subscription';
import { buildAssessmentContext, formatContextForBLUF } from '../assessment-data';
import { checkTemporalValidity, createPastDatedMarketResponse } from '../temporal-validity-guard';
import { 
  evaluatePrecursorGate, 
  logPrecursorGateResult, 
  createPrecursorAbstentionResponse,
  getPrecursorBounds 
} from '../precursor';

import { runV4Assessment } from './assessment-runner';
import { generateFallbackForecast, FallbackAbstentionResult } from './fallback-generator';
import { inferMarketType, extractPrimaryActor, inferActorFromRegion, scrubNonFiniteNumbers } from './market-utils';
import { checkPreAssessmentAbstention } from './abstention-gate';
import { recordAssessmentRun } from '../replay';

const geminiApiKey = defineSecret('GEMINI_API_KEY');
const API_KEYS_FIRESTORE_DB_ID = defineSecret('API_KEYS_FIRESTORE_DB_ID');
const openaiApiKey = defineSecret('OPENAI_API_KEY');  // For RAG embeddings

// ═══════════════════════════════════════════════════════════════════════════════
// SINGLE ASSESSMENT ENDPOINT
// ═══════════════════════════════════════════════════════════════════════════════

export const deepAssessV4 = onRequest({
  cors: true,
  memory: '1GiB',
  timeoutSeconds: 180,
  secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID, openaiApiKey]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const db = getDb();
  
  // API key auth
  const { scopes, userId } = await requireApiKey(req);
  if (!scopes.assessments) {
    res.status(403).json({ error: "Missing scope: assessments" });
    return;
  }
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 PRO ENFORCEMENT: Require active subscription
  // ═══════════════════════════════════════════════════════════════════════════════
  const subscriptionCheck = await checkActiveSubscription(userId);
  if (!subscriptionCheck.authorized) {
    logger.warn('[deepAssessV4] Pro access denied', { userId, status: subscriptionCheck.status });
    res.status(403).json({
      error: 'Subscription required',
      message: 'Active Pro subscription required for deep assessments',
      subscriptionStatus: subscriptionCheck.status
    });
    return;
  }
  // ═══════════════════════════════════════════════════════════════════════════════

  try {
    const { region, marketId } = req.body || req.query;
    if (!region || !marketId) {
      res.status(400).json({ error: 'Missing region or marketId' });
      return;
    }

    const result = await runSingleAssessment(db, region, marketId, geminiApiKey.value());
    res.json(result);
  } catch (error: any) {
    logger.error('[V4] Assessment failed', { error: error.message });
    res.status(500).json({ error: error.message || 'Assessment failed' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// BATCH ASSESSMENT ENDPOINT
// ═══════════════════════════════════════════════════════════════════════════════

export const batchDeepAssessV4 = onRequest({
  cors: true,
  memory: '2GiB',
  timeoutSeconds: 540,
  secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID, openaiApiKey]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const db = getDb();
  
  // API key auth
  const { scopes, userId } = await requireApiKey(req);
  if (!scopes.assessments) {
    res.status(403).json({ error: "Missing scope: assessments" });
    return;
  }
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 PRO ENFORCEMENT: Require active subscription
  // ═══════════════════════════════════════════════════════════════════════════════
  const subscriptionCheck = await checkActiveSubscription(userId);
  if (!subscriptionCheck.authorized) {
    logger.warn('[batchDeepAssessV4] Pro access denied', { userId, status: subscriptionCheck.status });
    res.status(403).json({
      error: 'Subscription required',
      message: 'Active Pro subscription required for batch assessments',
      subscriptionStatus: subscriptionCheck.status
    });
    return;
  }
  // ═══════════════════════════════════════════════════════════════════════════════

  try {
    const { region, marketIds } = req.body;
    if (!region || !marketIds || !Array.isArray(marketIds)) {
      res.status(400).json({ error: 'Missing region or marketIds array' });
      return;
    }

    const results = [];
    for (const marketId of marketIds.slice(0, 10)) {
      try {
        const result = await runSingleAssessment(db, region, marketId, geminiApiKey.value());
        results.push({ marketId, success: true, data: result });
      } catch (error: any) {
        results.push({ marketId, success: false, error: error.message });
      }
    }

    res.json({ results, processed: results.length });
  } catch (error: any) {
    logger.error('[V4 Batch] Failed', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// CORE ASSESSMENT LOGIC
// ═══════════════════════════════════════════════════════════════════════════════

async function runSingleAssessment(
  db: any,
  region: string,
  marketId: string,
  apiKey: string
): Promise<any> {
  // Load market
  const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
  const market = marketSnap.val();
  if (!market) throw new Error('Market not found');

  // Temporal validity check
  const temporalCheck = checkTemporalValidity({
    question: market.question || market.title,
    endDate: market.endDate,
    id: marketId,
    slug: market.slug
  });
  if (!temporalCheck.canProceed) {
    return createPastDatedMarketResponse(temporalCheck, { id: marketId, slug: market.slug, question: market.question });
  }

  // Normalize inputs
  const marketQuestion = market.question || market.title || '';
  const normalizedRegion = region.toLowerCase().trim();
  const marketDeadline = market.deadline || market.endDate || null;
  const polymarketProb = market.outcomes?.[0]?.price ? Math.round(market.outcomes[0].price * 100) : 50;
  const marketResolutionTime = market.endDate ? new Date(market.endDate).getTime() : null;

  // Build context
  const context = await buildAssessmentContext(region, marketQuestion);
  const intelligence = formatContextForBLUF(context);

  // Pre-assessment abstention check
  const hoursUntilResolution = marketResolutionTime ? (marketResolutionTime - Date.now()) / 3600000 : null;
  const abstentionCheck = checkPreAssessmentAbstention(marketId, region, marketQuestion, context, hoursUntilResolution);
  
  if (abstentionCheck.decision === 'ABSTAIN') {
    return { status: 'ABSTAINED', reason: abstentionCheck.reason, code: abstentionCheck.abstentionCode };
  }

  // Build packets from context
  const allArticles = [
    ...(context.tier1Articles || []),
    ...(context.tier2Articles || []),
    ...(context.tier3Articles || [])
  ];
  
  const packets = allArticles.map(a => ({
    id: a.id,
    source: a.source || 'unknown',
    text: a.fullText || a.title || '',
    url: a.url,
    timestamp: a.publishedAt,
    sourceType: a.sourceType,
    reliability: a.reliability
  }));

  // Precursor gate
  const precursorGateResult = evaluatePrecursorGate({
    marketId,
    region,
    marketQuestion,
    marketResolutionTime,
    contextStats: abstentionCheck.contextStats || {
      articles: allArticles.length,
      words: context.totalWords || 0,
      sourcesObserved: new Set(allArticles.map(a => a.source)).size,
      knownSources: 0
    },
    packets,
    preAssessmentPassed: true
  });
  logPrecursorGateResult(marketId, region, precursorGateResult);

  // Handle tier=NONE with fallback
  if (!precursorGateResult.canProceed) {
    return await handleFallbackPath(db, marketId, region, marketQuestion, polymarketProb, marketResolutionTime, precursorGateResult);
  }

  // Run full V4 assessment
  const assessment = await runV4Assessment(
    marketId, marketQuestion, marketDeadline, region,
    polymarketProb, context, intelligence, apiKey
  );

  // Store results
  const scrubbedAssessment = scrubNonFiniteNumbers(assessment);
  await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set({
    ...scrubbedAssessment,
    storedAt: Date.now()
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // DRIFT MONITORING: Record assessment run for observability
  // ═══════════════════════════════════════════════════════════════════════════════
  try {
    await recordAssessmentRun({
      marketId,
      region,
      baseRate: polymarketProb,
      delta: scrubbedAssessment._delta || 0,
      finalProb: scrubbedAssessment.probability || polymarketProb,
      confidence: scrubbedAssessment.confidence || 'medium',
      evidenceCount: allArticles.length,
      tierCounts: {
        tier1: context.tier1Articles?.length || 0,
        tier2: context.tier2Articles?.length || 0,
        tier3: context.tier3Articles?.length || 0,
      },
      ragStats: {
        enabled: false,
        contextCount: 0,
        retrievalTimeMs: 0,
      },
    });
  } catch (driftError) {
    // Don't fail the assessment if drift monitoring fails
    logger.warn('[V4] Drift monitoring failed', { error: driftError });
  }

  return scrubbedAssessment;
}

// ═══════════════════════════════════════════════════════════════════════════════
// FALLBACK PATH HANDLER
// ═══════════════════════════════════════════════════════════════════════════════

async function handleFallbackPath(
  db: any,
  marketId: string,
  region: string,
  marketQuestion: string,
  polymarketProb: number,
  marketResolutionTime: number | null,
  precursorGateResult: any
): Promise<any> {
  // Check cache
  const existing = (await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value')).val();
  
  if (existing?.fallbackUsed === true) {
    const cacheCheck = shouldRegenerateFallback(existing, precursorGateResult, marketResolutionTime);
    if (!cacheCheck.shouldRegenerate) {
      logger.info('[V4] Fallback cache hit', { marketId });

      // ═══════════════════════════════════════════════════════════════════════════════
      // DRIFT MONITORING: Record cache hit for observability (still counts as a run)
      // ═══════════════════════════════════════════════════════════════════════════════
      try {
        const cachedDelta = existing.probability && existing.baseRate
          ? (existing.probability - existing.baseRate) * 100
          : 0;

        await recordAssessmentRun({
          marketId,
          region,
          baseRate: Math.round((existing.baseRate || 0.5) * 100),
          delta: Math.round(cachedDelta * 100) / 100,
          finalProb: Math.round((existing.probability || 0.5) * 100),
          confidence: existing.confidence || 'low',
          evidenceCount: existing._fallbackMeta?.signalCount || 0,
          tierCounts: {
            tier1: 0,
            tier2: 0,
            tier3: existing._fallbackMeta?.signalCount || 0,
          },
          ragStats: {
            enabled: false,
            contextCount: 0,
            retrievalTimeMs: 0,
          },
        });
      } catch (driftError) {
        logger.warn('[V4] Cache hit drift monitoring failed', { error: driftError });
      }

      return { ...existing, _cached: true };
    }
  }

  // Generate fallback
  const signals = precursorGateResult.signals || [];
  const evidenceMass = precursorGateResult.evidenceMass;
  const netDirection = evidenceMass?.netDirection || 'NEUTRAL';

  const fallbackResult = generateFallbackForecast(marketId, region, marketQuestion, signals.length, netDirection);

  if (fallbackResult.success) {
    const hoursToDeadline = marketResolutionTime ? (marketResolutionTime - Date.now()) / 3600000 : Infinity;

    const assessmentData = {
      ...fallbackResult,
      marketQuestion,
      polymarketProbability: polymarketProb,
      storedAt: Date.now(),
      _fallbackMeta: { signalCount: signals.length, hoursToDeadline: Math.round(hoursToDeadline * 10) / 10 }
    };

    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessmentData);

    // ═══════════════════════════════════════════════════════════════════════════════
    // DRIFT MONITORING: Record fallback assessment run for observability
    // ═══════════════════════════════════════════════════════════════════════════════
    logger.info('[V4] Attempting drift monitoring for fallback', { marketId });
    try {
      // Calculate delta from baseRate and probability (fallback result has these)
      const fallbackDelta = (fallbackResult.probability - fallbackResult.baseRate) * 100;
      logger.info('[V4] Drift monitoring params', {
        marketId,
        baseRate: Math.round(fallbackResult.baseRate * 100),
        delta: Math.round(fallbackDelta * 100) / 100,
        finalProb: Math.round(fallbackResult.probability * 100),
      });

      await recordAssessmentRun({
        marketId,
        region,
        baseRate: Math.round(fallbackResult.baseRate * 100),
        delta: Math.round(fallbackDelta * 100) / 100,
        finalProb: Math.round(fallbackResult.probability * 100),
        confidence: fallbackResult.confidence,
        evidenceCount: signals.length,
        tierCounts: {
          tier1: 0,
          tier2: 0,
          tier3: signals.length,
        },
        ragStats: {
          enabled: false,
          contextCount: 0,
          retrievalTimeMs: 0,
        },
      });
      logger.info('[V4] Drift monitoring completed', { marketId });
    } catch (driftError: any) {
      logger.warn('[V4] Fallback drift monitoring failed', {
        error: driftError?.message || String(driftError),
        stack: driftError?.stack
      });
    }

    return fallbackResult;
  }

  return createPrecursorAbstentionResponse(marketId, region, precursorGateResult);
}

function shouldRegenerateFallback(
  existing: any,
  precursorResult: any,
  marketResolutionTime: number | null
): { shouldRegenerate: boolean; reason: string } {
  const now = Date.now();
  const existingTimestamp = existing.timestamp || existing.storedAt || 0;
  const ageHours = (now - existingTimestamp) / 3600000;
  
  // Too old
  if (ageHours > 24) return { shouldRegenerate: true, reason: 'age > 24h' };
  
  // Signal count changed
  const existingSignalCount = existing._fallbackMeta?.signalCount ?? -1;
  const currentSignalCount = precursorResult.signals?.length || 0;
  if (currentSignalCount !== existingSignalCount) {
    return { shouldRegenerate: true, reason: 'signal count changed' };
  }
  
  // Decay threshold crossed
  const hoursToDeadline = marketResolutionTime ? (marketResolutionTime - now) / 3600000 : Infinity;
  const existingHoursToDeadline = existing._fallbackMeta?.hoursToDeadline ?? Infinity;
  const thresholds = [168, 72, 24, 6];
  const currentThreshold = thresholds.find(t => hoursToDeadline <= t) || Infinity;
  const existingThreshold = thresholds.find(t => existingHoursToDeadline <= t) || Infinity;
  
  if (currentThreshold !== existingThreshold) {
    return { shouldRegenerate: true, reason: 'decay threshold crossed' };
  }
  
  return { shouldRegenerate: false, reason: 'cache valid' };
}
