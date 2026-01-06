// functions/resolutions.js - Market resolution and accuracy tracking
// Tracks predictions, calculates Brier scores, compares AIE vs Polymarket

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { admin, getDb, setCorsHeaders, getOpenAI } = require('./utils');

// Import learning functions (lazy load to avoid circular deps)
let reliabilityModule = null;
function getReliabilityModule() {
  if (!reliabilityModule) {
    reliabilityModule = require('./reliability');
  }
  return reliabilityModule;
}

// Regions to check for resolutions
const RESOLUTION_REGIONS = [
  'ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 
  'yemen', 'south_korea', 'india_pakistan', 'venezuela'
];

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function isMarketResolved(market) {
  if (!market.outcomes || market.outcomes.length < 2) return false;
  const yesPrice = market.outcomes[0]?.price ?? 0.5;
  const noPrice = market.outcomes[1]?.price ?? 0.5;
  return yesPrice >= 0.99 || noPrice >= 0.99;
}

function getResolutionOutcome(market) {
  if (!market.outcomes || market.outcomes.length < 2) return null;
  const yesPrice = market.outcomes[0]?.price ?? 0;
  return yesPrice >= 0.99;
}

function calculateBrierScore(predictionPct, outcomeYes) {
  const prediction = predictionPct / 100;
  const outcome = outcomeYes ? 1 : 0;
  return Math.pow(prediction - outcome, 2);
}

async function updateSourceAccuracy(sourceName, outcome) {
  const db = getDb();
  const accuracyRef = db.ref(`source_accuracy/${sourceName}`);
  
  const snap = await accuracyRef.once("value");
  const current = snap.val() || {
    totalPredictions: 0,
    correct: 0,
    incorrect: 0,
    partiallyCorrect: 0,
    cannotDetermine: 0,
    accuracyRate: null
  };
  
  current.totalPredictions++;
  
  if (outcome === 'correct') current.correct++;
  else if (outcome === 'incorrect') current.incorrect++;
  else if (outcome === 'partially_correct') current.partiallyCorrect++;
  else current.cannotDetermine++;
  
  const resolvable = current.correct + current.incorrect + current.partiallyCorrect;
  if (resolvable > 0) {
    current.accuracyRate = (current.correct + (current.partiallyCorrect * 0.5)) / resolvable;
  }
  
  current.lastUpdated = Date.now();
  await accuracyRef.set(current);
  
  logger.info(`📊 Updated source accuracy for ${sourceName}: ${(current.accuracyRate * 100).toFixed(1)}%`);
}

async function checkRegionResolutions(region) {
  const db = getDb();
  const marketsRef = db.ref(`polymarketMarkets/${region}`);
  const snapshot = await marketsRef.once('value');
  const markets = snapshot.val() || {};
  
  const results = {
    checked: 0,
    resolved: 0,
    alreadyResolved: 0,
    learned: 0
  };
  
  for (const [marketId, market] of Object.entries(markets)) {
    results.checked++;
    
    if (market.resolution) {
      results.alreadyResolved++;
      continue;
    }
    
    if (isMarketResolved(market)) {
      const outcome = getResolutionOutcome(market);
      
      const aieProb = market.assessment?.probability ?? market.assessment?.assessedProbability;
      const polyProb = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
      
      let aieBrier = null;
      let polyBrier = null;
      
      if (aieProb !== null && aieProb !== undefined) {
        aieBrier = calculateBrierScore(aieProb, outcome);
        polyBrier = calculateBrierScore(polyProb, outcome);
      }
      
      const resolution = {
        outcome: outcome ? 'YES' : 'NO',
        outcomeBoolean: outcome,
        resolvedAt: Date.now(),
        aiePrediction: aieProb,
        aieBrierScore: aieBrier,
        aieCorrect: aieProb !== null ? (
          (outcome && aieProb > 50) || (!outcome && aieProb < 50)
        ) : null,
        polymarketFinal: polyProb,
        polyBrierScore: polyBrier,
        aieBeatsPolymarket: aieBrier !== null && polyBrier !== null ? 
          aieBrier < polyBrier : null
      };
      
      await db.ref(`polymarketMarkets/${region}/${marketId}/resolution`).set(resolution);
      
      // 🎓 LEARNING: Trigger reliability learning from this resolution
      try {
        const reliability = getReliabilityModule();
        const learnResult = await reliability.learnFromResolution(
          marketId, 
          resolution.outcome
        );
        if (learnResult.learned) {
          results.learned++;
          logger.info(`🎓 Learned from ${marketId}: ${learnResult.sourceUpdates?.length || 0} sources, ${learnResult.indicatorUpdates?.length || 0} indicators`);
        }
      } catch (learnErr) {
        logger.warn(`Learning failed for ${marketId}:`, learnErr.message);
      }
      
      logger.info(`✅ Resolved: ${market.question?.substring(0, 50)}... → ${resolution.outcome}`);
      logger.info(`   AIE: ${aieProb}% (Brier: ${aieBrier?.toFixed(4)}), Poly: ${polyProb}%`);
      
      results.resolved++;
    }
  }
  
  return results;
}

