// functions/index.js - Clean patched version with AIE + RAG + OSINT
const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { 
  onValueDeleted,
  onValueUpdated,
  onValueCreated,
  onValueWritten
} = require("firebase-functions/v2/database");


const admin = require("firebase-admin");
admin.initializeApp();
const db = admin.database();

// ============================================================
// ADMIN SECURITY – ONLY ALLOWED USERS CAN WRITE OSINT
// ============================================================
const ALTAI_ADMIN_EMAILS = new Set([
  // TODO: replace with your real email(s), lowercased
  "admin@altainewsrad.io"
  // "second-admin@example.com",
]);

async function requireAdminUser(req) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (!token) {
    logger.warn("requireAdminUser: missing Authorization header");
    return null;
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    const email = (decoded.email || "").toLowerCase();
    const isAdminClaim = decoded.admin === true;

    if (!isAdminClaim && (!email || !ALTAI_ADMIN_EMAILS.has(email))) {
      logger.warn("requireAdminUser: unauthorized user:", email || decoded.uid);
      return null;
    }

    return decoded; // you can use decoded.uid / decoded.email if needed
  } catch (err) {
    logger.error("requireAdminUser: token verification failed:", err);
    return null;
  }
}

// ============================================================
// SAFE NUMBER PARSER — PREVENTS NaN ERRORS IN FIREBASE
// ============================================================
function toNumberSafe(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// ============================================================
// ALTAI OPENAI CLIENT (LAZY INIT)
// ============================================================
let openaiClient = null;
async function getOpenAIClient() {
  if (!openaiClient) {
    const OpenAI = (await import("openai")).default;
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

// ============================================================
// RAG Embeddings – OpenAI embedder
// ============================================================
async function embedText(text) {
  const openai = await getOpenAIClient();
  const resp = await openai.embeddings.create({
    model: "text-embedding-3-large",
    input: text
  });
  return resp.data[0].embedding;
}

function cosineSim(a, b) {
  let dot = 0, na = 0, nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// ============================================================
// RAG INDEXERS
// ============================================================
async function indexOsintPacket(region, packetId, packet) {
  const text = [
    packet.summary || "",
    packet.fullText || "",
    (packet.tags || []).join(", "),
    packet.sourceName || ""
  ].join("\n\n").trim();

  if (!text) return;

  const embedding = await embedText(text);

  await db.ref(`intelEmbeddings/${region}/${packetId}`).set({
    embedding,
    timestamp: packet.timestamp,
    refPath: `intel/raw/${region}/${packetId}`
  });
}

async function indexFeature(featureId, feature) {
  const text = `${feature.properties?.title || ""}\n${feature.properties?.description || ""}`;
  if (!text.trim()) return;

  const embedding = await embedText(text);

  await db.ref(`featureEmbeddings/${featureId}`).set({
    region: (feature.properties?.region || "").toLowerCase(),
    embedding,
    timestamp: feature.properties?.createdAt || Date.now()
  });
}

async function indexForecast(region, timestamp, forecast) {
  const text = [
    forecast.bluf || "",
    forecast.globalOsint || "",
    ...(forecast.keyEvents || []),
    ...(forecast.polymarketInterpretation || []),
    forecast.strategicForecast || ""
  ].join("\n\n");

  const embedding = await embedText(text);

  await db.ref(`forecastEmbeddings/${region}/${timestamp}`).set({
    embedding,
    refPath: `forecasts/${region}/regionIntel/history/${timestamp}`,
    timestamp
  });
}

// ============================================================
// MARKET EMBEDDINGS FOR RAG (PER REGION / PER SLUG)
// ============================================================

async function indexMarketForRag(regionId, slug, market) {
  // Build short text representing this market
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

/**
 * Load all market embeddings for a region.
 * Returns an array: [{ slug, embedding, refPath }, ...]
 */
async function loadMarketEmbeddings(regionId) {
  const snap = await db.ref(`marketEmbeddings/${regionId}`).once("value");
  const val = snap.val() || {};
  const out = [];
  for (const [slug, obj] of Object.entries(val)) {
    if (!Array.isArray(obj.embedding)) continue;
    out.push({
      slug,
      embedding: obj.embedding,
      refPath: obj.refPath || `polymarketMarkets/${regionId}/${slug}`
    });
  }
  return out;
}

/**
 * Given an OSINT packet and marketEmbeddings[], compute:
 * - which markets to link (top N above threshold)
 * - impact scores (for future richer use)
 *
 * This is pure RAG + math, no extra LLM calls.
 */
function computeOsintMarketImpact(packet, marketEmbeddings, packetEmbedding, options = {}) {
  const {
    similarityThreshold = 0.18,   // tune later
    maxLinkedMarkets = 5,
    maxImpact = 0.15              // 15 percentage points max shift envelope (for C later)
  } = options;

  const reliability = typeof packet.sourceReliability === "number"
    ? clamp(packet.sourceReliability, 0, 1)
    : 0.5;

  const strength = typeof packet.signalStrength === "number"
    ? clamp(packet.signalStrength, 0, 1)
    : 0.5;

  let dir = packet.signalDirection;
  if (dir === "escalation") dir = 1;
  else if (dir === "deescalation") dir = -1;
  else if (dir === "neutral") dir = 0;
  else if (typeof dir === "number" && [-1, 0, 1].includes(dir)) {
    // ok
  } else {
    dir = 0;
  }

  // impactLevel factor
  let impactFactor = 1.0;
  const impact = (packet.impactLevel || "").toLowerCase();
  if (impact === "high") impactFactor = 1.2;
  else if (impact === "medium") impactFactor = 1.1;

  const scored = [];

  for (const m of marketEmbeddings) {
    const score = cosineSim(packetEmbedding, m.embedding);
    if (!Number.isFinite(score) || score < similarityThreshold) continue;

    // base weight ~ similarity * reliability * strength
    const baseWeight = score * reliability * strength;
    const weighted = baseWeight * impactFactor;

    // Impact direction (for future direct delta usage)
    const deltaSigned = clamp(dir * weighted * maxImpact, -maxImpact, maxImpact);

    scored.push({
      slug: m.slug,
      similarity: score,
      reliability,
      strength,
      impactFactor,
      weight: weighted,
      deltaSigned
    });
  }

  // Sort by weight / similarity and take top N
  scored.sort((a, b) => b.weight - a.weight);
  const top = scored.slice(0, maxLinkedMarkets);

  const linkedMarkets = top.map(x => x.slug);
  const impacts = {};
  for (const x of top) {
    impacts[x.slug] = {
      similarity: x.similarity,
      weight: x.weight,
      deltaSigned: x.deltaSigned
    };
  }

  return { linkedMarkets, impacts, meta: { reliability, strength, dir, impactFactor } };
}

// ============================================================
// RAG RETRIEVAL – OSINT by region
// ============================================================
async function retrieveOsint(region, query, limit = 12) {
  const queryEmbed = await embedText(query);

  const snap = await db.ref(`intelEmbeddings/${region}`).once("value");
  const vals = snap.val() || {};

  const scored = [];

  for (const [id, obj] of Object.entries(vals)) {
    if (!obj.embedding) continue;
    const score = cosineSim(queryEmbed, obj.embedding);
    scored.push({ id, score, refPath: obj.refPath });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, limit);

  const packets = [];

  for (const item of top) {
    const pSnap = await db.ref(item.refPath).once("value");
    if (pSnap.exists()) {
      packets.push({
        score: item.score,
        ...pSnap.val()
      });
    }
  }

  return packets;
}

const { v4: uuidv4 } = require("uuid");

// ============================================================
// DELETE MEDIA WHEN A MARKER IS DELETED (V2 — FIXED)
// ============================================================
exports.deleteMarkerMedia = onValueDeleted(
  "/features/{featureId}",
  async (event) => {
    const data = event.data.val();
    const featureId = event.params.featureId;

    if (!data || !data.properties || !data.properties.image) {
      logger.info(`No image to delete for feature ${featureId}`);
      return;
    }

    const imageUrl = data.properties.image;
    const bucket = admin.storage().bucket();

    try {
      const encodedPath = imageUrl.split("/o/")[1].split("?")[0];
      const filePath = decodeURIComponent(encodedPath);

      await bucket.file(filePath).delete();
      logger.info(`Deleted media for feature ${featureId}: ${filePath}`);

    } catch (err) {
      logger.error(`Error deleting media for feature ${featureId}:`, err);
    }
  }
);

// ============================================================
// IMAGE PROXY
// ============================================================
exports.imageProxy = onRequest(async (req, res) => {
  try {
    const url =
      (req.query.url && String(req.query.url)) ||
      (req.body && req.body.url && String(req.body.url));

    if (!url) {
      res.status(400).send("Missing 'url' parameter.");
      return;
    }

    logger.info("Proxying image:", url);

    const response = await fetch(url);
    if (!response.ok) {
      logger.error(`Image fetch failed: ${response.status} ${response.statusText}`);
      res.status(response.status).send(`Failed: ${response.statusText}`);
      return;
    }

    const ct = response.headers.get("content-type") || "image/jpeg";
    res.set("Content-Type", ct);
    res.set("Cache-Control", "public, max-age=3600");

    const buffer = Buffer.from(await response.arrayBuffer());
    res.status(200).send(buffer);
  } catch (err) {
    logger.error("imageProxy error:", err);
    res.status(500).send("Internal Server Error");
  }
});

// ============================================================
// REGION CLASSIFIER — KEYWORD FALLBACK
// ============================================================
function classifyRegionFallback(question) {
  const q = (question || "").toLowerCase();

  if (/ukraine|kyiv|kiev|donetsk|luhansk|crimea|dnipro|odesa|odessa|kharkiv/.test(q)) return "ukraine";
  if (/gaza|rafah|hamas/.test(q)) return "gaza";
  if (/israel|tel aviv|idf|jerusalem|netanyahu/.test(q)) return "israel";
  if (/china|taiwan|beijing|pla|taipei|strait/.test(q)) return "china";
  if (/thailand|cambodia|bangkok|phnom penh/.test(q)) return "thailand_cambodia";
  if (/venezuela|maduro|caracas/.test(q)) return "venezuela";
  if (/middle east|saudi|iraq|jordan|gulf/.test(q)) return "middle_east";
  if (/india|pakistan|kashmir|delhi|islamabad/.test(q)) return "india_pakistan";
  if (/iran|tehran|irgc/.test(q)) return "iran";
  if (/korea|seoul|pyongyang/.test(q)) return "south_korea";
  if (/yemen|houthi|aden|bab el-mandeb/.test(q)) return "yemen";
  if (/syria|damascus|aleppo/.test(q)) return "syria";
  if (/turkey|ankara|erdogan/.test(q)) return "turkey";

  return null;
}

function inferRegionFromMarket(market) {
  const question = market.question || market.title || "";
  return classifyRegionFallback(question);
}

// ============================================================
// GAMMA MARKETS API (OFFICIAL)
// ============================================================
const GAMMA_MARKETS_URL = "https://gamma-api.polymarket.com/markets";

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


// =====================================================================
// POLYMARKET IMPORTER → OPTIONAL AUTO-RUN ALTAl INTEL
// =====================================================================

async function fetchAndStorePolymarketMarkets_Gamma(options = {}) {
  const { runIntelligence = false } = options;
  logger.info("=== Starting Gamma geopolitical importer ===", { runIntelligence });

  const byRegion = {};
  const pageSize = 500;
  let offset = 0;

  // ---------------- FETCH + CLASSIFY MARKETS ----------------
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

      // Skip obvious sports
      if (isSportsMarket(lower)) continue;

      // Skip non-geopolitics
      if (!isGeopoliticalMarket(lower)) continue;

      // Map to internal region id
      const region = classifyRegionImproved(title);
      if (!region || !REGIONS.includes(region)) continue;

      // Parse outcomes
      let names = m.outcomes;
      let prices = m.outcomePrices;
      try {
        if (typeof names === "string") names = JSON.parse(names);
        if (typeof prices === "string") prices = JSON.parse(prices);
      } catch (_) {}

      const outcomes = Array.isArray(names)
        ? names.map((name, idx) => ({
            name,
            price:
              Array.isArray(prices) && prices[idx] != null
                ? Number(prices[idx])
                : null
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

  // ---------------- WRITE POLYMARKET CACHE ----------------
  try {
    await db.ref("polymarketMarkets").set(byRegion);
    logger.info("polymarketMarkets cache updated.");
  } catch (err) {
    logger.error("Failed writing polymarketMarkets:", err);
    return;
  }

  // ---------------- WRITE BASELINE FORECASTS ----------------
    // ---------------- WRITE BASELINE FORECASTS + MARKET EMBEDDINGS ----------------
  const now = Date.now();

  for (const [region, markets] of Object.entries(byRegion)) {
    for (const [slug, info] of Object.entries(markets)) {
      const latestPath = `forecasts/${region}/markets/${slug}/latest`;
      const histPath   = `forecasts/${region}/markets/${slug}/history/${now}`;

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

      // NEW: index market for RAG so OSINT packets can link to it
      try {
        await indexMarketForRag(region, slug, latestPayload);
      } catch (err) {
        logger.error("indexMarketForRag failed:", { region, slug, error: String(err) });
      }
    }
  }

  logger.info("Baseline market forecasts + RAG market embeddings updated from Gamma.");

  logger.info("Baseline market forecasts updated from Gamma.");

  // ---------------- OPTIONAL: AUTO-RUN INTEL ----------------
  if (!runIntelligence) {
    logger.info("runIntelligence = false; skipping Altai intel generation.");
    return;
  }

  // 1) Market intel for every market
  for (const [region, markets] of Object.entries(byRegion)) {
    logger.info(`Running market intel for region: ${region}`);
    for (const slug of Object.keys(markets)) {
      try {
        logger.info(`→ runMarketIntel(${region}, ${slug})`);
        await runMarketIntel(region, slug);
      } catch (err) {
        logger.error(`runMarketIntel failed for ${region}/${slug}:`, err);
      }
    }
  }

  // 2) Region intel for every region
  for (const region of regions) {
    try {
      logger.info(`→ runRegionIntel(${region})`);
      await runRegionIntel(region);
    } catch (err) {
      logger.error(`runRegionIntel failed for ${region}:`, err);
    }
  }

  // 3) Global intel
  try {
    logger.info("→ runGlobalIntel()");
    await runGlobalIntel();
  } catch (err) {
    logger.error("runGlobalIntel failed:", err);
  }

  logger.info("=== Gamma importer + Altai intel pipeline complete ===");
}

// ---------------------------------------------------------------------
// Wrappers – you can choose whether scheduled job runs full intel.
// For now, we run full intel on schedule AND manual. If that's too
// expensive, set runIntelligence:false in the scheduled version.
// ---------------------------------------------------------------------

exports.refreshPolymarketMarkets = onSchedule(
  {
    schedule: "every 30 minutes",
    timeZone: "UTC",
    memory: "512MiB",
    timeoutSeconds: 180,
    secrets: ["OPENAI_API_KEY"],   // <-- ADD THIS
  },
  async () => {
    try {
      await fetchAndStorePolymarketMarkets_Gamma({ runIntelligence: true });
    } catch (err) {
      logger.error("Scheduled Polymarket Gamma importer failed:", err);
    }
  }
);

exports.refreshPolymarketMarkets_manual = onRequest(
  {
    memory: "512MiB",
    timeoutSeconds: 180,
    secrets: ["OPENAI_API_KEY"],
  },
  async (req, res) => {
    try {
      // DISABLE ADMIN CHECK FOR DEBUGGING
      // const user = await requireAdminUser(req);
      // if (!user) return res.status(401).json({ error: "Unauthorized" });

      await fetchAndStorePolymarketMarkets_Gamma({ runIntelligence: true });
      res.status(200).send("Polymarket markets + Altai intel refreshed from Gamma API.");
    } catch (err) {
      logger.error("Manual Polymarket Gamma importer failed:", err);
      res.status(500).send("Error: " + err.message);
    }
  }
);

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
    /\bnfl\b/.test(lower) ||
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


// ============================================================
// AUTH GATE FOR LOCKING /editor AND /analysis
// ============================================================
const path = require("path");

exports.authGate = onRequest(async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;

    if (!token) {
      return res.status(401).send("Unauthorized");
    }

    const decoded = await admin.auth().verifyIdToken(token).catch(() => null);
    if (!decoded) {
      return res.status(401).send("Unauthorized");
    }

    const requestedPath = req.path;
    const fullPath = path.join(__dirname, "../public", requestedPath);
    return res.sendFile(fullPath);

  } catch (err) {
    console.error("authGate error:", err);
    return res.status(401).send("Unauthorized");
  }
});

exports.setAdmin = onRequest(
  {
    secrets: [],   // <-- REQUIRED FIX so this function won't inherit OPENAI_API_KEY
  },
  async (req, res) => {
    try {
      // Only allow existing Altai admins (by email or custom claim) to grant admin.
      const caller = await requireAdminUser(req);
      if (!caller) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      // If no uid is provided, default to the caller's UID.
      const targetUid =
        (req.method === "POST"
          ? (req.body && (req.body.uid || req.body.targetUid))
          : (req.query && (req.query.uid || req.query.targetUid))) || caller.uid;

      if (!targetUid) {
        return res.status(400).json({ error: "Missing uid" });
      }

      await admin.auth().setCustomUserClaims(targetUid, { admin: true });

      return res.json({ ok: true, uid: targetUid });
    } catch (err) {
      console.error("setAdmin error:", err);
      return res.status(500).json({ error: String(err) });
    }
  }
);

// ============================================================
// DEEPSTATE TERRITORY AREA CALCULATION (CLEAN VERSION)
// ============================================================
const turf = require("@turf/turf");
const TOTAL_UKRAINE_KM2 = 603628;

exports.deepStateProxy = onRequest(async (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");

  try {
    const url = "https://deepstatemap.live/api/territory";
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("DeepState responded with HTTP " + response.status);
    }

    const layers = await response.json();

    let occupiedTotal = 0;
    let liberatedTotal = 0;
    let unknownTotal = 0;

    if (layers[0]) {
      occupiedTotal = turf.area(layers[0]) / 1_000_000;
    }
    if (layers[1]) {
      liberatedTotal = turf.area(layers[1]) / 1_000_000;
    }
    if (layers[2]) {
      unknownTotal = turf.area(layers[2]) / 1_000_000;
    }

    const BASELINE_BEFORE_2022 = 43000;
    const occupiedBefore = BASELINE_BEFORE_2022;
    const occupiedAfter = Math.max(occupiedTotal - BASELINE_BEFORE_2022, 0);
    const totalOccupied = occupiedBefore + occupiedAfter;

    function pct(v) {
      return Number(((v / TOTAL_UKRAINE_KM2) * 100).toFixed(2));
    }

    const result = {
      occupiedAfterFeb2022: {
        km2: Math.round(occupiedAfter),
        percent: pct(occupiedAfter)
      },
      occupiedBeforeFeb2022: {
        km2: Math.round(occupiedBefore),
        percent: pct(occupiedBefore)
      },
      liberated: {
        km2: Math.round(liberatedTotal),
        percent: pct(liberatedTotal)
      },
      unknown: {
        km2: Math.round(unknownTotal),
        percent: pct(unknownTotal)
      },
      totalTemporarilyOccupied: {
        km2: Math.round(totalOccupied),
        percent: pct(totalOccupied)
      }
    };

    return res.status(200).json(result);

  } catch (err) {
    console.error("DeepState Proxy Error:", err);
    return res.status(500).json({
      error: "Failed to compute DeepState stats",
      details: String(err)
    });
  }
});

// ============================================================
// SITEMAPS (NEWS, EVENTS, IMAGES)
// ============================================================
const { onRequest: onRequestV2 } = require("firebase-functions/v2/https");

exports.sitemapNews = onRequestV2(async (req, res) => {
  try {
    const now = Date.now();
    const cutoff = now - 48 * 60 * 60 * 1000;

    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<news:newsmap xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
              xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      if (!p.createdAt || p.createdAt < cutoff) return;

      const iso = new Date(p.createdAt).toISOString();
      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <news:news>
      <news:publication>
        <news:name>Altai News Radio</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${iso}</news:publication_date>
      <news:title>${p.title || "Event"}</news:title>
    </news:news>
  </url>`;
    });

    xml += `\n</news:newsmap>`;
    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error(err);
    res.status(500).send("News sitemap failed.");
  }
});

exports.sitemapEvents = onRequestV2(async (req, res) => {
  try {
    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      const iso = new Date(p.createdAt || Date.now()).toISOString();

      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <lastmod>${iso}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`;
    });

    xml += `\n</urlset>`;
    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error(err);
    res.status(500).send("Events sitemap failed.");
  }
});

exports.sitemapImages = onRequestV2(async (req, res) => {
  try {
    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      if (!p.image) return;

      const img = p.image
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      const title = (p.title || "Event Image")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <image:image>
      <image:loc>${img}</image:loc>
      <image:title>${title}</image:title>
    </image:image>
  </url>`;
    });

    xml += `\n</urlset>`;
    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error("ERROR in sitemapImages:", err);
    res.status(500).send("Image sitemap generation failed");
  }
});

// ============================================================
// ALTAI INTELLIGENCE ENGINE (AIE) – GPT-5.1 REGION + MARKET INTEL
// ============================================================
const REGIONS = [
  "ukraine",
  "gaza",
  "israel",
  "china",
  "thailand_cambodia",
  "venezuela",
  "middle_east",
  "india_pakistan",
  "iran",
  "south_korea",
  "yemen",
  "syria",
  "turkey",
  "sudan",
  "myanmar",
  "mali"
];

function clamp(x, min, max) {
  return Math.max(min, Math.min(max, x));
}

async function loadRawIntel(regionId) {
  const snap = await db.ref(`intel/raw/${regionId}`).once("value");
  const data = snap.val() || {};
  return Object.entries(data).map(([id, v]) => ({ id, ...v }));
}

function computeIntelWeights(rawIntel) {
  if (!Array.isArray(rawIntel) || !rawIntel.length) {
    return {
      netSignal: 0,
      osintConfidence: 0,
      escalationWeight: 0,
      deescalationWeight: 0,
      totalWeight: 0
    };
  }

  const NOW = Date.now();
  let escalation = 0;
  let deescalation = 0;
  let total = 0;

  for (const item of rawIntel) {
    // Reliability
    const srcReliability = typeof item.sourceReliability === "number"
      ? clamp(item.sourceReliability, 0, 1)
      : 0.5;

    // Strength (0–1)
    const strength = typeof item.signalStrength === "number"
      ? clamp(item.signalStrength, 0, 1)
      : 0.5;

    // Recency
    const ts = typeof item.timestamp === "number" ? item.timestamp : NOW;
    const ageDays = (NOW - ts) / (1000 * 60 * 60 * 24);
    const recencyFactor = ageDays <= 7 ? 1 : clamp(7 / ageDays, 0.2, 1);

    // NEW: impactLevel factor (Option 2)
    // "high" => 1.2, "medium" => 1.1, "low"/null => 1.0
    let impactFactor = 1.0;
    const impact = (item.impactLevel || item.impact || "").toLowerCase();
    if (impact === "high") impactFactor = 1.2;
    else if (impact === "medium") impactFactor = 1.1;

    const baseWeight = srcReliability * strength * recencyFactor;
    const weighted = baseWeight * impactFactor;

    total += weighted;

    // Direction: support both string and numeric
    let dirVal = 0;
    if (item.signalDirection === "escalation" || item.signalDirection === 1) {
      dirVal = 1;
    } else if (item.signalDirection === "deescalation" || item.signalDirection === -1) {
      dirVal = -1;
    } else {
      dirVal = 0;
    }

    if (dirVal > 0) {
      escalation += weighted;
    } else if (dirVal < 0) {
      deescalation += weighted;
    }
  }

  let netSignal = 0;
  if (total > 0) {
    netSignal = (escalation - deescalation) / total;
  }

  const osintConfidence = clamp(total / 10, 0, 1);

  return {
    netSignal,
    osintConfidence,
    escalationWeight: escalation,
    deescalationWeight: deescalation,
    totalWeight: total
  };
}

function fuseProbabilities(baselineYes, netSignal, osintConfidence) {
  let base = typeof baselineYes === "number" ? clamp(baselineYes, 0.01, 0.99) : 0.5;
  const MAX_ADJUST = 0.35;
  const adjustment = netSignal * osintConfidence * MAX_ADJUST;
  const fused = clamp(base + adjustment, 0.01, 0.99);
  return fused;
}

async function loadRegionSnapshot(regionId) {
  const eventsSnap = await db.ref("features").once("value");
  const all = eventsSnap.val() || {};

  const events = Object.entries(all)
    .map(([id, feat]) => {
      const p = feat.properties || {};
      const g = feat.geometry || {};
      const coords = Array.isArray(g.coordinates) ? g.coordinates : [null, null];
      return {
        id,
        region: (p.region || "").toLowerCase(),
        title: p.title || "Untitled",
        description: p.description || "",
        createdAt: p.createdAt || 0,
        lat: coords[1],
        lng: coords[0],
        tags: p.tags || []
      };
    })
    .filter(e => e.region === regionId.toLowerCase())
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 20);

  const marketsSnap = await db.ref(`polymarketMarkets/${regionId}`).once("value");
  const rawMarkets = marketsSnap.val() || {};
  const markets = Object.entries(rawMarkets)
    .map(([firebaseKey, m]) => ({
      slug: m.slug,
      question: m.question || "",
      volume: m.volume || 0,
      outcomes: m.outcomes || [],
      yesPrice: m.outcomes?.[0]?.price ?? null,
      noPrice: m.outcomes?.[1]?.price ?? null
    }))
    .filter(m => m.slug)
    .sort((a, b) => (b.volume || 0) - (a.volume || 0))
    .slice(0, 10);

  const metaSnap = await db.ref(`regions/${regionId}`).once("value");
  const regionMeta = metaSnap.val() || {};

  return { regionId, events, markets, regionMeta };
}

function buildRegionSystemPrompt(snapshot, intelWeights, altaiProbability, ragOsintText) {
  const { regionId, events, markets, regionMeta } = snapshot;
  const { netSignal, osintConfidence } = intelWeights;

  return `
You are Altai AI — the global intelligence assistant for Altai News Radio.

Your mission:
- Combine Altai platform data with OSINT-weighted indicators and global geopolitical knowledge.
- Produce a concise, ChatGPT-quality intelligence brief in JSON.

You MUST respond with VALID JSON ONLY in this exact format:

{
  "bluf": "string",
  "riskTier": "LOW" | "MEDIUM" | "HIGH",
  "keyEvents": ["..."],
  "polymarketInterpretation": ["..."],
  "globalOsint": "string",
  "strategicForecast": "string"
}

NO markdown. NO extra fields.

Data for region: ${regionId}

===== RAG RELEVANT OSINT (semantic search results) =====
${ragOsintText}

Altai fused probability of major escalation / significant change:
${altaiProbability.toFixed(2)} (0-1, ${Math.round(altaiProbability * 100)}%)

OSINT netSignal: ${netSignal.toFixed(2)}   // -1..+1
OSINT confidence: ${osintConfidence.toFixed(2)}   // 0..1

===== ALTÁI REGION EVENTS (max 20) =====
${JSON.stringify(events)}

===== ALTÁI REGION MARKETS (max 10) =====
${JSON.stringify(markets)}

===== ALTÁI REGION META =====
${JSON.stringify(regionMeta)}
`;
}

function buildMarketSystemPrompt(regionId, marketData, intelWeights, altaiProbability, ragMarketText) {
  const yesRaw = marketData.yesPrice;
  const noRaw = marketData.noPrice;
  const yes = Number(yesRaw);
  const no = Number(noRaw);
  const safeYes = Number.isFinite(yes) ? yes : null;
  const safeNo = Number.isFinite(no) ? no : null;

  return `
You are Altai AI — the market-focused intelligence assistant for Altai News Radio.

Your job:
- Analyze this specific Polymarket contract in the context of broader OSINT.
- Use Polymarket price as a baseline, then explain how OSINT shifts the probability.
- Produce a concise intelligence brief focused on this market.

You MUST respond with VALID JSON in exactly this format:

{
  "bluf": "string",
  "stance": "YES_LEAN" | "NO_LEAN" | "NEUTRAL",
  "drivers": ["..."],
  "risks": ["..."]
}

NO markdown. No extra fields.

Region: ${regionId}
Market slug: ${marketData.slug}
Question: ${marketData.question}

Polymarket baseline YES: ${safeYes != null ? safeYes.toFixed(2) : "null"}
Altai fused YES probability: ${altaiProbability.toFixed(2)}
OSINT netSignal: ${intelWeights.netSignal.toFixed(2)}
OSINT confidence: ${intelWeights.osintConfidence.toFixed(2)}

===== RELEVANT OSINT FOR THIS MARKET =====
${ragMarketText}

You may reference:
- Military posture
- Diplomacy
- Domestic stability
- Economic factors
- Regional alliances

But do NOT fabricate specific Altai marker events.
`;
}

// ------------------------------
// Core region intel runner (with RAG integrated)
// ------------------------------
async function runRegionIntel(regionId) {
  const openai = await getOpenAIClient();

  const snapshot = await loadRegionSnapshot(regionId);
  const rawIntel = await loadRawIntel(regionId);
  const intelWeights = computeIntelWeights(rawIntel);

  const primaryMarket = snapshot.markets[0] || null;
  const baselineYes = primaryMarket?.yesPrice ?? 0.5;

  const altaiProbability = fuseProbabilities(
    baselineYes,
    intelWeights.netSignal,
    intelWeights.osintConfidence
  );

  const ragOsint = await retrieveOsint(
  regionId,
  `Key signals, military shifts, political drivers, and OSINT indicators for region ${regionId}.`,
  10
);

  const ragOsintText = ragOsint.map((p, i) => {
    const dirNum = p.signalDirection;
    let dirLabel = "Neutral";
    if (dirNum > 0) dirLabel = "Escalation";
    else if (dirNum < 0) dirLabel = "De-escalation";

    const strength = typeof p.signalStrength === "number" ? p.signalStrength.toFixed(2) : "n/a";
    const rel = typeof p.sourceReliability === "number" ? p.sourceReliability.toFixed(2) : "n/a";
    const impact = p.impactLevel || "n/a";
    const loc = p.locationName || "";
    const coords = (p.latitude != null && p.longitude != null)
      ? `(${p.latitude}, ${p.longitude})`
      : "";
    const tags = (p.tags && p.tags.length) ? p.tags.join(", ") : "none";

    return [
      `OSINT #${i + 1} (score ${p.score.toFixed(2)}):`,
      `  Direction: ${dirLabel}, Strength: ${strength}, Reliability: ${rel}, Impact: ${impact}`,
      loc || coords ? `  Location: ${loc} ${coords}` : null,
      `  Tags: ${tags}`,
      `  Summary: ${p.summary || "(no summary)"}`,
      p.analystNotes ? `  Analyst notes: ${p.analystNotes}` : null
    ].filter(Boolean).join("\n");
  }).join("\n\n");


  const systemPrompt = buildRegionSystemPrompt(
    snapshot,
    intelWeights,
    altaiProbability,
    ragOsintText
  );

  const completion = await openai.chat.completions.create({
    model: "gpt-5.1",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Generate the JSON intelligence brief for region: ${regionId}.` }
    ]
  });

  const raw = completion.choices?.[0]?.message?.content || "{}";
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error("runRegionIntel JSON parse error:", err, "RAW:", raw);
    parsed = {
      bluf: "Altai AI could not parse a structured brief but assesses this region as moderately risky.",
      riskTier: "MEDIUM",
      keyEvents: [],
      polymarketInterpretation: [],
      globalOsint: "",
      strategicForecast: ""
    };
  }

  const now = Date.now();
  const finalPayload = {
    lastUpdated: now,
    regionId,
    altaiProbability,
    osint: {
      netSignal: intelWeights.netSignal,
      osintConfidence: intelWeights.osintConfidence
    },
    ...parsed
  };

  await db.ref(`forecasts/${regionId}/regionIntel/latest`).set(finalPayload);
  await db.ref(`forecasts/${regionId}/regionIntel/history/${now}`).set(finalPayload);
  await indexForecast(regionId, now, finalPayload);

  return finalPayload;
}

// REGION FORECAST DELTA HELPER
async function computeRegionDelta(regionId) {
  const histSnap = await db.ref(`forecasts/${regionId}/regionIntel/history`).once("value");
  const histVal = histSnap.val() || {};
  const timestamps = Object.keys(histVal).map(t => Number(t)).sort((a, b) => a - b);
  if (timestamps.length < 2) {
    return null;
  }

  const last = histVal[timestamps[timestamps.length - 1]];
  const prev = histVal[timestamps[timestamps.length - 2]];

  const deltaProbability = (last.altaiProbability || 0) - (prev.altaiProbability || 0);

  return {
    previous: prev,
    current: last,
    deltaProbability
  };
}

// ------------------------------
// Core market intel runner (with RAG integrated)
// ------------------------------
async function runMarketIntel(regionId, marketSlug) {
  const openai = await getOpenAIClient();

  const snapshot = await loadRegionSnapshot(regionId);
  const marketData = snapshot.markets.find(m => m.slug === marketSlug);
  if (!marketData) {
    logger.warn(`runMarketIntel: Market '${marketSlug}' not found for region '${regionId}'. Skipping.`);
    return null;   // <-- skip instead of failing entire sequence
  }
  const ragMarket = await retrieveOsint(
  regionId,
  `Signals affecting market: ${marketSlug}`,
  6
);

const ragMarketText = ragMarket.map((p, i) => {
  const dirNum = p.signalDirection;
  let dirLabel = "Neutral";
  if (dirNum > 0) dirLabel = "Escalation";
  else if (dirNum < 0) dirLabel = "De-escalation";

  const strength = typeof p.signalStrength === "number" ? p.signalStrength.toFixed(2) : "n/a";
  const rel = typeof p.sourceReliability === "number" ? p.sourceReliability.toFixed(2) : "n/a";
  const impact = p.impactLevel || "n/a";
  const loc = p.locationName || "";
  const coords = (p.latitude != null && p.longitude != null)
    ? `(${p.latitude}, ${p.longitude})`
    : "";
  const tags = (p.tags && p.tags.length) ? p.tags.join(", ") : "none";

  return [
    `OSINT #${i + 1}:`,
    `  Direction: ${dirLabel}, Strength: ${strength}, Reliability: ${rel}, Impact: ${impact}`,
    loc || coords ? `  Location: ${loc} ${coords}` : null,
    `  Tags: ${tags}`,
    `  Summary: ${p.summary || "(no summary)"}`,
    p.analystNotes ? `  Analyst notes: ${p.analystNotes}` : null
  ].filter(Boolean).join("\n");
}).join("\n\n");


  const rawIntel = await loadRawIntel(regionId);
  const linkedIntel = rawIntel.filter(
    i => Array.isArray(i.linkedMarkets) && i.linkedMarkets.includes(marketSlug)
  );
  const coreIntel = linkedIntel.length ? linkedIntel : rawIntel;

  const intelWeights = computeIntelWeights(coreIntel);

  const baselineYes = marketData.yesPrice ?? 0.5;
  const altaiProbability = fuseProbabilities(
    baselineYes,
    intelWeights.netSignal,
    intelWeights.osintConfidence
  );

  const systemPrompt = buildMarketSystemPrompt(
    regionId,
    marketData,
    intelWeights,
    altaiProbability,
    ragMarketText
  );

  const completion = await openai.chat.completions.create({
    model: "gpt-5.1",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Generate the JSON brief for market '${marketSlug}' in region '${regionId}'.` }
    ]
  });

  const raw = completion.choices?.[0]?.message?.content || "{}";
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error("runMarketIntel JSON parse error:", err, "RAW:", raw);
    parsed = {
      bluf: "Altai AI could not parse a structured brief but assesses this market as moderately uncertain.",
      stance: "NEUTRAL",
      drivers: [],
      risks: []
    };
  }

  const now = Date.now();
  const finalPayload = {
    lastUpdated: now,
    regionId,
    marketSlug,
    question: marketData.question,
    baselinePolymarket: baselineYes,
    altaiProbability,
    osint: {
      netSignal: intelWeights.netSignal,
      osintConfidence: intelWeights.osintConfidence
    },
    ...parsed
  };

  await db.ref(`forecasts/${regionId}/markets/${marketSlug}/latest`).set(finalPayload);
  await db.ref(`forecasts/${regionId}/markets/${marketSlug}/history/${now}`).set(finalPayload);

  return finalPayload;
}

// ------------------------------
// HTTP handlers
// ------------------------------
exports.generateRegionIntel = onRequest(
  { cors: true, secrets: ["OPENAI_API_KEY"] },
  async (req, res) => {
    try {
      // 🔐 admin-only
      const user = await requireAdminUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const regionId = (req.query.region || req.body?.region || "").toLowerCase();
      if (!regionId || !REGIONS.includes(regionId)) {
        return res.status(400).json({ error: "Invalid or missing region parameter." });
      }

      const result = await runRegionIntel(regionId);
      return res.json({ ok: true, regionId, result });
    } catch (err) {
      console.error("generateRegionIntel error:", err);
      return res.status(500).json({ error: "generateRegionIntel failed." });
    }
  }
);

exports.generateMarketIntel = onRequest(
  { cors: true, secrets: ["OPENAI_API_KEY"] },
  async (req, res) => {
    try {
      // 🔐 admin-only
      const user = await requireAdminUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const regionId = (req.query.region || req.body?.region || "").toLowerCase();
      const marketSlug = req.query.market || req.body?.market;
      if (!regionId || !REGIONS.includes(regionId) || !marketSlug) {
        return res.status(400).json({ error: "Missing or invalid region/market parameter." });
      }

      const result = await runMarketIntel(regionId, marketSlug);
      return res.json({ ok: true, regionId, marketSlug, result });
    } catch (err) {
      console.error("generateMarketIntel error:", err);
      return res.status(500).json({ error: "generateMarketIntel failed." });
    }
  }
);

// =====================================================================
// BACKFILL ALL INTEL – TOP MARKETS PER REGION + REGION + GLOBAL
// =====================================================================
exports.backfillAllIntel = onRequest(
  {
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 540,        // up to 9 minutes
    memory: "512MiB"            // extra headroom for OpenAI + RAG
  },
  async (req, res) => {
    // ----- CORS HEADERS -----
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    // ----- Preflight -----
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    logger.info("backfillAllIntel: request received", {
      method: req.method,
      origin: req.headers.origin
    });

    // ----- Auth check -----
    const user = await requireAdminUser(req);
    if (!user) {
      logger.warn("backfillAllIntel: unauthorized request");
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      // We will iterate over the known REGIONS constant
      const regions = REGIONS.slice();
      logger.info("backfillAllIntel: starting for regions", { regions });

      // 1) MARKET INTEL – TOP N MARKETS PER REGION
      const TOP_MARKETS_PER_REGION = 5;

      for (const regionId of regions) {
        try {
          const snapshot = await loadRegionSnapshot(regionId);
          const markets = (snapshot.markets || []).slice(0, TOP_MARKETS_PER_REGION);

          logger.info("backfillAllIntel: market phase", {
            regionId,
            marketCount: markets.length
          });

          for (const m of markets) {
            try {
              logger.info("backfillAllIntel: runMarketIntel", {
                regionId,
                slug: m.slug
              });
              await runMarketIntel(regionId, m.slug);
            } catch (err) {
              logger.error("backfillAllIntel: runMarketIntel failed", {
                regionId,
                slug: m.slug,
                error: String(err)
              });
            }
          }
        } catch (err) {
          logger.error("backfillAllIntel: error loading snapshot for region", {
            regionId,
            error: String(err)
          });
        }
      }

      // 2) REGION INTEL FOR ALL REGIONS
      logger.info("backfillAllIntel: starting region intel phase");

      for (const regionId of regions) {
        try {
          logger.info("backfillAllIntel: runRegionIntel", { regionId });
          await runRegionIntel(regionId);
        } catch (err) {
          logger.error("backfillAllIntel: runRegionIntel failed", {
            regionId,
            error: String(err)
          });
        }
      }

      // 3) GLOBAL INTEL
      logger.info("backfillAllIntel: starting global intel phase");
      try {
        await runGlobalIntel();
      } catch (err) {
        logger.error("backfillAllIntel: runGlobalIntel failed", {
          error: String(err)
        });
      }

      logger.info("backfillAllIntel: completed successfully", {
        regionsProcessed: regions.length
      });

      return res.json({
        ok: true,
        regionsProcessed: regions.length,
        note: `Processed up to ${TOP_MARKETS_PER_REGION} markets per region`
      });
    } catch (err) {
      logger.error("backfillAllIntel: top-level error", { error: String(err) });
      return res.status(500).json({ error: "backfillAllIntel failed." });
    }
  }
);

// ======================================================================
// FIXED: STEP 1 — CREATE JOB (no status yet) → THEN trigger status
// ======================================================================
exports.startBackfillJob = onRequest(
  {
    secrets: ["OPENAI_API_KEY"],
  },
  async (req, res) => {
    // ----- CORS -----
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    if (req.method === "OPTIONS") return res.status(204).end();

    // ----- AUTH -----
    const user = await requireAdminUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    // ----- CREATE JOB ID -----
    const jobId = uuidv4();
    const now = Date.now();

    // ----- BUILD TASK PLAN -----
    let plan = [];
    for (const regionId of REGIONS) {
      // Region intel
      plan.push({ type: "regionIntel", regionId });

      // Top markets per region (first 5)
      const snap = await db.ref(`polymarketMarkets/${regionId}`).once("value");
      const mk = snap.val() || {};
      const slugs = Object.keys(mk).slice(0, 5);
      for (const slug of slugs) {
        plan.push({ type: "marketIntel", regionId, slug });
      }
    }

    // Global intel at end
    plan.push({ type: "globalIntel" });

    // ----- PHASE 1: create job WITHOUT status -----
    await db.ref(`jobs/backfill/${jobId}`).set({
      jobId,
      createdAt: now,
      progress: 0,
      totalTasks: plan.length,
      completedTasks: 0,
      currentTask: null,
      plan,
      logs: []
    });

    // ----- PHASE 2: NOW set status to trigger job runner -----
    await db.ref(`jobs/backfill/${jobId}/status`).set("running");

    // Track current job (optional)
    await db.ref(`jobs/backfill/currentJob`).set(jobId);

    return res.json({ ok: true, jobId, totalTasks: plan.length });
  }
);


// ------------------------------
// CRON: GENERATE ALL INTEL
// ------------------------------
exports.generateAllIntel = onSchedule(
  {
    schedule: "every 6 hours",
    timeZone: "UTC",
    timeoutSeconds: 540,
    secrets: ["OPENAI_API_KEY"]
  },
  async () => {
    for (const regionId of REGIONS) {
      try {
        await runRegionIntel(regionId);
      } catch (err) {
        console.error(`generateAllIntel region ${regionId} failed:`, err);
      }

      try {
        const snap = await db.ref(`polymarketMarkets/${regionId}`).once("value");
        const markets = snap.val() || {};
        for (const marketSlug of Object.keys(markets)) {
          try {
            await runMarketIntel(regionId, marketSlug);
          } catch (err) {
            console.error(`generateAllIntel market ${regionId}/${marketSlug} failed:`, err);
          }
        }
      } catch (err) {
        console.error(`generateAllIntel loading markets for ${regionId} failed:`, err);
      }
    }
  }
);

// ============================================================
// GLOBAL INTEL SUMMARY – OPTIONAL
// ============================================================
async function runGlobalIntel() {
  const openai = await getOpenAIClient();

  const snapshots = [];
  for (const regionId of REGIONS) {
    const snap = await db.ref(`forecasts/${regionId}/regionIntel/latest`).once("value");
    const val = snap.val();
    if (val) snapshots.push(val);
  }

  const systemPrompt = `
You are Altai AI, generating a GLOBAL situation report across multiple conflict regions.

You will be given a list of region-level intelligence briefs.
Your task:
- Identify the top 3–7 global themes / trends.
- Summarize the overall global risk posture.
- Highlight regions that are most likely to change materially in the next 2–4 weeks.

You MUST output valid JSON with this structure:

{
  "bluf": "string",
  "topThemes": ["string"],
  "regionsToWatch": ["string"],
  "globalRiskLevel": "LOW" | "MEDIUM" | "HIGH",
  "summary": "string"
}

No markdown, no extra fields.
`;

  const completion = await openai.chat.completions.create({
    model: "gpt-5.1",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(snapshots) }
    ]
  });

  const raw = completion.choices?.[0]?.message?.content || "{}";
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error("runGlobalIntel JSON parse error:", err, "RAW:", raw);
    parsed = {
      bluf: "Altai AI could not parse a structured global brief.",
      topThemes: [],
      regionsToWatch: [],
      globalRiskLevel: "MEDIUM",
      summary: ""
    };
  }

  const now = Date.now();
  const finalPayload = {
    lastUpdated: now,
    regionsIncluded: REGIONS,
    ...parsed
  };

  await db.ref("forecasts/global/dailyBrief/latest").set(finalPayload);
  await db.ref(`forecasts/global/dailyBrief/history/${now}`).set(finalPayload);

  return finalPayload;
}

exports.generateGlobalIntel = onRequest(
  { cors: true, secrets: ["OPENAI_API_KEY"] },
  async (_req, res) => {
    try {
      const result = await runGlobalIntel();
      return res.json({ ok: true, result });
    } catch (err) {
      console.error("generateGlobalIntel error:", err);
      return res.status(500).json({ error: "generateGlobalIntel failed" });
    }
  }
);

// ============================================================
// OSINT — QUICK PACKET UPLOAD (ADMIN-ONLY, ENHANCED METADATA)
// ============================================================
exports.uploadIntelPacket = onRequest(
  { secrets: ["OPENAI_API_KEY"] },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // 🔐 ADMIN AUTH
      const user = await requireAdminUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const body = req.body || {};
      const region = (body.region || "").toLowerCase().trim();
      if (!region) {
        return res.status(400).json({ error: "Region is required" });
      }

      const timestamp = Date.now();
      const refPath = `intel/raw/${region}/${timestamp}`;

      // Normalize direction to numeric
      let dir = body.signalDirection;
      if (dir === "escalation") dir = 1;
      else if (dir === "deescalation") dir = -1;
      else if (dir === "neutral") dir = 0;
      else if (typeof dir === "number" && [-1,0,1].includes(dir)) {
        // numeric ok
      } else {
        dir = 0;
      }

      // Build full enhanced packet
      const packet = {
        region,
        sourceName: body.sourceName || "",
        sourceType: body.sourceType || "",
        sourceReliability: Math.min(1, Math.max(0, toNumberSafe(body.sourceReliability, 0.5) / 5)),

        signalDirection: dir,
        signalStrength: Math.min(1, Math.max(0, toNumberSafe(body.signalStrength, 0) / 5)),
        timeRelevance: body.timeRelevance || "short_term",

        // NEW — Analyst metadata
        locationName: body.locationName || "",
        impactLevel: body.impactLevel || "",        // "low" | "medium" | "high" | ""
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,

        // NEW — Extra text fields
        fullText: body.fullText || "",
        analystNotes: body.analystNotes || "",

        // Existing fields (cleaned)
        summary: body.summary || "",
        linkedMarkets: Array.isArray(body.linkedMarkets) ? body.linkedMarkets : [],
        tags: Array.isArray(body.tags) ? body.tags : [],

        timestamp
      };

      // Write to database
      await db.ref(refPath).set(packet);

      // Embed for RAG
      await indexOsintPacket(region, timestamp, packet);

      return res.status(200).json({
        ok: true,
        refPath,
        packet
      });

    } catch (err) {
      console.error("uploadIntelPacket error:", err);
      return res.status(500).json({ error: String(err.message || err) });
    }
  }
);

// ============================================================
// OSINT — LONG FORM SUMMARIZER → WEIGHTED PACKET (ADMIN-ONLY, WITH OVERRIDES)
// ============================================================
exports.summarizeLongFormIntel = onRequest(
  { secrets: ["OPENAI_API_KEY"] },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // 🔐 ADMIN AUTH
      const user = await requireAdminUser(req);
      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const body = req.body || {};
      const region = (body.region || "").toLowerCase().trim();
      const longText = body.text || "";

      if (!region || !longText) {
        return res.status(400).json({ error: "region and text required" });
      }

      // Optional overrides from frontend
      const overrideDir = body.overrideDirection || null;      // "escalation" | "deescalation" | "neutral" | null
      const overrideStrength = body.overrideStrength ?? null; // string/number or null
      const overrideRel = body.overrideReliability ?? null;   // string/number or null
      const overrideTime = body.overrideRelevance || null;    // "short_term" | ...
      const overrideTags = Array.isArray(body.overrideTags) ? body.overrideTags : null;

      // ======== AI SUMMARIZATION ========
      const openai = await getOpenAIClient();
      const systemPrompt = `
You are the Altai Intelligence Engine (AIE).
Convert long-form OSINT into a standardized weighted intelligence packet.
Return ONLY valid JSON:
{
  "summary": "",
  "fullText": "",
  "sourceName": "",
  "sourceType": "",
  "sourceReliability": 1-5,
  "signalDirection": -1 to +1,
  "signalStrength": 0-5,
  "linkedMarkets": [],
  "tags": [],
  "analystNotes": "",
  "timeRelevance": "short-term"
}
`.trim();

      const completion = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: longText }
        ]
      });

      const raw = completion.choices?.[0]?.message?.content || "{}";

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        console.error("summarizeLongFormIntel JSON parse error:", raw);
        return res.status(500).json({ error: "LLM JSON parse error" });
      }

      // ======== APPLY AI OUTPUT WITH SAFETY ========
      let dir = parsed.signalDirection;
      if (dir === "escalation") dir = 1;
      else if (dir === "deescalation") dir = -1;
      else if (dir === "neutral") dir = 0;
      else if (typeof dir === "number" && [-1, 0, 1].includes(dir)) {
        // OK
      } else {
        dir = 0;
      }

      const ts = Date.now();

      const packet = {
        region,
        summary: parsed.summary || "",
        fullText: parsed.fullText || longText,
        sourceName: parsed.sourceName || (body.sourceName || "Long Form OSINT"),
        sourceType: parsed.sourceType || "analysis",

        // AI baseline reliability/strength (normalize 1–5 → 0–1)
        sourceReliability: Math.min(1, Math.max(0, toNumberSafe(parsed.sourceReliability, 4) / 5)),
        signalDirection: dir,
        signalStrength: Math.min(1, Math.max(0, toNumberSafe(parsed.signalStrength, 3) / 5)),

        linkedMarkets: Array.isArray(parsed.linkedMarkets) ? parsed.linkedMarkets : [],
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        analystNotes: parsed.analystNotes || "",
        timeRelevance: parsed.timeRelevance || "medium-term",

        timestamp: ts
      };

      // ======== APPLY MANUAL OVERRIDES ========

      // Direction override
      if (overrideDir) {
        packet.signalDirection =
          overrideDir === "escalation" ? 1 :
          overrideDir === "deescalation" ? -1 :
          0; // neutral
      }

      // Strength override (normalize 1–5 → 0–1)
      if (overrideStrength !== null && overrideStrength !== "") {
        const normStrength = Math.min(1, Math.max(0, toNumberSafe(overrideStrength, packet.signalStrength) / 5));
        packet.signalStrength = normStrength;
      }

      // Reliability override (normalize 1–5 → 0–1)
      if (overrideRel !== null && overrideRel !== "") {
        const normRel = Math.min(1, Math.max(0, toNumberSafe(overrideRel, packet.sourceReliability) / 5));
        packet.sourceReliability = normRel;
      }

      // Time relevance override
      if (overrideTime) {
        packet.timeRelevance = overrideTime;
      }

      // Tags override
      if (overrideTags && overrideTags.length > 0) {
        packet.tags = overrideTags;
        // If you prefer merge mode instead, use:
        // packet.tags = [...new Set([...(packet.tags || []), ...overrideTags])];
      }

      const refPath = `intel/raw/${region}/${ts}`;

      await db.ref(refPath).set(packet);
      await indexOsintPacket(region, ts, packet); // embed for RAG

      return res.status(200).json({
        ok: true,
        refPath,
        packet
      });

    } catch (err) {
      console.error("summarizeLongFormIntel error:", err);
      return res.status(500).json({ error: "Internal error" });
    }
  }
);

// ============================================================
// OSINT → AUTO-LINK TO MARKETS (RAG-BASED) + RUN MARKET INTEL
// ============================================================
exports.osintAutoImpact = onValueCreated(
  {
    ref: "intel/raw/{regionId}/{packetId}",
    secrets: ["OPENAI_API_KEY"]
  },
  async (event) => {
    const regionId = event.params.regionId;
    const packetId = event.params.packetId;
    const packet = event.data.val();

    if (!packet || !regionId) {
      logger.warn("osintAutoImpact: missing packet or region", { regionId, packetId });
      return;
    }

    // =====================================================
    // NORMALIZE reliability & strength (1–5 → 0–1)
    // =====================================================
    let normalizedReliability = packet.sourceReliability;
    let normalizedStrength    = packet.signalStrength;

    if (typeof normalizedReliability === "number") {
      if (normalizedReliability > 1) {
        normalizedReliability = Math.min(1, Math.max(0, normalizedReliability / 5));
      }
    }

    if (typeof normalizedStrength === "number") {
      if (normalizedStrength > 1) {
        normalizedStrength = Math.min(1, Math.max(0, normalizedStrength / 5));
      }
    }

    packet.sourceReliability = normalizedReliability;
    packet.signalStrength    = normalizedStrength;

    // Continue on with embedding, impact, etc…

    // 1) Load or compute embedding for this packet
    let packetEmbedding = null;

    try {
      const embSnap = await db.ref(`intelEmbeddings/${regionId}/${packetId}`).once("value");
      const embVal  = embSnap.val();
      if (embVal && Array.isArray(embVal.embedding)) {
        packetEmbedding = embVal.embedding;
      }
    } catch (err) {
      logger.warn("osintAutoImpact: no existing embedding, will recompute", { regionId, packetId });
    }

    if (!packetEmbedding) {
      try {
        // reuse indexing logic for text
        const text = [
          packet.summary || "",
          packet.fullText || "",
          (packet.tags || []).join(", "),
          packet.sourceName || ""
        ].join("\n\n").trim();

        if (!text) {
          logger.warn("osintAutoImpact: packet text empty, skipping impact", { regionId, packetId });
          return;
        }

        const embedding = await embedText(text);
        packetEmbedding = embedding;

        // store for future RAG
        await db.ref(`intelEmbeddings/${regionId}/${packetId}`).set({
          embedding,
          timestamp: packet.timestamp || Date.now(),
          refPath: `intel/raw/${regionId}/${packetId}`
        });
      } catch (err) {
        logger.error("osintAutoImpact: failed to compute embedding", { regionId, packetId, error: String(err) });
        return;
      }
    }

    // 2) Load market embeddings for this region
    const marketsEmb = await loadMarketEmbeddings(regionId);
    if (!marketsEmb.length) {
      logger.info("osintAutoImpact: no market embeddings for region, skipping", { regionId });
      return;
    }

    // 3) Compute impact (linked markets + scores) using RAG + metadata
    
    const reliability = Math.min(1, Math.max(0, packet.sourceReliability || 0.5));
    const strength    = Math.min(1, Math.max(0, packet.signalStrength || 0));
    const impactResult = computeOsintMarketImpact(packet, marketsEmb, packetEmbedding, {
      similarityThreshold: 0.18,
      maxLinkedMarkets: 5,
      maxImpact: 0.15
    });

    const autoLinked = impactResult.linkedMarkets || [];
    if (!autoLinked.length) {
      logger.info("osintAutoImpact: no sufficiently similar markets found", { regionId, packetId });
      return;
    }

    // 4) Merge with any existing linkedMarkets (union)
    const existingLinked = Array.isArray(packet.linkedMarkets) ? packet.linkedMarkets : [];
    const mergedLinked = Array.from(new Set([...existingLinked, ...autoLinked]));

    await db.ref(`intel/raw/${regionId}/${packetId}/linkedMarkets`).set(mergedLinked);

    logger.info("osintAutoImpact: linked markets", {
      regionId,
      packetId,
      linked: mergedLinked
    });

    // 5) For each affected market, run AIE market intel (recomputes altaiProbability)
    for (const slug of autoLinked) {
      try {
        logger.info("osintAutoImpact: running market intel", { regionId, slug, packetId });
        await runMarketIntel(regionId, slug);

        // Optional: micro-brief about this specific OSINT packet's role
        const micro = {
          packetId,
          timestamp: packet.timestamp || Date.now(),
          summary: packet.summary || "",
          sourceName: packet.sourceName || "",
          signalDirection: packet.signalDirection || 0,
          signalStrength: typeof packet.signalStrength === "number" ? packet.signalStrength : null,
          sourceReliability: typeof packet.sourceReliability === "number" ? packet.sourceReliability : null,
          similarity: impactResult.impacts?.[slug]?.similarity ?? null,
          weight: impactResult.impacts?.[slug]?.weight ?? null
        };

        await db
          .ref(`forecasts/${regionId}/markets/${slug}/osintEffects/${packetId}`)
          .set(micro);

      } catch (err) {
        logger.error("osintAutoImpact: runMarketIntel failed", {
          regionId,
          slug,
          packetId,
          error: String(err)
        });
      }
    }
  }
);

exports.generateOsintTags = onRequest(
  { secrets: ["OPENAI_API_KEY"] },
  async (req, res) => {

    const { summary = "", fullText = "", region = "" } = req.body || {};

    try {
      const openai = await getOpenAIClient();

      const prompt = `
Extract 1–5 OSINT analysis tags from this report.

Tags must be:
- lowercase
- 1–3 words
- consistent across regions
- relevant to military, political, or logistical events
- suitable for RAG search indexing

Region: ${region}

Text:
${summary}
---
${fullText}

Return ONLY a JSON array of tags.
`;

      const completion = await openai.responses.create({
        model: "gpt-4.1-mini",
        input: prompt
      });

      let tags = [];
      try {
        tags = JSON.parse(completion.output_text);
      } catch {
        tags = [];
      }

      if (!Array.isArray(tags)) tags = [];

      res.json({ tags });
    } catch (err) {
      res.status(500).json({ error: "Tag generator failed.", details: String(err) });
    }
  }
);

// ======================================================================
// FIXED: JOB RUNNER — TRIGGERS ONLY when status node is CREATED
// ======================================================================
exports.runBackfillJob = onValueCreated(
  {
    ref: "/jobs/backfill/{jobId}/status",
    secrets: ["OPENAI_API_KEY"],
  },
  async (event) => {
    const status = event.data.val();
    const jobId = event.params.jobId;

    // Only start when new job comes online
    if (status !== "running") return;

    logger.info(`runBackfillJob START → Job ${jobId}`);

    const jobRef = db.ref(`jobs/backfill/${jobId}`);
    const snap = await jobRef.once("value");
    const job = snap.val();

    if (!job) {
      logger.error(`runBackfillJob: Job ${jobId} not found.`);
      return;
    }

    let { plan, completedTasks, totalTasks } = job;
    if (!Array.isArray(plan)) {
      logger.error(`runBackfillJob: Invalid plan for ${jobId}.`);
      return;
    }

    // ----- PROCESS TASKS SEQUENTIALLY -----
    for (let i = completedTasks; i < totalTasks; i++) {
      const task = plan[i];
      await jobRef.child("currentTask").set(task);
      await jobRef.child("logs").push(`Starting task #${i + 1}: ${JSON.stringify(task)}`);

      try {
        if (task.type === "marketIntel") {
          await runMarketIntel(task.regionId, task.slug);
        } else if (task.type === "regionIntel") {
          await runRegionIntel(task.regionId);
        } else if (task.type === "globalIntel") {
          await runGlobalIntel();
        }

        completedTasks++;
        const progress = Math.round((completedTasks / totalTasks) * 100);
        await jobRef.update({ completedTasks, progress });

      } catch (err) {
        await jobRef.child("logs").push(`ERROR: ${String(err)}`);
        logger.error(`runBackfillJob error for ${jobId}:`, err);
      }
    }

    // ----- FINISH -----
    await jobRef.update({
      progress: 100,
      status: "done",
      finishedAt: Date.now(),
      currentTask: null
    });

    logger.info(`runBackfillJob COMPLETE → Job ${jobId}`);
  }
);