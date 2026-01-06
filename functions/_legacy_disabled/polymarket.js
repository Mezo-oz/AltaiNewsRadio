// functions/polymarket.js - Polymarket Gamma API integration
// Fetches geopolitical markets, classifies by region, updates forecasts

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, getOpenAI, requireAdminUser, embedText } = require('./utils');

const GAMMA_MARKETS_URL = "https://gamma-api.polymarket.com/markets";

const REGIONS = [
  "ukraine", "gaza", "israel", "china", "thailand_cambodia", "venezuela",
  "middle_east", "india_pakistan", "iran", "south_korea", "yemen", "syria",
  "turkey", "sudan", "myanmar", "mali"
];

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function normalizeMarketSlug(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/--+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractProbability(outcomes) {
  if (!Array.isArray(outcomes)) return null;
  const yes = outcomes.find(o => o.name.toLowerCase() === "yes");
  return yes?.price != null ? Number(yes.price) : null;
}

function isSportsMarket(lower) {
  return (
    /\bfif-[a-z]{3}-[a-z]{3}-\d/.test(lower) ||
    /\bfifa\b/.test(lower) ||
    /\buefa\b/.test(lower) ||
    /\bnba\b/.test(lower) ||
    /\bnfl\b/.test(lower) ||
    /\bncaa\b/.test(lower) ||
    /\bmlb\b/.test(lower) ||
    /\bover\/under\b/.test(lower) ||
    /\bvs\b/.test(lower) ||
    /\bspread\b/.test(lower) ||
    /\bodds\b/.test(lower)
  );
}

function isGeopoliticalMarket(lower) {
  return (
    // Countries/regions
    /\bukraine\b/.test(lower) ||
    /\brussia\b/.test(lower) ||
    /\bgaza\b/.test(lower) ||
    /\bisrael\b/.test(lower) ||
    /\bhamas\b/.test(lower) ||
    /\biran\b/.test(lower) ||
    /\btaiwan\b/.test(lower) ||
    /\bchina\b/.test(lower) ||
    /\bvenezuela\b/.test(lower) ||
    /\bcambodia\b/.test(lower) ||
    /\bthailand\b/.test(lower) ||
    /\bpakistan\b/.test(lower) ||
    /\bindia\b/.test(lower) ||
    /\byemen\b/.test(lower) ||
    /\bsyria\b/.test(lower) ||
    /\bkorea\b/.test(lower) ||
    /\brafah\b/.test(lower) ||
    /\bmiddle east\b/.test(lower) ||
    /\bpalestine\b/.test(lower) ||
    /\bpalestinian\b/.test(lower) ||
    /\blebanon\b/.test(lower) ||
    /\bhezbollah\b/.test(lower) ||
    /\biraq\b/.test(lower) ||
    /\bafghanistan\b/.test(lower) ||
    /\bnorth korea\b/.test(lower) ||
    /\bputin\b/.test(lower) ||
    /\bzelensky\b/.test(lower) ||
    /\bnetanyahu\b/.test(lower) ||
    /\bcrimea\b/.test(lower) ||
    /\bdonbas\b/.test(lower) ||
    /\bkherson\b/.test(lower) ||
    /\bzaporizhzhia\b/.test(lower) ||
    /\bmariupol\b/.test(lower) ||
    /\bkharkiv\b/.test(lower) ||
    // Conflict terms
    /\bwar\b/.test(lower) ||
    /\binvasion\b/.test(lower) ||
    /\bceasefire\b/.test(lower) ||
    /\bsanctions?\b/.test(lower) ||
    /\bmilitary\b/.test(lower) ||
    /\bnato\b/.test(lower) ||
    /\bnuclear\b/.test(lower) ||
    /\bmissile\b/.test(lower) ||
    /\bdrone strike\b/.test(lower) ||
    /\bairstrike\b/.test(lower) ||
    /\bterrorist\b/.test(lower) ||
    /\bterrorism\b/.test(lower)
  );
}

function classifyRegionImproved(title) {
  const t = title.toLowerCase();

  const pairs = [
    ["ukraine", "ukraine"],
    ["kharkiv", "ukraine"],
    ["donetsk", "ukraine"],
    ["crimea", "ukraine"],
    ["russia", "ukraine"],
    ["gaza", "gaza"],
    ["rafah", "gaza"],
    ["israel", "israel"],
    ["iran", "iran"],
    ["yemen", "yemen"],
    ["syria", "syria"],
    ["turkey", "turkey"],
    ["china", "china"],
    ["taiwan", "china"],
    ["south korea", "south_korea"],
    ["india", "india_pakistan"],
    ["pakistan", "india_pakistan"],
    ["venezuela", "venezuela"],
    ["thailand", "thailand_cambodia"],
    ["cambodia", "thailand_cambodia"]
  ];

  for (const [needle, region] of pairs) {
    if (t.includes(needle)) return region;
  }

  return null;
}

async function fetchGammaMarketsPage(offset, limit = 500) {
  const url = `${GAMMA_MARKETS_URL}?closed=false&limit=${limit}&offset=${offset}`;
  logger.info(`Fetching Gamma markets page: ${url}`);

  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    logger.error("Gamma markets API failed:", res.status, text);
    throw new Error(`Gamma markets API error ${res.status}`);
  }

  const data = await res.json();
  if (!Array.isArray(data)) {
    logger.warn("Gamma /markets response is not an array, got:", typeof data);
    return [];
  }
  return data;
}

