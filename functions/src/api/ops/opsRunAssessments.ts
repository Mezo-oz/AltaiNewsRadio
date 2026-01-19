/**
 * OPS-ONLY ASSESSMENT TRIGGER
 *
 * This endpoint is ops-only and intentionally bypasses user auth.
 * It is part of the CONTROL PLANE, not the DATA PLANE.
 *
 * Authorization: X-Ops-Key header must match OPS_SECRET
 *
 * Does NOT use:
 * - Firebase Auth
 * - API keys
 * - Subscriptions
 * - Authorization header
 */

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getDb } from '../../utils';
import { checkTemporalValidity } from '../../modules/temporal-validity-guard';
import { runV4Assessment } from '../../modules/deep-assessment-v4/assessment-runner';
import { buildAssessmentContext, formatContextForBLUF } from '../../modules/assessment-data';
import { checkPreAssessmentAbstention } from '../../modules/deep-assessment-v4/abstention-gate';
import { scrubNonFiniteNumbers } from '../../modules/deep-assessment-v4/market-utils';
import { recordAssessmentRun } from '../../modules/replay';

const OPS_SECRET = defineSecret('OPS_SECRET');
const geminiApiKey = defineSecret('GEMINI_API_KEY');

const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_MARKETS_CHECKED = 25; // Ops safety cap - guarantees termination