// ============================================================
// SCHEDULED: Resolve source predictions weekly
// ============================================================
exports.resolvePredictions = onSchedule({
  schedule: "0 6 * * 0",  // 6 AM UTC every Sunday
  timeoutSeconds: 300,
  memory: "512MiB",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  const db = getDb();
  const openai = getOpenAI();
  
  logger.info("🔮 Starting prediction resolution check");
  
  const results = {
    checked: 0,
    resolved: 0,
    correct: 0,
    incorrect: 0,
    expired: 0,
    stillPending: 0
  };
  
  for (const region of RESOLUTION_REGIONS) {
    try {
      const predictionsSnap = await db.ref(`predictions/${region}`).once("value");
      const predictions = predictionsSnap.val() || {};
      
      for (const [predId, pred] of Object.entries(predictions)) {
        if (pred.status !== 'pending') continue;
        
        results.checked++;
        
        const timeframeDate = new Date(pred.timeframe?.replace(/^by\s+/i, '') || '');
        const now = new Date();
        
        if (timeframeDate && timeframeDate < now) {
          try {
            const resolutionPrompt = `A source made this prediction. Determine if it came true.

SOURCE: ${pred.sourceName}
PREDICTION: "${pred.prediction}"
TIMEFRAME: ${pred.timeframe}
MADE ON: ${new Date(pred.extractedAt).toISOString().split('T')[0]}

Based on your knowledge of events up to today, did this prediction come true?

Return JSON:
{
  "outcome": "correct" | "incorrect" | "partially_correct" | "cannot_determine",
  "explanation": "Brief explanation of what actually happened",
  "confidence": "high" | "medium" | "low"
}`;

            const response = await openai.chat.completions.create({
              model: "gpt-4o-mini",
              messages: [{ role: "user", content: resolutionPrompt }],
              temperature: 0.2,
              max_tokens: 500
            });
            
            const raw = response.choices[0].message.content.trim();
            const jsonMatch = raw.match(/\{[\s\S]*\}/);
            
            if (jsonMatch) {
              const resolution = JSON.parse(jsonMatch[0]);
              
              await db.ref(`predictions/${region}/${predId}`).update({
                status: resolution.outcome === 'correct' ? 'correct' : 
                       resolution.outcome === 'incorrect' ? 'incorrect' : 'expired',
                resolvedAt: Date.now(),
                resolution: resolution
              });
              
              results.resolved++;
              if (resolution.outcome === 'correct') results.correct++;
              else if (resolution.outcome === 'incorrect') results.incorrect++;
              else results.expired++;
              
              await updateSourceAccuracy(pred.sourceName, resolution.outcome);
            }
          } catch (error) {
            logger.warn(`Failed to resolve prediction ${predId}:`, error.message);
          }
        } else {
          results.stillPending++;
        }
      }
    } catch (error) {
      logger.error(`Error checking predictions for ${region}:`, error.message);
    }
  }
  
  logger.info(`🔮 Prediction resolution complete: ${results.resolved} resolved`);
  await db.ref(`prediction_logs/${Date.now()}`).set(results);
  
  return results;
});

