// functions/index.js - Clean patched version with AIE + RAG + OSINT

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onValueDeleted } = require("firebase-functions/v2/database");
const { logger } = require("firebase-functions");

const admin = require("firebase-admin");
admin.initializeApp();
const db = admin.database();

// ============================================================
// ADMIN SECURITY – ONLY ALLOWED USERS CAN WRITE OSINT
// ============================================================
const ALTAI_ADMIN_EMAILS = new Set([
  // TODO: replace with your real email(s), lowercased
  "admin@altainewsrad.io",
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

    if (!email || !ALTAI_ADMIN_EMAILS.has(email)) {
      logger.warn("requireAdminUser: unauthorized email:", email);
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

async function fetchAndStorePolymarketMarkets_Gamma() {
  logger.info("Starting Gamma geopolitics importer (clean version)…");

  const byRegion = {};
  const pageSize = 500;
  let offset = 0;

  while (true) {
    const markets = await fetchGammaMarketsPage(offset, pageSize);
    if (!markets.length) break;

    logger.info(`Processing ${markets.length} markets from offset ${offset}…`);

    for (const m of markets) {
      const event = Array.isArray(m.events) && m.events.length > 0 ? m.events[0] : null;
      const title = event?.title || m.slug || "";
      const titleLower = title.toLowerCase();

      const isSports =
        /\bfif-[a-z]{3}-[a-z]{3}-\d{4}-\d{2}-\d{2}\b/.test(titleLower) ||
        /\bfifa\b/.test(titleLower) ||
        /\buefa\b/.test(titleLower) ||
        /\bconcacaf\b/.test(titleLower) ||
        /\bconmebol\b/.test(titleLower) ||
        /\bnba\b/.test(titleLower) ||
        /\bnfl\b/.test(titleLower) ||
        /\bnhl\b/.test(titleLower) ||
        /\bmlb\b/.test(titleLower) ||
        /\bmls\b/.test(titleLower) ||
        /\bncaa\b/.test(titleLower) ||
        /\bpremier league\b/.test(titleLower) ||
        /\bchampions league\b/.test(titleLower) ||
        /\bbundesliga\b/.test(titleLower) ||
        /\bla liga\b/.test(titleLower) ||
        /\bserie a\b/.test(titleLower) ||
        /\bfixture\b/.test(titleLower) ||
        /\bodds\b/.test(titleLower) ||
        /\bspread\b/.test(titleLower) ||
        /\bmoneyline\b/.test(titleLower) ||
        /\bover\/under\b/.test(titleLower) ||
        /\bdraw\b/.test(titleLower) ||
        /\bvs\b/.test(titleLower);

      if (isSports) continue;

      const isGeopolitics =
        /\bukraine\b/.test(titleLower) ||
        /\brussia\b/.test(titleLower) ||
        /\bgaza\b/.test(titleLower) ||
        /\bisrael\b/.test(titleLower) ||
        /\bhamas\b/.test(titleLower) ||
        /\biran\b/.test(titleLower) ||
        /\btaiwan\b/.test(titleLower) ||
        /\bchina\b/.test(titleLower) ||
        /\bvenezuela\b/.test(titleLower) ||
        /\bcambodia\b/.test(titleLower) ||
        /\bthailand\b/.test(titleLower) ||
        /\bpakistan\b/.test(titleLower) ||
        /\bindia\b/.test(titleLower) ||
        /\byemen\b/.test(titleLower) ||
        /\bsyria\b/.test(titleLower) ||
        /\bkorea\b/.test(titleLower) ||
        /\bjerusalem\b/.test(titleLower) ||
        /\bcrimea\b/.test(titleLower) ||
        /\bkharkiv\b/.test(titleLower) ||
        /\bdonetsk\b/.test(titleLower) ||
        /\brafah\b/.test(titleLower) ||
        /\bmiddle east\b/.test(titleLower);

      if (!isGeopolitics) continue;

      const region = classifyRegionFallback(title);
      if (!region) continue;

      let names = m.outcomes;
      let prices = m.outcomePrices;

      try {
        if (typeof names === "string") names = JSON.parse(names);
        if (typeof prices === "string") prices = JSON.parse(prices);
      } catch (_) {}

      let outcomes = [];
      if (Array.isArray(names)) {
        outcomes = names.map((name, idx) => ({
          name,
          price: Array.isArray(prices) ? prices[idx] ?? null : null
        }));
      }

      const record = {
        category: "Geopolitics",
        question: title,
        slug: m.slug,
        url: `https://polymarket.com/event/${m.slug}`,
        endDate: m.endDateIso ? Date.parse(m.endDateIso) || null : null,
        lastUpdated: Date.now(),
        volume: Number(m.volume) || 0,
        outcomes,
        image: event?.image || null,
        eventDate: event?.eventDate || null
      };

      if (!record.slug) continue;

      if (!byRegion[region]) byRegion[region] = {};
      byRegion[region][record.slug] = record;
    }

    if (markets.length < pageSize) break;
    offset += pageSize;
  }

  logger.info("Finished processing Gamma markets. Regions found:", Object.keys(byRegion));

  await db.ref("polymarketMarkets").set(byRegion);
  logger.info("Gamma geopolitics import complete (clean version).");
}

exports.refreshPolymarketMarkets = onSchedule(
  {
    schedule: "every 30 minutes",
    timeZone: "UTC",
    memory: "512MiB",
    timeoutSeconds: 180
  },
  async () => {
    try {
      await fetchAndStorePolymarketMarkets_Gamma();
    } catch (err) {
      logger.error("Scheduled Polymarket Gamma importer failed:", err);
    }
  }
);

exports.refreshPolymarketMarkets_manual = onRequest(
  {
    memory: "512MiB",
    timeoutSeconds: 180
  },
  async (req, res) => {
    try {
      await fetchAndStorePolymarketMarkets_Gamma();
      res.status(200).send("Geopolitics markets refreshed from Gamma API.");
    } catch (err) {
      logger.error("Manual Polymarket Gamma importer failed:", err);
      res.status(500).send("Error: " + err.message);
    }
  }
);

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
    const srcReliability = typeof item.sourceReliability === "number"
      ? clamp(item.sourceReliability, 0, 1)
      : 0.5;

    const strength = typeof item.signalStrength === "number"
      ? clamp(item.signalStrength, 0, 1)
      : 0.5;

    const ts = typeof item.timestamp === "number" ? item.timestamp : NOW;
    const ageDays = (NOW - ts) / (1000 * 60 * 60 * 24);
    const recencyFactor = ageDays <= 7 ? 1 : clamp(7 / ageDays, 0.2, 1);

    const baseWeight = srcReliability * strength * recencyFactor;
    total += baseWeight;

    if (item.signalDirection === "escalation") {
      escalation += baseWeight;
    } else if (item.signalDirection === "deescalation") {
      deescalation += baseWeight;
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

  const ragOsintText = ragOsint.map((p, i) =>
    `OSINT #${i+1} (score ${p.score.toFixed(2)}): ${p.summary}`
  ).join("\n\n");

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
  const marketData = snapshot.markets.find(m => m.slug === marketSlug) || null;
  if (!marketData) {
    throw new Error(`Market ${marketSlug} not found for region ${regionId}`);
  }

  const ragMarket = await retrieveOsint(
    regionId,
    `Signals affecting market: ${marketSlug}`,
    6
  );

  const ragMarketText = ragMarket.map((p, i) =>
    `OSINT #${i+1}: ${p.summary}`
  ).join("\n\n");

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
// OSINT — QUICK PACKET UPLOAD (ADMIN-ONLY)
// ============================================================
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
        sourceReliability: toNumberSafe(body.sourceReliability, 0.5),

        signalDirection: dir,
        signalStrength: toNumberSafe(body.signalStrength, 0),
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
// OSINT — LONG FORM SUMMARIZER → WEIGHTED PACKET (ADMIN-ONLY)
// ============================================================
// ============================================================
// OSINT — LONG FORM SUMMARIZER → WEIGHTED PACKET (ADMIN-ONLY)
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

      // Optional overrides
      const overrideDir = body.overrideDirection || null;
      const overrideStrength = body.overrideStrength ?? null;
      const overrideRel = body.overrideReliability ?? null;
      const overrideTime = body.overrideRelevance || null;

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
        // numeric valid
      } else {
        dir = 0;
      }

      const packet = {
        region,
        summary: parsed.summary || "",
        fullText: parsed.fullText || longText,
        sourceName: parsed.sourceName || (body.sourceName || "Long Form OSINT"),
        sourceType: parsed.sourceType || "analysis",
        sourceReliability: toNumberSafe(parsed.sourceReliability, 4),
        signalDirection: dir,
        signalStrength: toNumberSafe(parsed.signalStrength, 3),
        linkedMarkets: Array.isArray(parsed.linkedMarkets) ? parsed.linkedMarkets : [],
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        analystNotes: parsed.analystNotes || "",
        timeRelevance: parsed.timeRelevance || "medium-term",
        timestamp: Date.now()
      };

      // ======== MANUAL TAG OVERRIDES ========
        if (Array.isArray(body.overrideTags) && body.overrideTags.length > 0) {
          packet.tags = body.overrideTags; // full override recommended
}

      // ======== APPLY MANUAL OVERRIDES ========

      // Direction override
      if (overrideDir) {
        packet.signalDirection =
          overrideDir === "escalation" ? 1 :
          overrideDir === "deescalation" ? -1 :
          0; // neutral
      }

      // Strength override
      if (overrideStrength !== null && overrideStrength !== "") {
        packet.signalStrength = toNumberSafe(overrideStrength, packet.signalStrength);
      }

      // Reliability override
      if (overrideRel !== null && overrideRel !== "") {
        packet.sourceReliability = toNumberSafe(overrideRel, packet.sourceReliability);
      }

      // Time relevance override
      if (overrideTime) {
        packet.timeRelevance = overrideTime;
      }

      // ======== STORE PACKET ========
      const ts = packet.timestamp;
      const refPath = `intel/raw/${region}/${ts}`;

      await db.ref(refPath).set(packet);
      await indexOsintPacket(region, ts, packet); // embed + store for RAG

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