export const opsRunAssessments = onRequest({
  cors: false,
  memory: '2GiB',
  timeoutSeconds: 540,
  secrets: [OPS_SECRET, geminiApiKey]
}, async (req, res) => {
  // ═══════════════════════════════════════════════════════════════════════════
  // OPS AUTH - X-Ops-Key header only, no Firebase/API key auth
  // ═══════════════════════════════════════════════════════════════════════════
  const opsKey = req.headers['x-ops-key'];

  if (!opsKey || opsKey !== OPS_SECRET.value()) {
    logger.warn('[OPS] Unauthorized access attempt', {
      hasKey: !!opsKey,
      ip: req.ip
    });
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const region = (req.query.region || req.body?.region) as string;
  const force = req.query.force === 'true' || req.body?.force === true;
  const limit = parseInt(req.query.limit as string || req.body?.limit, 10) || MAX_MARKETS_CHECKED;

  if (!region) {
    res.status(400).json({ error: 'Missing required query param: region' });
    return;
  }

  logger.info('[OPS] Assessment run started', { region });

  const db = getDb();
  const stats = {
    marketsChecked: 0,
    marketsSkipped: 0,
    marketsAssessed: 0,
    skippedEmptyContext: 0,
    cappedEarly: false,
    errors: [] as string[]
  };

  try {
    // Load all markets for region
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const marketsData = marketsSnap.val() || {};

    const markets = Object.entries(marketsData)
      .map(([id, data]: [string, any]) => ({ id, ...data }))
      .filter(m => !m.resolution); // Skip resolved markets

    const totalMarkets = markets.length;

    for (const market of markets) {
      // ═══════════════════════════════════════════════════════════════════
      // FIX 2: Ops safety cap - guarantees termination
      // ═══════════════════════════════════════════════════════════════════
      const effectiveCap = Math.min(limit, MAX_MARKETS_CHECKED);
      if (stats.marketsChecked >= effectiveCap) {
        logger.info('[OPS] Reached ops cap, stopping early', {
          region,
          cap: effectiveCap,
          totalMarkets
        });
        stats.cappedEarly = true;
        break;
      }
      stats.marketsChecked++;
      try {
        // ═══════════════════════════════════════════════════════════════════
        // ELIGIBILITY CHECK - reuse existing logic
        // ═══════════════════════════════════════════════════════════════════

        // Check if assessment is fresh (skip if less than 24h old)
        // force=true bypasses this check
        const existingDeep = market.deepAssessment;
        const isFresh = existingDeep?.storedAt &&
                        (Date.now() - existingDeep.storedAt) < STALE_THRESHOLD_MS;

        if (isFresh && !force) {
          stats.marketsSkipped++;
          continue;
        }

        // Temporal validity check
        const temporalCheck = checkTemporalValidity({
          question: market.question || market.title,
          endDate: market.endDate,
          id: market.id,
          slug: market.slug
        });

        if (!temporalCheck.canProceed) {
          stats.marketsSkipped++;
          continue;
        }

        // Pre-assessment abstention check
        const marketQuestion = market.question || market.title || '';
        const context = await buildAssessmentContext(region, marketQuestion, { opsMode: true });

        // ═══════════════════════════════════════════════════════════════════
        // FIX 1: Empty-context terminal skip - guarantees no hang
        // ═══════════════════════════════════════════════════════════════════
        const contextIsEmpty = (
          context.totalArticles === 0 &&
          context.tier1Articles.length === 0 &&
          context.tier2Articles.length === 0 &&
          context.tier3Articles.length === 0 &&
          context.sourcesCovered.length === 0
        );

        if (contextIsEmpty) {
          logger.info('[OPS] Skipping market due to empty context', {
            marketId: market.id,
            region,
            reason: 'no articles, no sources'
          });
          stats.marketsSkipped++;
          stats.skippedEmptyContext++;
          continue;
        }

        const marketResolutionTime = market.endDate ? new Date(market.endDate).getTime() : null;
        const hoursUntilResolution = marketResolutionTime ? (marketResolutionTime - Date.now()) / 3600000 : null;

        const abstentionCheck = checkPreAssessmentAbstention(
          market.id, region, marketQuestion, context, hoursUntilResolution
        );

        if (abstentionCheck.decision === 'ABSTAIN') {
          stats.marketsSkipped++;
          continue;
        }

        // ═══════════════════════════════════════════════════════════════════
        // RUN ASSESSMENT - market is eligible
        // ═══════════════════════════════════════════════════════════════════
        const intelligence = formatContextForBLUF(context);
        const polymarketProb = market.outcomes?.[0]?.price
          ? Math.round(market.outcomes[0].price * 100)
          : 50;
        const marketDeadline = market.deadline || market.endDate || null;

        const assessment = await runV4Assessment(
          market.id,
          marketQuestion,
          marketDeadline,
          region,
          polymarketProb,
          context,
          intelligence,
          geminiApiKey.value()
        );

        // Store results
        const scrubbedAssessment = scrubNonFiniteNumbers(assessment);
        await db.ref(`polymarketMarkets/${region}/${market.id}/deepAssessment`).set({
          ...scrubbedAssessment,
          storedAt: Date.now()
        });

        // ═══════════════════════════════════════════════════════════════════
        // DRIFT MONITORING: Record assessment run for observability
        // ═══════════════════════════════════════════════════════════════════
        try {
          await recordAssessmentRun({
            marketId: market.id,
            region,
            baseRate: polymarketProb,
            delta: scrubbedAssessment._delta || 0,
            finalProb: scrubbedAssessment.probability || polymarketProb,
            confidence: scrubbedAssessment.confidence || 'medium',
            evidenceCount: context.totalArticles || 0,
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
          logger.warn('[OPS] Drift monitoring failed', { marketId: market.id, error: driftError });
        }

        stats.marketsAssessed++;
        logger.info('[OPS] Market assessed', { marketId: market.id, region });

      } catch (marketError: any) {
        stats.errors.push(`${market.id}: ${marketError.message}`);
        logger.error('[OPS] Market assessment failed', {
          marketId: market.id,
          error: marketError.message
        });
      }
    }

    // ═══════════════════════════════════════════════════════════════════
    // FIX 3: Guaranteed final response - always returns JSON
    // ═══════════════════════════════════════════════════════════════════
    logger.info('[OPS] Assessment run completed', {
      region,
      marketsChecked: stats.marketsChecked,
      marketsSkipped: stats.marketsSkipped,
      marketsAssessed: stats.marketsAssessed,
      skippedEmptyContext: stats.skippedEmptyContext,
      cappedEarly: stats.cappedEarly,
      errorCount: stats.errors.length
    });

    res.json({
      marketsChecked: stats.marketsChecked,
      marketsSkipped: stats.marketsSkipped,
      marketsAssessed: stats.marketsAssessed,
      ...(stats.skippedEmptyContext > 0 && { skippedEmptyContext: stats.skippedEmptyContext }),
      ...(stats.cappedEarly && { cappedEarly: true, cap: MAX_MARKETS_CHECKED }),
      ...(stats.errors.length > 0 && { errors: stats.errors })
    });
    return;

  } catch (error: any) {
    logger.error('[OPS] Assessment run failed', { region, error: error.message });
    res.status(500).json({ error: error.message });
    return;
  }
});