// ============================================================
// SCHEDULED: Check market resolutions daily
// ============================================================
exports.checkMarketResolutions = onSchedule({
  schedule: "0 6 * * *", // 6 AM UTC daily
  timeZone: "UTC",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  const db = getDb();
  logger.info("Starting daily market resolution check...");
  
  const results = {
    checked: 0,
    newResolutions: 0,
    errors: 0,
    details: []
  };
  
  for (const region of RESOLUTION_REGIONS) {
    try {
      const regionResults = await checkRegionResolutions(region);
      results.checked += regionResults.checked;
      results.newResolutions += regionResults.resolved;
      results.details.push({ region, ...regionResults });
    } catch (error) {
      logger.error(`Error checking ${region}:`, error);
      results.errors++;
    }
  }
  
  logger.info(`Resolution check complete: ${results.newResolutions} new resolutions`);
  
  await db.ref(`resolution_logs/${new Date().toISOString().split('T')[0]}`).set({
    timestamp: Date.now(),
    ...results
  });
});

// ============================================================
// HTTP: Manual resolution check
// ============================================================
exports.checkResolutionsNow = onRequest({
  timeoutSeconds: 300
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region;
  
  try {
    if (region) {
      const results = await checkRegionResolutions(region);
      res.json({ ok: true, region, ...results });
    } else {
      const allResults = {
        checked: 0,
        resolved: 0,
        byRegion: {}
      };
      
      for (const r of RESOLUTION_REGIONS) {
        const results = await checkRegionResolutions(r);
        allResults.checked += results.checked;
        allResults.resolved += results.resolved;
        allResults.byRegion[r] = results;
      }
      
      res.json({ ok: true, ...allResults });
    }
  } catch (error) {
    logger.error("Error checking resolutions:", error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// SYNC: Check Polymarket API for markets that have closed
// This catches markets that closed before we got the final price
// ============================================================

const GAMMA_API = "https://gamma-api.polymarket.com/markets";

/**
 * Fetch a single market from Gamma API by slug
 */
async function fetchMarketFromGamma(slug) {
  try {
    // Try exact slug match first
    const url = `${GAMMA_API}?slug=${encodeURIComponent(slug)}`;
    const response = await fetch(url);
    
    if (!response.ok) return null;
    
    const markets = await response.json();
    if (markets && markets.length > 0) {
      return markets[0];
    }
    
    // Try searching by partial slug
    const searchUrl = `${GAMMA_API}?_q=${encodeURIComponent(slug.substring(0, 50))}`;
    const searchResponse = await fetch(searchUrl);
    
    if (!searchResponse.ok) return null;
    
    const searchResults = await searchResponse.json();
    if (searchResults && searchResults.length > 0) {
      // Find best match
      const match = searchResults.find(m => 
        m.slug === slug || 
        m.slug?.includes(slug) || 
        slug.includes(m.slug)
      );
      return match || null;
    }
    
    return null;
  } catch (e) {
    logger.warn(`Failed to fetch market ${slug}:`, e.message);
    return null;
  }
}

/**
 * Check tracked markets against Polymarket API to find newly closed ones
 */
async function syncMarketResolutionsWithPolymarket(region) {
  const db = getDb();
  const marketsRef = db.ref(`polymarketMarkets/${region}`);
  const snapshot = await marketsRef.once('value');
  const markets = snapshot.val() || {};
  
  const results = {
    checked: 0,
    synced: 0,
    newlyResolved: 0,
    learned: 0,
    errors: 0,
    details: []
  };
  
  // Get unresolved markets
  const unresolvedMarkets = Object.entries(markets)
    .filter(([_, m]) => !m.resolution)
    .slice(0, 50); // Limit to avoid rate limiting
  
  logger.info(`Syncing ${unresolvedMarkets.length} unresolved markets in ${region}`);
  
  for (const [marketId, market] of unresolvedMarkets) {
    results.checked++;
    
    try {
      const slug = market.slug || marketId;
      const gammaMarket = await fetchMarketFromGamma(slug);
      
      if (!gammaMarket) {
        // Can't find on Polymarket - might be old or renamed
        continue;
      }
      
      // Check if market is now closed
      const isClosed = gammaMarket.closed === true || 
                       gammaMarket.active === false ||
                       gammaMarket.resolved === true;
      
      if (!isClosed) {
        // Still active - update prices
        const outcomes = gammaMarket.outcomes || [];
        let yesPrice = 0, noPrice = 0;
        
        if (Array.isArray(outcomes) && outcomes.length >= 2) {
          const yesOutcome = outcomes.find(o => o.name?.toLowerCase() === 'yes');
          const noOutcome = outcomes.find(o => o.name?.toLowerCase() === 'no');
          yesPrice = parseFloat(yesOutcome?.price) || parseFloat(outcomes[0]?.price) || 0;
          noPrice = parseFloat(noOutcome?.price) || parseFloat(outcomes[1]?.price) || 0;
        }
        
        // Update local prices
        if (yesPrice > 0 || noPrice > 0) {
          await db.ref(`polymarketMarkets/${region}/${marketId}/outcomes`).set([
            { name: 'Yes', price: yesPrice },
            { name: 'No', price: noPrice }
          ]);
          await db.ref(`polymarketMarkets/${region}/${marketId}/lastSynced`).set(Date.now());
          results.synced++;
        }
        continue;
      }
      
      // Market is closed - determine outcome
      const outcomes = gammaMarket.outcomes || [];
      let yesPrice = 0, noPrice = 0;
      
      if (Array.isArray(outcomes) && outcomes.length >= 2) {
        const yesOutcome = outcomes.find(o => o.name?.toLowerCase() === 'yes');
        const noOutcome = outcomes.find(o => o.name?.toLowerCase() === 'no');
        yesPrice = parseFloat(yesOutcome?.price) || parseFloat(outcomes[0]?.price) || 0;
        noPrice = parseFloat(noOutcome?.price) || parseFloat(outcomes[1]?.price) || 0;
      }
      
      // Also check outcomePrices field
      if (yesPrice === 0 && gammaMarket.outcomePrices) {
        try {
          const prices = typeof gammaMarket.outcomePrices === 'string'
            ? JSON.parse(gammaMarket.outcomePrices)
            : gammaMarket.outcomePrices;
          if (Array.isArray(prices) && prices.length >= 2) {
            yesPrice = parseFloat(prices[0]) || 0;
            noPrice = parseFloat(prices[1]) || 0;
          }
        } catch (e) {}
      }
      
      // Determine resolution (need >= 60% to be confident)
      let resolution = null;
      
      if (yesPrice >= 0.60 && yesPrice > noPrice) {
        resolution = {
          outcome: 'YES',
          outcomeBoolean: true,
          resolvedAt: gammaMarket.endDate ? new Date(gammaMarket.endDate).getTime() : Date.now(),
          polymarketFinal: Math.round(yesPrice * 100),
          syncedFromGamma: true
        };
      } else if (noPrice >= 0.60 && noPrice > yesPrice) {
        resolution = {
          outcome: 'NO',
          outcomeBoolean: false,
          resolvedAt: gammaMarket.endDate ? new Date(gammaMarket.endDate).getTime() : Date.now(),
          polymarketFinal: Math.round((1 - noPrice) * 100),
          syncedFromGamma: true
        };
      }
      
      if (!resolution) {
        // Too close to call
        logger.info(`Market ${marketId} closed but ambiguous: YES=${yesPrice}, NO=${noPrice}`);
        continue;
      }
      
      // Calculate Brier scores if we have an AIE assessment
      const aieProb = market.assessment?.probability ?? market.assessment?.assessedProbability;
      if (aieProb !== null && aieProb !== undefined) {
        resolution.aiePrediction = aieProb;
        resolution.aieBrierScore = calculateBrierScore(aieProb, resolution.outcomeBoolean);
        resolution.polyBrierScore = calculateBrierScore(resolution.polymarketFinal, resolution.outcomeBoolean);
        resolution.aieBeatsPolymarket = resolution.aieBrierScore < resolution.polyBrierScore;
      }
      
      // Save resolution
      await db.ref(`polymarketMarkets/${region}/${marketId}/resolution`).set(resolution);
      await db.ref(`polymarketMarkets/${region}/${marketId}/outcomes`).set([
        { name: 'Yes', price: yesPrice },
        { name: 'No', price: noPrice }
      ]);
      
      results.newlyResolved++;
      results.details.push({
        marketId,
        question: market.question?.substring(0, 60),
        outcome: resolution.outcome,
        aieProb,
        polyFinal: resolution.polymarketFinal
      });
      
      logger.info(`✅ Synced resolution: ${marketId} → ${resolution.outcome}`);
      
      // Trigger learning
      try {
        const reliability = getReliabilityModule();
        const learnResult = await reliability.learnFromResolution(marketId, resolution.outcome);
        
        if (learnResult.learned) {
          results.learned++;
          logger.info(`🎓 Learned from ${marketId}: ${learnResult.sourceUpdates?.length || 0} sources updated`);
        }
      } catch (learnErr) {
        logger.warn(`Learning failed for ${marketId}:`, learnErr.message);
      }
      
      // Rate limit
      await new Promise(r => setTimeout(r, 200));
      
    } catch (err) {
      results.errors++;
      logger.error(`Error syncing ${marketId}:`, err.message);
    }
  }
  
  return results;
}

// ============================================================
// SCHEDULED: Sync market resolutions with Polymarket API daily
// ============================================================
exports.dailySyncResolutions = onSchedule({
  schedule: "0 8 * * *", // 8 AM UTC daily (2 hours after regular resolution check)
  timeZone: "UTC",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  const db = getDb();
  logger.info("Starting Polymarket sync for market resolutions...");
  
  const results = {
    synced: 0,
    newlyResolved: 0,
    learned: 0,
    byRegion: {}
  };
  
  for (const region of RESOLUTION_REGIONS) {
    try {
      const regionResults = await syncMarketResolutionsWithPolymarket(region);
      results.synced += regionResults.synced;
      results.newlyResolved += regionResults.newlyResolved;
      results.learned += regionResults.learned;
      results.byRegion[region] = regionResults;
      
      // Rate limit between regions
      await new Promise(r => setTimeout(r, 1000));
    } catch (error) {
      logger.error(`Error syncing ${region}:`, error);
    }
  }
  
  logger.info(`Sync complete: ${results.newlyResolved} newly resolved, ${results.learned} learned`);
  
  await db.ref(`sync_logs/${new Date().toISOString().split('T')[0]}`).set({
    timestamp: Date.now(),
    ...results
  });
});

// ============================================================
// HTTP: Manual sync trigger
// ============================================================
exports.syncResolutionsNow = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const region = req.query.region || req.body?.region;
    
    if (region) {
      const results = await syncMarketResolutionsWithPolymarket(region);
      return res.json({ ok: true, region, ...results });
    }
    
    // Sync all regions
    const allResults = {
      synced: 0,
      newlyResolved: 0,
      learned: 0,
      byRegion: {}
    };
    
    for (const r of RESOLUTION_REGIONS) {
      const results = await syncMarketResolutionsWithPolymarket(r);
      allResults.synced += results.synced;
      allResults.newlyResolved += results.newlyResolved;
      allResults.learned += results.learned;
      allResults.byRegion[r] = results;
      
      // Rate limit
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    return res.json({ ok: true, ...allResults });
    
  } catch (error) {
    logger.error("syncResolutionsNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get accuracy statistics
// ============================================================
exports.getAccuracyStats = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const db = getDb();
  const region = req.query.region;
  
  try {
    const regions = region ? [region] : RESOLUTION_REGIONS;
    
    const stats = {
      totalResolved: 0,
      aieCorrect: 0,
      polyCorrect: 0,
      aieBeatsPolymarket: 0,
      aieBrierSum: 0,
      polyBrierSum: 0,
      brierCount: 0,
      byRegion: {},
      recentResolutions: []
    };
    
    for (const r of regions) {
      const marketsSnap = await db.ref(`polymarketMarkets/${r}`).once('value');
      const markets = marketsSnap.val() || {};
      
      const regionStats = {
        resolved: 0,
        aieCorrect: 0,
        aieBrierSum: 0,
        brierCount: 0
      };
      
      for (const [id, market] of Object.entries(markets)) {
        if (!market.resolution) continue;
        
        stats.totalResolved++;
        regionStats.resolved++;
        
        const res = market.resolution;
        
        if (res.aieCorrect === true) {
          stats.aieCorrect++;
          regionStats.aieCorrect++;
        }
        
        if (res.polyBrierScore !== null) {
          const polyCorrect = (res.outcomeBoolean && res.polymarketFinal > 50) || 
                              (!res.outcomeBoolean && res.polymarketFinal < 50);
          if (polyCorrect) stats.polyCorrect++;
        }
        
        if (res.aieBrierScore !== null) {
          stats.aieBrierSum += res.aieBrierScore;
          stats.polyBrierSum += res.polyBrierScore || 0;
          stats.brierCount++;
          regionStats.aieBrierSum += res.aieBrierScore;
          regionStats.brierCount++;
          
          if (res.aieBeatsPolymarket) {
            stats.aieBeatsPolymarket++;
          }
        }
        
        stats.recentResolutions.push({
          region: r,
          marketId: id,
          question: market.question?.substring(0, 60),
          outcome: res.outcome,
          aiePrediction: res.aiePrediction,
          polymarketFinal: res.polymarketFinal,
          aieBrier: res.aieBrierScore,
          polyBrier: res.polyBrierScore,
          aieBeatsPolymarket: res.aieBeatsPolymarket,
          resolvedAt: res.resolvedAt
        });
      }
      
      stats.byRegion[r] = {
        resolved: regionStats.resolved,
        aieAccuracy: regionStats.resolved > 0 ? 
          Math.round((regionStats.aieCorrect / regionStats.resolved) * 100) : null,
        aieBrier: regionStats.brierCount > 0 ? 
          (regionStats.aieBrierSum / regionStats.brierCount).toFixed(4) : null
      };
    }
    
    stats.recentResolutions.sort((a, b) => b.resolvedAt - a.resolvedAt);
    stats.recentResolutions = stats.recentResolutions.slice(0, 20);
    
    const response = {
      summary: {
        totalResolved: stats.totalResolved,
        aieAccuracy: stats.totalResolved > 0 ? 
          Math.round((stats.aieCorrect / stats.totalResolved) * 100) + '%' : 'N/A',
        polymarketAccuracy: stats.totalResolved > 0 ? 
          Math.round((stats.polyCorrect / stats.totalResolved) * 100) + '%' : 'N/A',
        aieBrierScore: stats.brierCount > 0 ? 
          (stats.aieBrierSum / stats.brierCount).toFixed(4) : 'N/A',
        polyBrierScore: stats.brierCount > 0 ? 
          (stats.polyBrierSum / stats.brierCount).toFixed(4) : 'N/A',
        aieBeatsPolymarket: stats.brierCount > 0 ?
          Math.round((stats.aieBeatsPolymarket / stats.brierCount) * 100) + '%' : 'N/A'
      },
      byRegion: stats.byRegion,
      recentResolutions: stats.recentResolutions
    };
    
    res.json({ ok: true, ...response });
    
  } catch (error) {
    logger.error("Error getting accuracy stats:", error);
    res.status(500).json({ error: error.message });
  }
});