async function indexMarketForRag(regionId, slug, market) {
  const db = getDb();
  const text = [
    market.question || "",
    market.slug || "",
    market.category || "",
    market.url || ""
  ].join("\n").trim();

  if (!text) return;

  const embedding = await embedText(text);

  await db.ref(`marketEmbeddings/${regionId}/${slug}`).set({
    embedding,
    refPath: `polymarketMarkets/${regionId}/${slug}`,
    timestamp: Date.now()
  });
}

// ============================================================
// MAIN FETCH FUNCTION
// ============================================================

async function fetchAndStorePolymarketMarkets_Gamma(options = {}) {
  const { runIntelligence = false } = options;
  const db = getDb();
  logger.info("=== Starting Gamma geopolitical importer ===", { runIntelligence });

  const byRegion = {};
  const pageSize = 500;
  let offset = 0;

  // Fetch and classify markets
  while (true) {
    let markets;
    try {
      markets = await fetchGammaMarketsPage(offset, pageSize);
    } catch (err) {
      logger.error("Gamma API fetch failed:", err);
      break;
    }

    if (!markets || markets.length === 0) break;
    logger.info(`Processing ${markets.length} markets from offset ${offset}`);

    for (const m of markets) {
      const event = Array.isArray(m.events) && m.events.length > 0 ? m.events[0] : null;
      const title = event?.title || m?.title || m?.question || m.slug || "";
      const lower = title.toLowerCase();

      if (isSportsMarket(lower)) continue;
      if (!isGeopoliticalMarket(lower)) continue;

      const region = classifyRegionImproved(title);
      if (!region || !REGIONS.includes(region)) continue;

      let names = m.outcomes;
      let prices = m.outcomePrices;
      try {
        if (typeof names === "string") names = JSON.parse(names);
        if (typeof prices === "string") prices = JSON.parse(prices);
      } catch (_) {}

      const outcomes = Array.isArray(names)
        ? names.map((name, idx) => ({
            name,
            price: Array.isArray(prices) && prices[idx] != null ? Number(prices[idx]) : null
          }))
        : [];

      const slug = normalizeMarketSlug(m.slug || title);

      const record = {
        category: "Geopolitics",
        question: title,
        slug,
        url: `https://polymarket.com/event/${slug}`,
        endDate: event?.endDateIso ? Date.parse(event.endDateIso) || null : null,
        lastUpdated: Date.now(),
        volume: Number(m.volume) || 0,
        outcomes,
        image: event?.image || null
      };

      if (!byRegion[region]) byRegion[region] = {};
      byRegion[region][slug] = record;
    }

    if (markets.length < pageSize) break;
    offset += pageSize;
  }

  const regions = Object.keys(byRegion);
  logger.info("Regions detected from Gamma:", regions);

  if (!regions.length) {
    logger.warn("No geopolitical markets found from Gamma; aborting write.");
    return;
  }

  // Write to database (preserve existing assessments)
  try {
    const existingData = {};
    for (const region of regions) {
      const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
      existingData[region] = snap.val() || {};
    }
    
    for (const [region, markets] of Object.entries(byRegion)) {
      for (const [slug, record] of Object.entries(markets)) {
        const existingAssessment = existingData[region]?.[slug]?.assessment;
        if (existingAssessment) {
          record.assessment = existingAssessment;
          logger.info(`Preserved assessment for ${region}/${slug}`);
        }
      }
    }
    
    await db.ref("polymarketMarkets").set(byRegion);
    logger.info("polymarketMarkets cache updated (assessments preserved).");
  } catch (err) {
    logger.error("Failed writing polymarketMarkets:", err);
    return;
  }

  // Write baseline forecasts + market embeddings
  const now = Date.now();

  for (const [region, markets] of Object.entries(byRegion)) {
    for (const [slug, info] of Object.entries(markets)) {
      const latestPath = `forecasts/${region}/polymarketMarkets/${slug}/latest`;
      const histPath = `forecasts/${region}/polymarketMarkets/${slug}/history/${now}`;

      const baseline = extractProbability(info.outcomes);

      const latestPayload = {
        question: info.question,
        slug: info.slug,
        baselinePolymarket: baseline,
        volume: info.volume,
        updatedAt: now
      };

      await db.ref(latestPath).set(latestPayload);
      await db.ref(histPath).set({
        baselinePolymarket: baseline,
        timestamp: now
      });

      try {
        await indexMarketForRag(region, slug, latestPayload);
      } catch (err) {
        logger.error("indexMarketForRag failed:", { region, slug, error: String(err) });
      }
    }
  }

  logger.info("Baseline market forecasts + RAG market embeddings updated from Gamma.");

  // Skip intel generation if not requested
  if (!runIntelligence) {
    logger.info("runIntelligence = false; skipping Altai intel generation.");
    return;
  }

  logger.info("=== Gamma importer complete (intel generation skipped - run separately) ===");
}

