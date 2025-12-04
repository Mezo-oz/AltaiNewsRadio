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
    /\bmiddle east\b/.test(lower)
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

// Export for use by other modules
module.exports.fetchAndStorePolymarketMarkets_Gamma = fetchAndStorePolymarketMarkets_Gamma;
module.exports.REGIONS = REGIONS;
