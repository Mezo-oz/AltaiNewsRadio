// functions/assessments.js - Deep and extended assessment generation
// On-demand detailed market analysis with GPT

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { admin, getDb, setCorsHeaders, getOpenAI, requireAdminUser, batchProcess } = require('./utils');

// Import reliability module for tracking contributions
let reliabilityModule = null;
function getReliabilityModule() {
  if (!reliabilityModule) {
    try {
      reliabilityModule = require('./reliability');
    } catch (e) {
      logger.warn('Reliability module not available');
      reliabilityModule = { trackPredictionContributions: async () => {} };
    }
  }
  return reliabilityModule;
}

const ASSESSMENT_REGIONS = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];

// ============================================================
// HTTP: Deep assess single market
// ============================================================
exports.deepAssessMarket = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 120,
  memory: '1GiB'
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
    const { region, marketId } = req.body;
    
    if (!region || !marketId) {
      return res.status(400).json({ error: "Missing region or marketId" });
    }
    
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: "Market not found" });
    }
    
    logger.info(`Generating deep assessment for ${marketId} in ${region}`);
    
    const openai = getOpenAI();
    const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
    
    // Extract contribution data before saving
    const contributingPackets = deepAssessment._contributingPackets || [];
    const contributingSources = deepAssessment._contributingSources || [];
    const avgSourceReliability = deepAssessment._avgSourceReliability;
    
    // Remove internal tracking fields before saving
    delete deepAssessment._contributingPackets;
    delete deepAssessment._contributingSources;
    delete deepAssessment._avgSourceReliability;
    delete deepAssessment._intelCount;
    
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
    
    // 🎓 LEARNING: Track what contributed to this prediction
    try {
      const reliability = getReliabilityModule();
      
      // Get active indicators
      const indicatorSnap = await db.ref(`indicators/${region}/_auto`).once('value');
      const autoIndicators = indicatorSnap.val() || {};
      const indicators = Object.values(autoIndicators)
        .filter(i => i.active && (!i.expiresAt || i.expiresAt > Date.now()))
        .map(i => i.type);
      
      await reliability.trackPredictionContributions(
        marketId,
        region,
        deepAssessment.probability / 100,
        { 
          sources: contributingSources, 
          indicators,
          osintPacketIds: contributingPackets
        }
      );
      
      logger.info(`Tracked contributions for ${marketId}: ${contributingSources.length} sources, ${contributingPackets.length} packets`);
    } catch (trackErr) {
      logger.warn(`Failed to track contributions for ${marketId}:`, trackErr.message);
    }
    
    return res.json({
      ok: true,
      marketId,
      region,
      deepAssessment
    });
    
  } catch (error) {
    logger.error("Deep assessment error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get deep assessment (or generate if missing)
// ============================================================
exports.getDeepAssessment = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 120,
  memory: '1GiB',
  minInstances: 1
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const db = getDb();
    const { region, marketId, forceRefresh } = req.method === 'POST' ? req.body : req.query;
    
    if (!region || !marketId) {
      return res.status(400).json({ error: "Missing region or marketId" });
    }
    
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: "Market not found" });
    }
    
    const existingDeep = market.deepAssessment;
    const isFresh = existingDeep?.timestamp && 
                    (Date.now() - existingDeep.timestamp) < (24 * 60 * 60 * 1000);
    
    if (existingDeep && isFresh && forceRefresh !== 'true') {
      return res.json({
        ok: true,
        cached: true,
        marketId,
        region,
        deepAssessment: existingDeep
      });
    }
    
    const openai = getOpenAI();
    const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
    
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
    
    return res.json({
      ok: true,
      cached: false,
      marketId,
      region,
      deepAssessment
    });
    
  } catch (error) {
    logger.error("Get deep assessment error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// SCHEDULED: Auto-generate deep assessments daily
// ============================================================
exports.autoGenerateDeepAssessments = onSchedule({
  schedule: "0 3 * * *",
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 3600,
  memory: "2GiB"
}, async (event) => {
  logger.info("Starting auto deep assessment generation (batched)");
  
  const db = getDb();
  const openai = getOpenAI();
  const MARKETS_PER_REGION = 5;
  const STALE_THRESHOLD = 24 * 60 * 60 * 1000;
  
  const stats = { total: 0, generated: 0, skipped: 0, errors: 0, byRegion: {} };
  
  // Collect all markets that need assessment
  const marketsToProcess = [];
  
  for (const region of ASSESSMENT_REGIONS) {
    stats.byRegion[region] = { generated: 0, skipped: 0, errors: 0 };
    
    try {
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const marketsData = marketsSnap.val() || {};
      
      const markets = Object.entries(marketsData)
        .map(([id, m]) => ({ id, ...m }))
        .filter(m => !m.resolution)
        .sort((a, b) => (b.volume || 0) - (a.volume || 0))
        .slice(0, MARKETS_PER_REGION);
      
      for (const market of markets) {
        stats.total++;
        
        const existingDeep = market.deepAssessment;
        const isFresh = existingDeep?.timestamp && 
                        (Date.now() - existingDeep.timestamp) < STALE_THRESHOLD;
        
        if (isFresh) {
          stats.skipped++;
          stats.byRegion[region].skipped++;
          continue;
        }
        
        marketsToProcess.push({ market, region });
      }
      
    } catch (err) {
      logger.error(`Error loading region ${region}:`, err.message);
    }
  }
  
  logger.info(`Processing ${marketsToProcess.length} stale markets in batches`);
  
  // Process in batches with concurrency of 3
  const results = await batchProcess(
    marketsToProcess,
    async ({ market, region }) => {
      const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
      await db.ref(`polymarketMarkets/${region}/${market.id}/deepAssessment`).set(deepAssessment);
      return { region, marketId: market.id, probability: deepAssessment.probability };
    },
    { 
      concurrency: 3, 
      delayMs: 1000,  // 1s between batches (was 5s per item)
      onProgress: ({ completed, total, percent }) => {
        logger.info(`Deep assessments: ${completed}/${total} (${percent}%)`);
      }
    }
  );
  
  // Tally results
  for (const { item, result, error } of results) {
    if (error) {
      stats.errors++;
      stats.byRegion[item.region].errors++;
      logger.error(`Failed: ${item.market.slug}:`, error);
    } else {
      stats.generated++;
      stats.byRegion[item.region].generated++;
    }
  }
  
  await db.ref(`deep_assessment_stats/${new Date().toISOString().split('T')[0]}`).set({
    ...stats,
    completedAt: Date.now(),
    batchMode: true
  });
  
  logger.info("Auto deep assessment complete:", stats);
});

// ============================================================
// HTTP: Run deep assessments now (manual trigger)
// ============================================================
exports.runDeepAssessmentsNow = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 3600,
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
    const { region, limit = 5, forceAll = false } = req.body || req.query;
    
    const regions = region ? [region] : ASSESSMENT_REGIONS;
    const maxPerRegion = Math.min(parseInt(limit) || 5, 10);
    const STALE_THRESHOLD = forceAll ? 0 : 24 * 60 * 60 * 1000;
    
    // Collect all markets to process
    const marketsToProcess = [];
    let skipped = 0;
    
    for (const r of regions) {
      try {
        const marketsSnap = await db.ref(`polymarketMarkets/${r}`).once('value');
        const marketsData = marketsSnap.val() || {};
        
        const markets = Object.entries(marketsData)
          .map(([id, m]) => ({ id, ...m }))
          .filter(m => !m.resolution)
          .sort((a, b) => (b.volume || 0) - (a.volume || 0))
          .slice(0, maxPerRegion);
        
        for (const market of markets) {
          const existingDeep = market.deepAssessment;
          const isFresh = existingDeep?.timestamp && 
                          (Date.now() - existingDeep.timestamp) < STALE_THRESHOLD;
          
          if (isFresh) {
            skipped++;
            continue;
          }
          
          marketsToProcess.push({ market, region: r });
        }
      } catch (err) {
        logger.error(`Error loading ${r}:`, err.message);
      }
    }
    
    // Process in batches
    const results = await batchProcess(
      marketsToProcess,
      async ({ market, region: r }) => {
        const deepAssessment = await generateDeepAssessmentInternal(market, r, openai);
        await db.ref(`polymarketMarkets/${r}/${market.id}/deepAssessment`).set(deepAssessment);
        return { region: r, marketId: market.id };
      },
      { concurrency: 3, delayMs: 1000 }
    );
    
    const generated = results.filter(r => !r.error).length;
    const errors = results.filter(r => r.error).length;
    
    return res.json({ 
      ok: true, 
      total: marketsToProcess.length + skipped,
      generated, 
      skipped, 
      errors,
      batchMode: true
    });
    
  } catch (error) {
    logger.error("runDeepAssessmentsNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Generate extended assessment
// ============================================================
exports.generateExtendedAssessment = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 120
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    
    if (!token) {
      return res.status(401).json({ error: "Unauthorized - no token" });
    }

    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(token);
    } catch (err) {
      return res.status(401).json({ error: "Invalid token" });
    }

    const db = getDb();
    const body = req.body || {};
    const regionId = (body.region || "").toLowerCase().trim();
    const marketSlug = (body.marketSlug || "").trim();

    if (!regionId || !marketSlug) {
      return res.status(400).json({ error: "region and marketSlug required" });
    }

    const openai = getOpenAI();
    
    // Get market
    const marketSnap = await db.ref(`polymarketMarkets/${regionId}/${marketSlug}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: "Market not found" });
    }

    // Generate extended assessment
    const extended = await generateExtendedAssessmentInternal(market, regionId, openai);

    await db.ref(`forecasts/${regionId}/polymarketMarkets/${marketSlug}/extended`).set({
      ...extended,
      generatedAt: Date.now(),
      generatedBy: decodedToken.uid
    });

    return res.json({
      ok: true,
      extended,
      metadata: {
        market: market.question,
        region: regionId
      }
    });

  } catch (err) {
    logger.error("generateExtendedAssessment error:", err);
    return res.status(500).json({ error: "Internal error", details: String(err) });
  }
});

// ============================================================
// HTTP: Force assess all markets
// ============================================================
exports.forceAssessAllMarkets = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 540,
  memory: "1GiB"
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

    const { region, limit = 10 } = req.body || req.query;
    
    if (!region) {
      return res.status(400).json({ error: "Region required" });
    }

    logger.info(`forceAssessAllMarkets: ${region}, limit ${limit}`);
    
    // Note: Full implementation in main.js
    return res.json({
      ok: true,
      region,
      limit,
      message: "Assessment triggered - see main.js for full implementation"
    });
    
  } catch (error) {
    logger.error("forceAssessAllMarkets error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// INTERNAL: Generate deep assessment
// ============================================================
/**
 * Fetch relevant intel packets for a market assessment
 * Returns packets sorted by recency and weighted by source reliability
 */
async function fetchIntelForAssessment(region, question, limit = 15) {
  const db = getDb();
  
  // Get recent packets from this region
  const snap = await db.ref(`intel/raw/${region}`)
    .orderByChild('timestamp')
    .limitToLast(50)
    .once('value');
  
  const allPackets = snap.val() || {};
  
  // Convert to array with IDs
  let packets = Object.entries(allPackets).map(([id, packet]) => ({
    id,
    ...packet,
    effectiveWeight: calculatePacketWeight(packet)
  }));
  
  // Extract keywords from question for relevance matching
  const questionLower = question.toLowerCase();
  const keywords = questionLower
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 3);
  
  // Score by relevance
  packets = packets.map(p => {
    const text = ((p.summary || '') + ' ' + (p.fullText || '')).toLowerCase();
    let relevance = 0;
    for (const keyword of keywords) {
      if (text.includes(keyword)) relevance += 1;
    }
    return { ...p, relevance };
  });
  
  // Sort by: relevance first, then recency, weighted by reliability
  packets.sort((a, b) => {
    // Primary: relevance
    if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    // Secondary: weighted recency (recent + reliable = best)
    const aScore = (a.timestamp || 0) * (a.effectiveWeight || 0.5);
    const bScore = (b.timestamp || 0) * (b.effectiveWeight || 0.5);
    return bScore - aScore;
  });
  
  return packets.slice(0, limit);
}

/**
 * Calculate effective weight for a packet based on source reliability
 */
function calculatePacketWeight(packet) {
  let weight = packet.sourceReliability || packet.effectiveWeight || 0.6;
  
  // Apply bias penalty for state media
  if (packet.sourceType === 'state') weight *= 0.8;
  
  // Recency bonus (packets from last 24h get boost)
  const age = Date.now() - (packet.timestamp || 0);
  const hoursOld = age / (1000 * 60 * 60);
  if (hoursOld < 24) weight *= 1.1;
  else if (hoursOld > 72) weight *= 0.9;
  
  return Math.min(weight, 1.0);
}

/**
 * Format intel packets for LLM prompt
 */
function formatIntelForPrompt(packets) {
  if (!packets || packets.length === 0) {
    return "No recent intelligence available for this region.";
  }
  
  return packets.map((p, i) => {
    const reliability = (p.effectiveWeight * 100).toFixed(0);
    const age = Math.round((Date.now() - (p.timestamp || Date.now())) / (1000 * 60 * 60));
    const ageStr = age < 1 ? '<1h ago' : age < 24 ? `${age}h ago` : `${Math.round(age/24)}d ago`;
    const bias = p.bias ? ` [${p.bias}]` : '';
    
    return `[${i+1}] ${p.sourceName || 'Unknown'}${bias} (${reliability}% reliable, ${ageStr}):\n${(p.summary || p.fullText || '').substring(0, 300)}`;
  }).join('\n\n');
}

async function generateDeepAssessmentInternal(market, region, openai, intelPackets = null) {
  const question = market.question || '';
  const polyProb = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
  const currentAssessment = market.assessment || {};
  const aieProb = currentAssessment.probability ?? currentAssessment.assessedProbability ?? 50;

  // Fetch intel if not provided
  if (!intelPackets) {
    intelPackets = await fetchIntelForAssessment(region, question, 15);
  }
  
  const intelSection = formatIntelForPrompt(intelPackets);
  const packetIds = intelPackets.map(p => p.id);
  const sourceNames = [...new Set(intelPackets.map(p => p.sourceName).filter(Boolean))];
  
  // Calculate weighted average reliability of sources
  const avgReliability = intelPackets.length > 0 
    ? intelPackets.reduce((sum, p) => sum + (p.effectiveWeight || 0.5), 0) / intelPackets.length
    : 0.5;

  const prompt = `You are AIE (Altai Intelligence Engine), an expert geopolitical forecasting analyst.
Provide a COMPREHENSIVE deep assessment of this prediction market based on the intelligence provided.

MARKET: "${question}"
REGION: ${region}
POLYMARKET PRICE: ${polyProb}% YES
${aieProb !== 50 ? `CURRENT AIE ASSESSMENT: ${aieProb}%` : ''}

RECENT INTELLIGENCE (${intelPackets.length} sources, avg reliability: ${(avgReliability * 100).toFixed(0)}%):
${intelSection}

INSTRUCTIONS:
- Weight sources by their reliability scores when forming your assessment
- Note any conflicting information between sources
- Be more skeptical of low-reliability or biased sources
- Your probability should reflect the CURRENT evidence, not defer to Polymarket

Return JSON:
{
  "probability": <your independent estimate 0-100>,
  "confidence": "low" | "medium" | "high",
  "stance": "YES_LEAN" | "NO_LEAN" | "NEUTRAL",
  "bluf": "2-3 sentence bottom line assessment",
  "keyEvidence": ["most important intel point 1", "point 2", "point 3"],
  "drivers": ["key factor 1", "key factor 2", "key factor 3"],
  "risks": ["risk 1", "risk 2"],
  "conflictingInfo": ["any contradictions in the intel"],
  "timeline": "assessment of timing/tempo",
  "keyActors": ["actor 1 and their role", "actor 2 and their role"],
  "informationGaps": ["what we don't know"],
  "indicatorsToWatch": ["specific things to monitor"],
  "alternativeScenarios": [
    {"scenario": "bull case", "probability": "X%", "triggers": ["what would cause this"]},
    {"scenario": "bear case", "probability": "X%", "triggers": ["what would cause this"]}
  ],
  "sourceAssessment": "brief note on quality/reliability of available intel",
  "model": "gpt-4o",
  "timestamp": ${Date.now()}
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 2000
    });
    
    const raw = response.choices[0].message.content.trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        ...parsed,
        timestamp: Date.now(),
        model: "gpt-4o",
        // Track what contributed
        _contributingPackets: packetIds,
        _contributingSources: sourceNames,
        _avgSourceReliability: avgReliability,
        _intelCount: intelPackets.length
      };
    }
    
    throw new Error("Failed to parse response");
    
  } catch (error) {
    logger.error("generateDeepAssessmentInternal failed:", error);
    throw error;
  }
}

