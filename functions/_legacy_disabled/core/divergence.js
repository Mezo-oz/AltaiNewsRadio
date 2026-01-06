// functions/divergence.js - AIE vs Polymarket divergence alerts
// Identifies markets where AIE assessments differ significantly from market odds

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, getOpenAI, requireAdminUser } = require('./utils');

const DIVERGENCE_REGIONS = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];

// ============================================================
// HTTP: Get divergence alerts
// ============================================================
exports.getDivergenceAlerts = onRequest({
  timeoutSeconds: 60,
  minInstances: 1
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized - admin only" });
    }
    
    const db = getDb();
    const { threshold = 15, region = null } = req.query;
    const thresholdPct = parseInt(threshold);
    
    const regions = region ? [region] : DIVERGENCE_REGIONS;
    const alerts = [];
    const stats = { total: 0, assessed: 0, divergent: 0, byRegion: {} };
    
    for (const r of regions) {
      stats.byRegion[r] = { total: 0, assessed: 0, divergent: 0 };
      
      try {
        const marketsSnap = await db.ref(`polymarketMarkets/${r}`).once('value');
        const markets = marketsSnap.val() || {};
        
        for (const [id, market] of Object.entries(markets)) {
          stats.total++;
          stats.byRegion[r].total++;
          
          if (!market.assessment) continue;
          
          stats.assessed++;
          stats.byRegion[r].assessed++;
          
          const aieProbability = market.assessment.probability ?? market.assessment.assessedProbability;
          const polyProbability = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
          const divergence = Math.abs(aieProbability - polyProbability);
          
          if (divergence >= thresholdPct) {
            stats.divergent++;
            stats.byRegion[r].divergent++;
            
            alerts.push({
              region: r,
              marketId: id,
              slug: market.slug,
              question: market.question?.substring(0, 100),
              aieProbability,
              polyProbability,
              divergence,
              direction: aieProbability > polyProbability ? 'bullish' : 'bearish',
              severity: divergence >= 25 ? 'high' : divergence >= 15 ? 'medium' : 'low',
              hasDeepAssessment: !!market.deepAssessment,
              lastAssessed: market.assessment.timestamp,
              mathProbability: market.assessment.mathProbability || null,
              llmAdjustment: market.assessment.llmAdjustment || null
            });
          }
        }
      } catch (err) {
        logger.warn(`Error checking ${r}:`, err.message);
      }
    }
    
    alerts.sort((a, b) => b.divergence - a.divergence);
    
    return res.json({
      ok: true,
      threshold: thresholdPct,
      stats,
      alerts
    });
    
  } catch (error) {
    logger.error("Divergence alerts error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Review high-divergence markets with deep assessment
// ============================================================
exports.reviewHighDivergence = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 600,
  memory: "2GiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const db = getDb();
    const openai = getOpenAI();
    const { threshold = 20, maxReviews = 5 } = req.body || req.query;
    const thresholdPct = parseInt(threshold);
    const maxReviewCount = Math.min(parseInt(maxReviews), 10);
    
    // Find high-divergence markets
    const candidates = [];
    
    for (const r of DIVERGENCE_REGIONS) {
      try {
        const marketsSnap = await db.ref(`polymarketMarkets/${r}`).once('value');
        const markets = marketsSnap.val() || {};
        
        for (const [id, market] of Object.entries(markets)) {
          if (!market.assessment || market.resolution) continue;
          
          const aieProbability = market.assessment.probability ?? market.assessment.assessedProbability;
          const polyProbability = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
          const divergence = Math.abs(aieProbability - polyProbability);
          
          const hasRecentDeep = market.deepAssessment?.timestamp && 
                               (Date.now() - market.deepAssessment.timestamp) < 24 * 60 * 60 * 1000;
          
          if (divergence >= thresholdPct && !hasRecentDeep) {
            candidates.push({
              region: r,
              marketId: id,
              market,
              divergence
            });
          }
        }
      } catch (err) {
        logger.warn(`Error checking ${r}:`, err.message);
      }
    }
    
    candidates.sort((a, b) => b.divergence - a.divergence);
    const toReview = candidates.slice(0, maxReviewCount);
    
    const results = {
      threshold: thresholdPct,
      candidatesFound: candidates.length,
      reviewed: 0,
      generated: [],
      errors: []
    };
    
    // Generate deep assessments
    for (const { region, marketId, market, divergence } of toReview) {
      try {
        logger.info(`Deep review for ${market.slug} (${divergence}% divergence)`);
        
        const deepAssessment = await generateDeepAssessmentSimple(market, region, openai);
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
        
        results.reviewed++;
        results.generated.push({
          region,
          slug: market.slug,
          originalDivergence: divergence,
          newProbability: deepAssessment.probability,
          newDivergence: Math.abs(deepAssessment.probability - Math.round((market.outcomes?.[0]?.price || 0.5) * 100))
        });
        
        await new Promise(resolve => setTimeout(resolve, 3000));
        
      } catch (err) {
        results.errors.push({ region, slug: market.slug, error: err.message });
      }
    }
    
    return res.json({
      ok: true,
      ...results
    });
    
  } catch (error) {
    logger.error("Review high divergence error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// Simple deep assessment generator (inline version)
// ============================================================
async function generateDeepAssessmentSimple(market, region, openai) {
  const question = market.question || '';
  const currentAssessment = market.assessment || {};
  const polyProb = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
  const aieProb = currentAssessment.probability ?? currentAssessment.assessedProbability ?? 50;
  
  const prompt = `You are a senior geopolitical intelligence analyst. Provide a deep assessment for this prediction market:

MARKET: "${question}"
REGION: ${region}
CURRENT AIE PROBABILITY: ${aieProb}%
POLYMARKET PROBABILITY: ${polyProb}%
DIVERGENCE: ${Math.abs(aieProb - polyProb)}%

Provide:
1. Your independent probability estimate (0-100%)
2. Key factors supporting this estimate
3. Potential blind spots in the current assessment
4. Confidence level (low/medium/high)

Respond in JSON:
{
  "probability": <number 0-100>,
  "analysis": "<detailed analysis>",
  "keyFactors": ["factor1", "factor2", "factor3"],
  "blindSpots": ["spot1", "spot2"],
  "confidence": "low|medium|high",
  "recommendation": "maintain|increase|decrease"
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 1500
    });
    
    const raw = response.choices[0].message.content.trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        ...parsed,
        timestamp: Date.now(),
        model: "gpt-4o",
        triggerReason: `High divergence: ${Math.abs(aieProb - polyProb)}%`
      };
    }
    
    throw new Error("Failed to parse deep assessment response");
    
  } catch (error) {
    logger.error("Deep assessment generation failed:", error);
    throw error;
  }
}