// ============================================================
// SCHEDULED: Refresh markets every 6 hours
// ============================================================
exports.refreshPolymarketMarkets = onSchedule({
  schedule: "every 6 hours",
  timeZone: "UTC",
  memory: "1GiB",
  timeoutSeconds: 300,
  secrets: ["OPENAI_API_KEY"]
}, async () => {
  try {
    await fetchAndStorePolymarketMarkets_Gamma({ runIntelligence: false });
  } catch (err) {
    logger.error("Scheduled Polymarket Gamma importer failed:", err);
  }
});

// ============================================================
// HTTP: Manual refresh
// ============================================================
exports.refreshPolymarketMarkets_manual = onRequest({
  memory: "1GiB",
  timeoutSeconds: 300,
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  try {
    await fetchAndStorePolymarketMarkets_Gamma({ runIntelligence: false });
    res.status(200).send("Polymarket markets refreshed from Gamma API.");
  } catch (err) {
    logger.error("Manual Polymarket Gamma importer failed:", err);
    res.status(500).send("Error: " + err.message);
  }
});

// ============================================================
// HTTP: Fix market stances (retroactive correction)
// ============================================================
exports.fixMarketStances = onRequest({
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const db = getDb();
    const openai = getOpenAI();
    const body = req.body || {};
    const regionId = (body.region || "").toLowerCase().trim();
    const dryRun = body.dryRun !== false;
    const limit = Math.min(body.limit || 20, 100);

    if (!regionId) {
      return res.status(400).json({ error: "region required" });
    }

    const marketsSnap = await db.ref(`forecasts/${regionId}/markets`).once("value");
    const marketsData = marketsSnap.val() || {};
    
    const marketSlugs = Object.keys(marketsData);
    const toProcess = marketSlugs.slice(0, limit);

    logger.info(`Processing ${toProcess.length} markets in ${regionId}`, { dryRun });

    const results = [];
    let updated = 0;
    let skipped = 0;
    let failed = 0;

    for (const slug of toProcess) {
      try {
        const marketData = marketsData[slug];
        const latest = marketData.latest;

        if (!latest || !latest.altaiProbability) {
          skipped++;
          results.push({ slug, status: "skipped", reason: "no assessment or probability" });
          continue;
        }

        const altaiProb = latest.altaiProbability;
        const currentStance = latest.stance || "UNKNOWN";
        const altaiPercent = altaiProb * 100;
        
        let correctStance;
        let likelihoodTerm;

        if (altaiPercent >= 60) {
          correctStance = "YES_LEAN";
          if (altaiPercent >= 80) likelihoodTerm = "HIGHLY LIKELY";
          else if (altaiPercent >= 70) likelihoodTerm = "LIKELY";
          else likelihoodTerm = "MODERATELY LIKELY";
        } else if (altaiPercent <= 40) {
          correctStance = "NO_LEAN";
          if (altaiPercent <= 20) likelihoodTerm = "HIGHLY UNLIKELY";
          else if (altaiPercent <= 30) likelihoodTerm = "UNLIKELY";
          else likelihoodTerm = "MODERATELY UNLIKELY";
        } else {
          correctStance = "NEUTRAL";
          likelihoodTerm = "EVEN CHANCE";
        }

        const needsFix = currentStance !== correctStance || !latest.bluf?.includes(likelihoodTerm);

        if (!needsFix) {
          skipped++;
          results.push({
            slug,
            status: "skipped",
            reason: "already correct",
            stance: correctStance,
            probability: altaiPercent.toFixed(1) + "%"
          });
          continue;
        }

        const question = latest.question || "";
        const drivers = latest.drivers || [];
        const keyEvidence = drivers.slice(0, 2).join("; ") || "available evidence";

        const fixPrompt = `You are Altai AI — a senior intelligence analyst. Rewrite the BLUF for this assessment.

MARKET: "${question}"
PROBABILITY: ${altaiPercent.toFixed(1)}%
REQUIRED STANCE: ${correctStance}
REQUIRED LIKELIHOOD TERM: ${likelihoodTerm}

Write a professional BLUF starting with "Altai assesses it is ${likelihoodTerm} that..."
Return ONLY the BLUF text.`;

        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: "You are a professional intelligence analyst." },
            { role: "user", content: fixPrompt }
          ],
          temperature: 0.3,
          max_tokens: 200
        });

        const newBluf = completion.choices?.[0]?.message?.content?.trim() || latest.bluf;

        if (!dryRun) {
          const updates = {
            stance: correctStance,
            bluf: newBluf,
            lastUpdated: Date.now(),
            retroactivelyFixed: true,
            previousStance: currentStance
          };

          await db.ref(`forecasts/${regionId}/polymarketMarkets/${slug}/latest`).update(updates);

          if (latest.lastUpdated) {
            await db.ref(`forecasts/${regionId}/polymarketMarkets/${slug}/history/${latest.lastUpdated}`).update(updates);
          }

          updated++;
        }

        results.push({
          slug,
          status: dryRun ? "would_update" : "updated",
          question: question.substring(0, 80),
          probability: altaiPercent.toFixed(1) + "%",
          oldStance: currentStance,
          newStance: correctStance,
          likelihoodTerm
        });

      } catch (err) {
        failed++;
        logger.error(`Error fixing market ${slug}:`, err);
        results.push({ slug, status: "failed", error: String(err) });
      }
    }

    return res.status(200).json({
      ok: true,
      dryRun,
      region: regionId,
      summary: {
        processed: toProcess.length,
        updated: dryRun ? 0 : updated,
        wouldUpdate: dryRun ? (toProcess.length - skipped - failed) : 0,
        skipped,
        failed
      },
      results
    });

  } catch (err) {
    logger.error("fixMarketStances error:", err);
    return res.status(500).json({ error: "Internal error", details: String(err) });
  }
});