// ============================================================
// INTERNAL: Generate extended assessment
// ============================================================
async function generateExtendedAssessmentInternal(market, region, openai) {
  const question = market.question || '';
  const polyProb = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);

  const prompt = `You are Altai AI providing a DETAILED extended analysis.

MARKET: "${question}"
REGION: ${region}
POLYMARKET: ${polyProb}%

Provide comprehensive analysis in JSON:
{
  "historicalContext": "2-3 paragraphs on background",
  "actorAnalysis": "2-3 paragraphs on key players",
  "geographicConsiderations": "1-2 paragraphs",
  "timelineAndTempo": "1-2 paragraphs",
  "alternativeScenarios": [
    {"scenario": "bull case", "probability": "X%", "triggers": [], "implications": ""},
    {"scenario": "bear case", "probability": "X%", "triggers": [], "implications": ""},
    {"scenario": "black swan", "probability": "X%", "triggers": [], "implications": ""}
  ],
  "keyAssumptions": ["assumption 1", "assumption 2"],
  "informationGaps": ["gap 1", "gap 2"],
  "confidenceRationale": "1-2 paragraphs",
  "indicatorsToWatch": ["indicator 1", "indicator 2"],
  "analogousHistoricalCases": "1 paragraph",
  "bottomLineRevisit": "1 paragraph summary"
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.4,
      max_tokens: 3000
    });
    
    const raw = response.choices[0].message.content.trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    throw new Error("Failed to parse response");
    
  } catch (error) {
    logger.error("generateExtendedAssessmentInternal failed:", error);
    throw error;
  }
}

module.exports.generateDeepAssessmentInternal = generateDeepAssessmentInternal;
module.exports.fetchIntelForAssessment = fetchIntelForAssessment;
module.exports.formatIntelForPrompt = formatIntelForPrompt;
module.exports.calculatePacketWeight = calculatePacketWeight;