// ============================================================
// HTTP: Import resolved/closed markets for learning
// ============================================================
exports.importResolvedMarkets = onRequest({
  timeoutSeconds: 540,
  memory: '1GiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const db = getDb();
    const { limit = 500, dryRun = false } = req.body || req.query;
    
    logger.info(`Importing resolved markets (limit: ${limit}, dryRun: ${dryRun})`);
    
    const stats = {
      fetched: 0,
      geopolitical: 0,
      imported: 0,
      alreadyExists: 0,
      resolved: 0,
      learned: 0,
      errors: 0,
      byRegion: {}
    };
    
    // Fetch closed markets from Polymarket
    let allMarkets = [];
    let offset = 0;
    const batchSize = 100;
    
    while (allMarkets.length < limit) {
      const url = `${GAMMA_MARKETS_URL}?closed=true&limit=${batchSize}&offset=${offset}`;
      logger.info(`Fetching: ${url}`);
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Gamma API error: ${response.status}`);
      }
      
      const markets = await response.json();
      if (!markets || markets.length === 0) break;
      
      allMarkets = allMarkets.concat(markets);
      offset += batchSize;
      
      // Rate limit
      await new Promise(r => setTimeout(r, 200));
    }
    
    stats.fetched = allMarkets.length;
    logger.info(`Fetched ${allMarkets.length} closed markets`);
    
    // Filter for geopolitical markets
    const geoMarkets = allMarkets.filter(m => {
      const title = (m.question || m.title || '').toLowerCase();
      if (isSportsMarket(title)) return false;
      return isGeopoliticalMarket(title);
    });
    
    stats.geopolitical = geoMarkets.length;
    logger.info(`Found ${geoMarkets.length} geopolitical markets`);
    
    // Import reliability module
    let reliabilityModule = null;
    try {
      reliabilityModule = require('./reliability');
      logger.info('✓ Reliability module loaded successfully');
      stats.reliabilityModuleLoaded = true;
    } catch (e) {
      logger.error('✗ Reliability module failed to load:', e.message);
      stats.reliabilityModuleError = e.message;
      stats.reliabilityModuleLoaded = false;
    }
    
    // Process each market
    for (const market of geoMarkets) {
      try {
        const title = market.question || market.title || '';
        const region = classifyRegionImproved(title);
        
        if (!region) {
          logger.warn(`Could not classify region for: ${title.substring(0, 50)}`);
          continue;
        }
        
        stats.byRegion[region] = stats.byRegion[region] || { imported: 0, learned: 0 };
        
        const slug = normalizeMarketSlug(market.slug || title);
        const marketId = slug;
        
        // Check if already exists
        const existingSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        if (existingSnap.exists()) {
          stats.alreadyExists++;
          continue;
        }
        
        // Determine resolution - for CLOSED markets, the higher price wins
        const outcomes = market.outcomes || [];
        
        // Debug: log outcome structure for first few markets
        if (!stats._debugCount) stats._debugCount = 0;
        if (stats._debugCount < 3) {
          stats._debugCount++;
          logger.info(`Market outcomes debug: ${JSON.stringify(outcomes).substring(0, 300)}`);
          logger.info(`Market keys: ${Object.keys(market).join(', ')}`);
        }
        
        // Try multiple ways to find yes/no prices
        let yesPrice = 0;
        let noPrice = 0;
        
        if (Array.isArray(outcomes) && outcomes.length >= 2) {
          // Standard format: [{name: "Yes", price: 0.85}, {name: "No", price: 0.15}]
          const yesOutcome = outcomes.find(o => 
            o.name?.toLowerCase() === 'yes' || o.outcome?.toLowerCase() === 'yes'
          );
          const noOutcome = outcomes.find(o => 
            o.name?.toLowerCase() === 'no' || o.outcome?.toLowerCase() === 'no'
          );
          
          yesPrice = parseFloat(yesOutcome?.price) || parseFloat(yesOutcome?.probability) || 0;
          noPrice = parseFloat(noOutcome?.price) || parseFloat(noOutcome?.probability) || 0;
          
          // Fallback: if names don't match, just use first two outcomes
          if (yesPrice === 0 && noPrice === 0 && outcomes.length >= 2) {
            yesPrice = parseFloat(outcomes[0]?.price) || parseFloat(outcomes[0]?.probability) || 0;
            noPrice = parseFloat(outcomes[1]?.price) || parseFloat(outcomes[1]?.probability) || 0;
          }
        }
        
        // Also check for outcomePrices field (different API format)
        if (yesPrice === 0 && market.outcomePrices) {
          try {
            const prices = typeof market.outcomePrices === 'string' 
              ? JSON.parse(market.outcomePrices) 
              : market.outcomePrices;
            if (Array.isArray(prices) && prices.length >= 2) {
              yesPrice = parseFloat(prices[0]) || 0;
              noPrice = parseFloat(prices[1]) || 0;
            }
          } catch (e) {
            logger.warn('Could not parse outcomePrices:', e.message);
          }
        }
        
        let resolution = null;
        
        // For closed markets, whoever has the higher price won
        // Require at least 60% to be confident
        if (yesPrice >= 0.60 && yesPrice > noPrice) {
          resolution = {
            outcome: 'YES',
            outcomeBoolean: true,
            resolvedAt: market.endDate ? new Date(market.endDate).getTime() : Date.now(),
            polymarketFinal: Math.round(yesPrice * 100)
          };
        } else if (noPrice >= 0.60 && noPrice > yesPrice) {
          resolution = {
            outcome: 'NO',
            outcomeBoolean: false,
            resolvedAt: market.endDate ? new Date(market.endDate).getTime() : Date.now(),
            polymarketFinal: Math.round((1 - noPrice) * 100)
          };
        }
        
        if (!resolution) {
          // Market closed but outcome too close to call
          stats.skippedAmbiguous = (stats.skippedAmbiguous || 0) + 1;
          logger.info(`Skipping ambiguous: ${title.substring(0, 50)} (YES=${yesPrice}, NO=${noPrice})`);
          continue;
        }
        
        stats.resolved++;
        
        // Build market object
        const marketData = {
          question: title,
          slug,
          url: market.url || `https://polymarket.com/event/${slug}`,
          category: market.category || 'Geopolitics',
          image: market.image || null,
          volume: market.volume || 0,
          outcomes: [
            { name: 'Yes', price: yesPrice },
            { name: 'No', price: noPrice }
          ],
          lastUpdated: Date.now(),
          importedFrom: 'resolved_backfill',
          resolution
        };
        
        if (dryRun) {
          logger.info(`[DRY RUN] Would import: ${region}/${marketId} → ${resolution.outcome}`);
        } else {
          // Save to database
          await db.ref(`polymarketMarkets/${region}/${marketId}`).set(marketData);
          stats.imported++;
          stats.byRegion[region].imported++;
          
          // Track for learning (use generic sources based on region)
          if (reliabilityModule) {
            const regionSources = getRegionDefaultSources(region);
            logger.info(`🎓 Learning: ${marketId}, sources: ${regionSources.join(', ')}`);
            
            try {
              // Create a prediction record as if we had assessed it
              // Use Polymarket's final price as "our" prediction for learning purposes
              await reliabilityModule.trackPredictionContributions(
                marketId,
                region,
                yesPrice,  // Use final price as proxy for assessment
                { sources: regionSources, indicators: [] }
              );
              logger.info(`   ✓ Tracked contributions for ${marketId}`);
              
              // Now trigger learning
              const learnResult = await reliabilityModule.learnFromResolution(
                marketId,
                resolution.outcome
              );
              
              logger.info(`   Learning result: ${JSON.stringify(learnResult)}`);
              
              if (learnResult.learned) {
                stats.learned++;
                stats.byRegion[region].learned++;
              } else {
                stats.learnSkipped = stats.learnSkipped || [];
                stats.learnSkipped.push({ marketId, reason: learnResult.reason });
              }
            } catch (learnErr) {
              logger.error(`   ✗ Learning error for ${marketId}:`, learnErr.message);
              stats.learnErrors = (stats.learnErrors || 0) + 1;
            }
          } else {
            logger.warn('Reliability module not loaded - skipping learning');
            stats.reliabilityModuleLoaded = false;
          }
        }
        
      } catch (err) {
        stats.errors++;
        stats.errorDetails = stats.errorDetails || [];
        stats.errorDetails.push({
          title: (market.question || market.title || '').substring(0, 50),
          error: err.message
        });
        logger.error(`Error processing market:`, err.message);
      }
    }
    
    logger.info('Import complete:', stats);
    
    // Trim error details if too many
    if (stats.errorDetails && stats.errorDetails.length > 10) {
      stats.errorDetails = stats.errorDetails.slice(0, 10);
      stats.errorDetails.push({ note: '... and more' });
    }
    
    return res.json({
      ok: true,
      dryRun,
      ...stats
    });
    
  } catch (error) {
    logger.error('importResolvedMarkets error:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get default sources for a region (for bootstrapping learning)
 */
function getRegionDefaultSources(region) {
  const sourceMap = {
    'ukraine': ['ISW', 'UK_MOD', 'Reuters', 'DeepState'],
    'gaza': ['Reuters', 'Al Jazeera', 'AP', 'BBC'],
    'israel': ['Reuters', 'AP', 'BBC'],
    'iran': ['Reuters', 'AP', 'BBC', 'Al Jazeera'],
    'china': ['Reuters', 'AP', 'BBC', 'Xinhua'],
    'yemen': ['Reuters', 'Al Jazeera', 'AP'],
    'syria': ['Reuters', 'AP', 'ISW'],
    'south_korea': ['Reuters', 'AP', 'BBC'],
    'india_pakistan': ['Reuters', 'AP', 'BBC'],
    'venezuela': ['Reuters', 'AP'],
    'default': ['Reuters', 'AP', 'BBC']
  };
  
  return sourceMap[region] || sourceMap['default'];
}

// Export for use by other modules
module.exports.fetchAndStorePolymarketMarkets_Gamma = fetchAndStorePolymarketMarkets_Gamma;
module.exports.REGIONS = REGIONS;
module.exports.getRegionDefaultSources = getRegionDefaultSources;
