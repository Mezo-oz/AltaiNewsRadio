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

const OpenAI = require('openai');

// Helper function to get OpenAI client
function getOpenAI() {
  if (!global._openaiClient) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not set');
    }
    global._openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }
  return global._openaiClient;
}

const runtimeOpts = {
  timeoutSeconds: 540,
  memory: '1GB'
};

// ============================================================
// ADMIN SECURITY – ONLY ALLOWED USERS CAN WRITE OSINT
// ============================================================
const ALTAI_ADMIN_EMAILS = new Set([
  // TODO: replace with your real email(s), lowercased
  "admin@altainewsrad.io"
  // "second-admin@example.com",
]);

// ============================================================
// REGION BOUNDS FOR COORDINATE-BASED CLASSIFICATION
// Used to auto-assign regions to markers based on lat/lng
// ============================================================
const REGION_BOUNDS = {
  ukraine: {
    minLat: 44.0, maxLat: 52.5,
    minLng: 22.0, maxLng: 40.5
  },
  gaza: {
    minLat: 31.2, maxLat: 31.6,
    minLng: 34.2, maxLng: 34.6
  },
  israel: {
    minLat: 29.5, maxLat: 33.5,
    minLng: 34.2, maxLng: 35.9
  },
  syria: {
    minLat: 32.0, maxLat: 37.5,
    minLng: 35.5, maxLng: 42.5
  },
  yemen: {
    minLat: 12.0, maxLat: 19.0,
    minLng: 42.5, maxLng: 54.0
  },
  iran: {
    minLat: 25.0, maxLat: 40.0,
    minLng: 44.0, maxLng: 63.5
  },
  turkey: {
    minLat: 35.5, maxLat: 42.5,
    minLng: 26.0, maxLng: 45.0
  },
  china: {
    minLat: 18.0, maxLat: 54.0,
    minLng: 73.0, maxLng: 135.0
  },
  south_korea: {
    minLat: 33.0, maxLat: 38.6,
    minLng: 124.0, maxLng: 132.0
  },
  india_pakistan: {
    minLat: 23.0, maxLat: 37.0,
    minLng: 60.0, maxLng: 78.0
  },
  venezuela: {
    minLat: 0.5, maxLat: 12.5,
    minLng: -73.5, maxLng: -59.5
  },
  thailand_cambodia: {
    minLat: 5.5, maxLat: 20.5,
    minLng: 97.0, maxLng: 108.0
  },
  sudan: {
    minLat: 8.5, maxLat: 23.0,
    minLng: 21.5, maxLng: 39.0
  },
  myanmar: {
    minLat: 9.5, maxLat: 28.5,
    minLng: 92.0, maxLng: 101.5
  },
  mali: {
    minLat: 10.0, maxLat: 25.0,
    minLng: -12.5, maxLng: 4.5
  },
  middle_east: {
    minLat: 12.0, maxLat: 42.0,
    minLng: 25.0, maxLng: 63.0
  }
};

/**
 * Classify region based on geographic coordinates
 * Priority: smaller/more specific regions first
 */
function classifyRegionByCoordinates(lat, lng) {
  if (lat == null || lng == null) return null;
  
  // Check specific regions first (smaller areas have priority)
  const priorityOrder = [
    'gaza', 'israel', 'south_korea', 'yemen', 'syria', 
    'ukraine', 'turkey', 'iran', 'venezuela', 'thailand_cambodia',
    'india_pakistan', 'sudan', 'myanmar', 'mali', 'china', 'middle_east'
  ];
  
  for (const regionId of priorityOrder) {
    const bounds = REGION_BOUNDS[regionId];
    if (!bounds) continue;
    
    if (lat >= bounds.minLat && lat <= bounds.maxLat &&
        lng >= bounds.minLng && lng <= bounds.maxLng) {
      return regionId;
    }
  }
  
  return null;
}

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
// RAG Embeddings – OpenAI embedder
// ============================================================
async function embedText(text) {
  const openai = getOpenAI();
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

// Load market questions and slugs for LLM context
async function loadMarketQuestions(regionId) {
  const snap = await db.ref(`polymarketMarkets/${regionId}`).once("value");
  const val = snap.val() || {};
  const markets = [];
  for (const [marketId, market] of Object.entries(val)) {
    if (market && market.question) {
      markets.push({
        slug: market.slug || marketId,
        question: market.question,
        volume: market.volume || 0
      });
    }
  }
  // Sort by volume descending to prioritize high-volume markets
  return markets.sort((a, b) => (b.volume || 0) - (a.volume || 0));
}

// --------------------------------------------------------------
// 1. COMPUTE MARKER DENSITY STATISTICS
// Analyzes geographic clustering and intensity over time
// --------------------------------------------------------------

async function computeMarkerDensity(regionId, timeWindowDays = 7) {
  const now = Date.now();
  const cutoff = now - (timeWindowDays * 24 * 60 * 60 * 1000);

  const snap = await db.ref("features").once("value");
  const all = snap.val() || {};

  // Get recent markers for this region
  const markers = Object.entries(all)
    .map(([id, feat]) => {
      const p = feat.properties || {};
      const g = feat.geometry || {};
      const coords = Array.isArray(g.coordinates) ? g.coordinates : [null, null];
      return {
        id,
        region: (p.region || "").toLowerCase(),
        title: p.title || "",
        createdAt: p.createdAt || 0,
        lat: coords[1],
        lng: coords[0]
      };
    })
    .filter(m => 
      m.region === regionId.toLowerCase() && 
      m.createdAt >= cutoff &&
      m.lat != null && 
      m.lng != null
    );

  if (!markers.length) {
    return {
      totalMarkers: 0,
      avgDailyRate: 0,
      clusters: [],
      intensity: "low"
    };
  }

  // Calculate daily rate
  const avgDailyRate = (markers.length / timeWindowDays).toFixed(2);

  // Simple clustering (group markers within ~10km radius)
  const CLUSTER_RADIUS = 0.1; // ~10km in degrees
  const clusters = [];

  for (const marker of markers) {
    let foundCluster = false;

    for (const cluster of clusters) {
      const distance = Math.sqrt(
        Math.pow(marker.lat - cluster.centerLat, 2) +
        Math.pow(marker.lng - cluster.centerLng, 2)
      );

      if (distance <= CLUSTER_RADIUS) {
        cluster.markers.push(marker);
        // Recalculate center
        cluster.centerLat = cluster.markers.reduce((sum, m) => sum + m.lat, 0) / cluster.markers.length;
        cluster.centerLng = cluster.markers.reduce((sum, m) => sum + m.lng, 0) / cluster.markers.length;
        foundCluster = true;
        break;
      }
    }

    if (!foundCluster) {
      clusters.push({
        centerLat: marker.lat,
        centerLng: marker.lng,
        markers: [marker]
      });
    }
  }

  // Sort clusters by size
  clusters.sort((a, b) => b.markers.length - a.markers.length);

  // Top 5 clusters with metadata
  const topClusters = clusters.slice(0, 5).map(c => ({
    lat: c.centerLat,
    lng: c.centerLng,
    count: c.markers.length,
    recentTitles: c.markers
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 3)
      .map(m => m.title)
  }));

  // Determine intensity
  let intensity = "low";
  if (markers.length >= 50) intensity = "very_high";
  else if (markers.length >= 30) intensity = "high";
  else if (markers.length >= 15) intensity = "medium";

  return {
    totalMarkers: markers.length,
    avgDailyRate: Number(avgDailyRate),
    timeWindowDays,
    clusters: topClusters,
    intensity
  };
}

// --------------------------------------------------------------
// 2. TRACK FRONT-LINE VELOCITY
// Measures geographic shift of markers over time
// --------------------------------------------------------------

async function computeFrontLineVelocity(regionId, comparisonDays = 14) {
  const now = Date.now();
  const midpoint = now - (comparisonDays / 2 * 24 * 60 * 60 * 1000);
  const start = now - (comparisonDays * 24 * 60 * 60 * 1000);

  const snap = await db.ref("features").once("value");
  const all = snap.val() || {};

  const markers = Object.entries(all)
    .map(([id, feat]) => {
      const p = feat.properties || {};
      const g = feat.geometry || {};
      const coords = Array.isArray(g.coordinates) ? g.coordinates : [null, null];
      return {
        region: (p.region || "").toLowerCase(),
        createdAt: p.createdAt || 0,
        lat: coords[1],
        lng: coords[0]
      };
    })
    .filter(m => 
      m.region === regionId.toLowerCase() && 
      m.createdAt >= start &&
      m.lat != null && 
      m.lng != null
    );

  if (markers.length < 4) {
    return {
      velocity: 0,
      direction: "stable",
      confidence: "low",
      note: "Insufficient markers for velocity calculation"
    };
  }

  // Split into two periods
  const period1 = markers.filter(m => m.createdAt < midpoint);
  const period2 = markers.filter(m => m.createdAt >= midpoint);

  if (period1.length < 2 || period2.length < 2) {
    return {
      velocity: 0,
      direction: "stable",
      confidence: "low",
      note: "Insufficient markers in one period"
    };
  }

  // Calculate centroids for each period
  const centroid1 = {
    lat: period1.reduce((sum, m) => sum + m.lat, 0) / period1.length,
    lng: period1.reduce((sum, m) => sum + m.lng, 0) / period1.length
  };

  const centroid2 = {
    lat: period2.reduce((sum, m) => sum + m.lat, 0) / period2.length,
    lng: period2.reduce((sum, m) => sum + m.lng, 0) / period2.length
  };

  // Calculate distance shift (in degrees, ~111km per degree)
  const latShift = centroid2.lat - centroid1.lat;
  const lngShift = centroid2.lng - centroid1.lng;
  const totalShift = Math.sqrt(latShift ** 2 + lngShift ** 2);

  // Convert to km and velocity (km per day)
  const shiftKm = totalShift * 111;
  const velocityKmPerDay = (shiftKm / (comparisonDays / 2)).toFixed(2);

  // Determine direction
  let direction = "stable";
  if (Math.abs(latShift) > 0.01 || Math.abs(lngShift) > 0.01) {
    if (Math.abs(latShift) > Math.abs(lngShift)) {
      direction = latShift > 0 ? "north" : "south";
    } else {
      direction = lngShift > 0 ? "east" : "west";
    }
  }

  // Confidence based on marker count
  let confidence = "low";
  if (markers.length >= 20) confidence = "high";
  else if (markers.length >= 10) confidence = "moderate";

  return {
    velocity: Number(velocityKmPerDay),
    direction,
    confidence,
    shiftKm: shiftKm.toFixed(2),
    period1Count: period1.length,
    period2Count: period2.length,
    centroid1,
    centroid2
  };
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

// ============================================================
// RAG RETRIEVAL – Features/Markers by region
// ============================================================
async function retrieveFeatures(region, query, limit = 10) {
  const queryEmbed = await embedText(query);
  
  const snap = await db.ref("featureEmbeddings").once("value");
  const vals = snap.val() || {};
  
  const scored = [];
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds
  
  for (const [id, obj] of Object.entries(vals)) {
    // Filter by region if specified
    if (region && obj.region && obj.region.toLowerCase() !== region.toLowerCase()) {
      continue;
    }
    
    if (!Array.isArray(obj.embedding)) continue;
    
    // Calculate semantic similarity
    const cosineSimilarity = cosineSim(queryEmbed, obj.embedding);
    
    // Calculate recency boost (100% for today, 0% for 30+ days old)
    const age = now - (obj.timestamp || 0);
    const recencyBoost = Math.max(0, 1 - age / thirtyDaysMs);
    
    // Final score: 70% semantic similarity + 30% recency
    // This ensures recent markers get preference while maintaining relevance
    const finalScore = cosineSimilarity * 0.7 + recencyBoost * 0.3;
    
    scored.push({ 
      id, 
      score: finalScore, 
      rawSimilarity: cosineSimilarity,
      recencyBoost: recencyBoost,
      region: obj.region, 
      timestamp: obj.timestamp 
    });
  }
  
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, limit);
  
  // Fetch full feature data
  const features = [];
  for (const item of top) {
    const fSnap = await db.ref(`features/${item.id}`).once("value");
    if (fSnap.exists()) {
      const feat = fSnap.val();
      const coords = feat.geometry?.coordinates || [null, null];
      features.push({
        id: item.id,
        score: item.score,
        rawSimilarity: item.rawSimilarity,
        recencyBoost: item.recencyBoost,
        title: feat.properties?.title || "",
        description: feat.properties?.description || "",
        region: feat.properties?.region || item.region,
        createdAt: feat.properties?.createdAt || 0,
        lat: coords[1],
        lng: coords[0],
        tags: feat.properties?.tags || [],
        image: feat.properties?.image || null
      });
    }
  }
  
  return features;
}

// ============================================================
// COMBINED RAG RETRIEVAL – OSINT + Features
// ============================================================
async function retrieveAllIntel(region, query, options = {}) {
  const { osintLimit = 8, featureLimit = 6 } = options;
  
  // Parallel retrieval for performance
  const [osintPackets, features] = await Promise.all([
    retrieveOsint(region, query, osintLimit),
    retrieveFeatures(region, query, featureLimit)
  ]);
  
  return {
    osint: osintPackets,
    features,
    combined: [
      ...osintPackets.map(p => ({ type: 'osint', ...p })),
      ...features.map(f => ({ type: 'feature', ...f }))
    ].sort((a, b) => b.score - a.score)
  };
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

    // ---------------- WRITE BASELINE FORECASTS + MARKET EMBEDDINGS ----------------
  const now = Date.now();

  for (const [region, markets] of Object.entries(byRegion)) {
    for (const [slug, info] of Object.entries(markets)) {
      const latestPath = `forecasts/${region}/polymarketMarkets/${slug}/latest`;
      const histPath   = `forecasts/${region}/polymarketMarkets/${slug}/history/${now}`;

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
// RETROACTIVE FIX: Update Old Assessments with Correct Stance
// ============================================================
exports.fixMarketStances = onRequest(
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
      const regionId = (body.region || "").toLowerCase().trim();
      const dryRun = body.dryRun !== false; // Default true for safety
      const limit = Math.min(body.limit || 20, 100); // Max 100 at once

      if (!regionId) {
        return res.status(400).json({ error: "region required" });
      }

      const openai = getOpenAI();

      // Load all markets for this region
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
            results.push({
              slug,
              status: "skipped",
              reason: "no assessment or probability"
            });
            continue;
          }

          const altaiProb = latest.altaiProbability;
          const currentStance = latest.stance || "UNKNOWN";

          // Calculate what stance SHOULD be
          const altaiPercent = altaiProb * 100;
          let correctStance;
          let likelihoodTerm;

          if (assessedPercent >= 60) {
            correctStance = "YES_LEAN";
            if (assessedPercent >= 80) likelihoodTerm = "HIGHLY LIKELY";
            else if (assessedPercent >= 70) likelihoodTerm = "LIKELY";
            else likelihoodTerm = "MODERATELY LIKELY";
          } else if (assessedPercent <= 40) {
            correctStance = "NO_LEAN";
            if (assessedPercent <= 20) likelihoodTerm = "HIGHLY UNLIKELY";
            else if (assessedPercent <= 30) likelihoodTerm = "UNLIKELY";
            else likelihoodTerm = "MODERATELY UNLIKELY";
          } else {
            correctStance = "NEUTRAL";
            likelihoodTerm = "EVEN CHANCE";
          }

          // Check if needs fixing
          const needsFix = currentStance !== correctStance || !latest.bluf?.includes(likelihoodTerm);

          if (!needsFix) {
            skipped++;
            results.push({
              slug,
              status: "skipped",
              reason: "already correct",
              stance: correctStance,
              probability: (altaiPercent).toFixed(1) + "%"
            });
            continue;
          }

          // Generate new BLUF with correct stance
          const question = latest.question || "";
          const drivers = latest.drivers || [];
          const risks = latest.risks || [];
          const keyEvidence = drivers.slice(0, 2).join("; ") || "available evidence";

          const fixPrompt = `
You are Altai AI — a senior intelligence analyst. You need to rewrite the BLUF (Bottom Line Up Front) for this assessment.

MARKET: "${question}"
PROBABILITY: ${altaiPercent.toFixed(1)}%
REQUIRED STANCE: ${correctStance}
REQUIRED LIKELIHOOD TERM: ${likelihoodTerm}

STANCE RULES:
- 60%+ = YES_LEAN = "LIKELY" or "HIGHLY LIKELY" = Event WILL occur
- 40%- = NO_LEAN = "UNLIKELY" or "HIGHLY UNLIKELY" = Event WILL NOT occur  
- 41-59% = NEUTRAL = "EVEN CHANCE" = Outcome uncertain

KEY EVIDENCE:
${keyEvidence}

INSTRUCTIONS:
1. Write a professional BLUF starting with "Altai assesses it is ${likelihoodTerm} that..."
2. Must use the likelihood term: ${likelihoodTerm}
3. Must match stance: ${correctStance}
4. Keep it 1-2 sentences, evidence-based, decisive
5. NO hedging, NO contradictions

GOOD EXAMPLES:
- "Altai assesses it is HIGHLY UNLIKELY that U.S. forces will enter Venezuelan territory by Nov 30, driven by diplomatic constraints and lack of force posture indicators."
- "Altai assesses it is LIKELY that Russian forces will control Bakhmut by month-end, driven by sustained artillery advantage and recent territorial gains."

Return ONLY the BLUF text, nothing else.
`;

          const completion = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
              { role: "system", content: "You are a professional intelligence analyst writing clear, decisive assessments." },
              { role: "user", content: fixPrompt }
            ],
            temperature: 0.3,
            max_tokens: 200
          });

          const newBluf = completion.choices?.[0]?.message?.content?.trim() || latest.bluf;

          if (!dryRun) {
            // Update both latest and history
            const updates = {
              stance: correctStance,
              bluf: newBluf,
              lastUpdated: Date.now(),
              retroactivelyFixed: true,
              previousStance: currentStance
            };

            // Update latest
            await db.ref(`forecasts/${regionId}/polymarketMarkets/${slug}/latest`).update(updates);

            // Update most recent history entry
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
            likelihoodTerm,
            oldBluf: latest.bluf?.substring(0, 100),
            newBluf: newBluf?.substring(0, 100)
          });

        } catch (err) {
          failed++;
          logger.error(`Error fixing market ${slug}:`, err);
          results.push({
            slug,
            status: "failed",
            error: String(err)
          });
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
  }
);

// ============================================================
// EXTENDED ASSESSMENT - Detailed Analysis on Demand
// ============================================================

exports.generateExtendedAssessment = onRequest(
  { secrets: ["OPENAI_API_KEY"], timeoutSeconds: 120 },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // 🔐 AUTH (any logged-in user can request extended analysis)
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

      const body = req.body || {};
      const regionId = (body.region || "").toLowerCase().trim();
      const marketSlug = (body.marketSlug || "").trim();

      if (!regionId || !marketSlug) {
        return res.status(400).json({ error: "region and marketSlug required" });
      }

      logger.info(`generateExtendedAssessment: ${regionId}/${marketSlug} by ${decodedToken.uid}`);

      const openai = getOpenAI();

      // Load market data
      const snapshot = await loadRegionSnapshot(regionId);
      const marketData = snapshot.markets.find(m => m.slug === marketSlug);
      
      if (!marketData) {
        return res.status(404).json({ error: "Market not found" });
      }

      // Load existing assessment
      const latestSnap = await db.ref(`forecasts/${regionId}/polymarketMarkets/${marketSlug}/latest`).once("value");
      const latest = latestSnap.val();

      if (!latest) {
        return res.status(404).json({ error: "No assessment found - generate basic assessment first" });
      }

      // Get ALL available intelligence (more than basic assessment)
      const ragData = await retrieveAllIntel(
        regionId,
        `${marketData.question} - Complete intelligence picture including historical context, actor analysis, and scenario planning`,
        { osintLimit: 15, featureLimit: 10 } // More data for extended
      );

      // Format OSINT
      const osintText = ragData.osint.map((p, i) => {
        const dirNum = p.signalDirection;
        let dirLabel = "Neutral";
        if (dirNum > 0) dirLabel = "Escalation";
        else if (dirNum < 0) dirLabel = "De-escalation";

        const strength = typeof p.signalStrength === "number" ? p.signalStrength.toFixed(2) : "n/a";
        const rel = typeof p.sourceReliability === "number" ? p.sourceReliability.toFixed(2) : "n/a";
        const impact = p.impactLevel || "n/a";
        const timestamp = p.timestamp ? new Date(p.timestamp).toLocaleDateString() : "unknown";

        return [
          `OSINT #${i + 1} [${timestamp}]:`,
          `  Direction: ${dirLabel}, Strength: ${strength}, Reliability: ${rel}, Impact: ${impact}`,
          `  Summary: ${p.summary || "(no summary)"}`,
          p.analystNotes ? `  Notes: ${p.analystNotes}` : null
        ].filter(Boolean).join("\n");
      }).join("\n\n");

      // Format markers
      const markersText = ragData.features.map((f, i) => {
        const age = Math.floor((Date.now() - f.createdAt) / (1000 * 60 * 60 * 24));
        const ageText = age === 0 ? "today" : age === 1 ? "yesterday" : `${age}d ago`;
        const loc = f.lat && f.lng ? `(${f.lat.toFixed(3)}, ${f.lng.toFixed(3)})` : "";
        
        return [
          `MARKER #${i + 1} [${ageText}] ${loc}:`,
          `  Title: ${f.title}`,
          f.description ? `  Description: ${f.description}` : null
        ].filter(Boolean).join("\n");
      }).join("\n\n");

      const altaiPercent = (latest.altaiProbability * 100).toFixed(1);
      const baselinePercent = (marketData.yesPrice * 100).toFixed(1);
      const shift = (latest.altaiProbability - marketData.yesPrice) * 100;

      const extendedPrompt = `
You are Altai AI — a senior intelligence analyst providing DETAILED, COMPREHENSIVE assessments.

A user has requested an EXTENDED ANALYSIS (beyond the basic BLUF) for this market.

MARKET:
Question: "${marketData.question}"
Region: ${regionId}

CURRENT ASSESSMENT:
Polymarket baseline: ${baselinePercent}%
Altai probability: ${altaiPercent}%
Shift: ${shift > 0 ? '+' : ''}${shift.toFixed(1)}%
Stance: ${latest.stance}
BLUF: ${latest.bluf}

Existing drivers: ${JSON.stringify(latest.drivers || [])}
Existing risks: ${JSON.stringify(latest.risks || [])}

AVAILABLE INTELLIGENCE (15 OSINT packets + 10 markers):
===== OSINT PACKETS =====
${osintText || "(no OSINT available)"}

===== MAP MARKERS =====
${markersText || "(no markers available)"}

YOUR TASK:
Generate a DETAILED, MULTI-SECTION extended analysis that goes beyond the basic BLUF.

This should be comprehensive enough to satisfy a user who wants deep understanding, including:
- Historical context
- Actor analysis (key players and their motivations)
- Geographic considerations
- Timeline and tempo
- Alternative scenarios
- Key assumptions
- Information gaps
- Confidence rationale

EXTENDED ANALYSIS FORMAT:

Return ONLY valid JSON in this exact format:

{
  "historicalContext": "2-3 paragraphs: How did we get here? What key events led to this situation? What are the relevant precedents?",
  
  "actorAnalysis": "2-3 paragraphs: Who are the key actors? What are their capabilities, motivations, and constraints? Who has leverage?",
  
  "geographicConsiderations": "1-2 paragraphs: How does geography affect this outcome? What are the key locations, terrain factors, or spatial dynamics?",
  
  "timelineAndTempo": "1-2 paragraphs: What is the likely timeline? Is the situation accelerating or stable? What are the key dates/windows?",
  
  "alternativeScenarios": [
    {
      "scenario": "Bull case (higher probability outcome)",
      "probability": "estimated % if different from main",
      "triggers": ["what would drive this"],
      "implications": "what it would mean"
    },
    {
      "scenario": "Bear case (lower probability outcome)", 
      "probability": "estimated %",
      "triggers": ["what would drive this"],
      "implications": "what it would mean"
    },
    {
      "scenario": "Black swan (unexpected outcome)",
      "probability": "estimated %",
      "triggers": ["what would drive this"],
      "implications": "what it would mean"
    }
  ],
  
  "keyAssumptions": [
    "Assumption 1: [e.g., 'Current force ratios remain stable']",
    "Assumption 2: [e.g., 'No major external intervention']",
    "Assumption 3: [e.g., 'Weather conditions typical for season']"
  ],
  
  "informationGaps": [
    "Gap 1: [e.g., 'Limited visibility into opponent's logistics']",
    "Gap 2: [e.g., 'Unclear political decision-making timeline']",
    "Gap 3: [e.g., 'Insufficient data on morale factors']"
  ],
  
  "confidenceRationale": "1-2 paragraphs: Why this confidence level? What would increase or decrease confidence? How robust is this assessment to new information?",
  
  "indicatorsToWatch": [
    "Indicator 1: [specific, measurable thing to monitor]",
    "Indicator 2: [another concrete signal]",
    "Indicator 3: [key metric or event]"
  ],
  
  "analogousHistoricalCases": "1 paragraph: Are there similar historical precedents? What do they suggest? How applicable are they?",
  
  "bottomLineRevisit": "1 paragraph: Restating the bottom line with full context - is this assessment solid, or are there major caveats?"
}

INSTRUCTIONS:
1. Be DETAILED but READABLE - use clear prose, not bullet points within paragraphs
2. Reference specific OSINT packets and markers by number
3. Be ANALYTICAL not descriptive - explain WHY, not just WHAT
4. Acknowledge UNCERTAINTY where it exists
5. Make this USEFUL for someone trying to deeply understand the situation
6. Stay OBJECTIVE - present multiple perspectives
7. Be SPECIFIC - avoid generic statements, use concrete details
8. This is for a sophisticated user who wants depth

Generate the extended analysis now:
`;

      const completion = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: "You are a senior intelligence analyst providing comprehensive, detailed assessments for sophisticated users." },
          { role: "user", content: extendedPrompt }
        ],
        temperature: 0.4 // Slightly higher for more detailed prose
      });

      const raw = completion.choices?.[0]?.message?.content || "{}";
      let extended;
      
      try {
        extended = JSON.parse(raw);
      } catch (err) {
        logger.error("Extended assessment JSON parse error:", err);
        return res.status(500).json({ error: "Failed to parse extended analysis" });
      }

      // Store extended assessment
      const timestamp = Date.now();
      await db.ref(`forecasts/${regionId}/polymarketMarkets/${marketSlug}/extended`).set({
        ...extended,
        generatedAt: timestamp,
        generatedBy: decodedToken.uid,
        basicAssessmentTimestamp: latest.lastUpdated || timestamp
      });

      logger.info(`Extended assessment generated for ${regionId}/${marketSlug}`);

      return res.status(200).json({
        ok: true,
        extended,
        metadata: {
          market: marketData.question,
          altaiProbability: latest.altaiProbability,
          stance: latest.stance,
          osintCount: ragData.osint.length,
          markerCount: ragData.features.length
        }
      });

    } catch (err) {
      logger.error("generateExtendedAssessment error:", err);
      return res.status(500).json({ error: "Internal error", details: String(err) });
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

// --------------------------------------------------------------
// 1. MARKER → OSINT PACKET AUTO-CONVERSION
// When a marker is created, convert it to an OSINT packet
// --------------------------------------------------------------

exports.markerToOsint = onValueCreated(
  {
    ref: "/features/{featureId}",
    secrets: ["OPENAI_API_KEY"]
  },
  async (event) => {
    const featureId = event.params.featureId;
    const feature = event.data.val();

    if (!feature || !feature.properties) {
      logger.warn("markerToOsint: invalid feature", { featureId });
      return;
    }

    const props = feature.properties;
    
    // Get coordinates
    const coords = feature.geometry?.coordinates || [null, null];
    const [lng, lat] = coords;
    
    // ======== AUTO-ASSIGN REGION IF NOT PROVIDED ========
    let region = (props.region || "").toLowerCase();
    
    // Try coordinate-based classification first
    if (!region && lat != null && lng != null) {
      region = classifyRegionByCoordinates(lat, lng);
      
      if (region) {
        // Update the feature with the assigned region
        await db.ref(`features/${featureId}/properties/region`).set(region);
        logger.info("markerToOsint: auto-assigned region from coordinates", { featureId, region, lat, lng });
      }
    }
    
    // Fallback to content-based classification
    if (!region) {
      const title = props.title || "";
      const description = props.description || "";
      region = classifyRegionFallback(`${title} ${description}`);
      
      if (region) {
        await db.ref(`features/${featureId}/properties/region`).set(region);
        logger.info("markerToOsint: region assigned from content", { featureId, region });
      }
    }

    if (!region || !REGIONS.includes(region)) {
      logger.info("markerToOsint: could not determine region, skipping", { featureId, lat, lng });
      return;
    }

    // ======== INDEX FEATURE FOR RAG ========
    try {
      await indexFeature(featureId, {
        ...feature,
        properties: { ...props, region }
      });
      logger.info("markerToOsint: indexed feature for RAG", { featureId, region });
    } catch (err) {
      logger.error("markerToOsint: feature indexing failed", { featureId, error: String(err) });
    }

    // Extract marker data
    const title = props.title || "Untitled Event";
    const description = props.description || "";
    const tags = props.tags || [];
    const createdAt = props.createdAt || Date.now();

    // ======== USE GPT TO ANALYZE MARKER AND CREATE OSINT PACKET ========
    const openai = getOpenAI();

    const analysisPrompt = `
You are Altai Intelligence Engine analyzing a map marker event.

Event Details:
Title: ${title}
Description: ${description}
Tags: ${tags.join(", ")}
Region: ${region}
Location: ${lat ? `${lat}, ${lng}` : "unknown"}

Your task: Convert this marker into a structured OSINT packet.

Return ONLY valid JSON:

{
  "summary": "2-3 sentence analysis of this event's significance",
  "signalDirection": -1 | 0 | 1,
  "signalStrength": 1-5,
  "sourceReliability": 3-5,
  "impactLevel": "low" | "medium" | "high",
  "analystNotes": "brief tactical/strategic assessment",
  "extractedTags": ["2-4 relevant tags"]
}

Guidelines:
- Military activity/attacks = escalation (+1)
- Diplomatic talks/ceasefires = deescalation (-1)
- Neutral observations = 0
- Higher strength for major events (5 = major offensive, 1 = minor incident)
- Map markers from verified sources = reliability 4-5
`.trim();

    let aiAnalysis;
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: analysisPrompt },
          { role: "user", content: "Analyze this marker event." }
        ],
        temperature: 0.3
      });

      const raw = completion.choices?.[0]?.message?.content || "{}";
      aiAnalysis = JSON.parse(raw);
    } catch (err) {
      logger.error("markerToOsint: GPT analysis failed", { featureId, error: String(err) });
      // Fallback to basic conversion
      aiAnalysis = {
        summary: `${title}: ${description}`,
        signalDirection: 0,
        signalStrength: 3,
        sourceReliability: 4,
        impactLevel: "medium",
        analystNotes: "Auto-converted from map marker",
        extractedTags: tags
      };
    }

    // ======== CREATE OSINT PACKET ========
    const timestamp = createdAt;
    const refPath = `intel/raw/${region}/${timestamp}`;

    // Normalize values (1-5 → 0-1)
    const reliability = Math.min(1, Math.max(0, toNumberSafe(aiAnalysis.sourceReliability, 4) / 5));
    const strength = Math.min(1, Math.max(0, toNumberSafe(aiAnalysis.signalStrength, 3) / 5));

    let dir = aiAnalysis.signalDirection;
    if (typeof dir !== "number" || ![-1, 0, 1].includes(dir)) {
      dir = 0;
    }

    const packet = {
      region,
      sourceName: "Altai Map Marker",
      sourceType: "field_report",
      sourceReliability: reliability,

      signalDirection: dir,
      signalStrength: strength,
      impactLevel: aiAnalysis.impactLevel || "medium",

      summary: aiAnalysis.summary || `${title}: ${description}`,
      fullText: description,
      analystNotes: aiAnalysis.analystNotes || "",

      // Location data
      locationName: title,
      latitude: lat,
      longitude: lng,

      // Link back to marker
      markerFeatureId: featureId,
      
      tags: Array.isArray(aiAnalysis.extractedTags) ? aiAnalysis.extractedTags : tags,
      linkedMarkets: [], // Will be auto-populated by osintAutoImpact

      timeRelevance: "short-term",
      blendMode: "marker_derived",
      gptAssessment: {
        reliability,
        strength,
        direction: dir
      },

      timestamp
    };

    // Write OSINT packet
    await db.ref(refPath).set(packet);

    // Index for RAG
    await indexOsintPacket(region, timestamp, packet);

    logger.info("markerToOsint: created OSINT packet", {
      featureId,
      region,
      osintPath: refPath,
      direction: dir,
      strength
    });
  }
);

// --------------------------------------------------------------
// 1. AUTO-FETCH ISW REPORTS BY DATE
// Builds URL from date and fetches report
// --------------------------------------------------------------

function buildISWUrl(date) {
  // date can be "2024-11-23" or Date object
  const d = typeof date === 'string' ? new Date(date) : date;
  
  const months = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];
  
  const month = months[d.getMonth()];
  const day = d.getDate();
  const year = d.getFullYear();
  
  return `https://understandingwar.org/backgrounder/russian-offensive-campaign-assessment-${month}-${day}-${year}`;
}

async function fetchISWReport(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`ISW fetch failed: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  
  // Extract main content (ISW-specific selectors)
  // ISW typically has content in <div class="field-item">
  let text = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<header[^>]*>.*?<\/header>/gis, '')
    .replace(/<nav[^>]*>.*?<\/nav>/gis, '')
    .replace(/<footer[^>]*>.*?<\/footer>/gis, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

// --------------------------------------------------------------
// 2. SMART CHUNKING - SPLIT REPORT INTO TOPIC SECTIONS
// Uses GPT to identify logical sections and their focus areas
// --------------------------------------------------------------

async function chunkReportByTopics(reportText, sourceName = "ISW") {
  const openai = getOpenAI();

  const systemPrompt = `
You are an expert at analyzing ISW military reports and identifying logical topic sections.

Your task: Split this ISW report into distinct sections, each focused on a specific:
- Geographic area (e.g., "Bakhmut sector", "Kherson region")
- Topic (e.g., "Russian mobilization", "Ukrainian counter-offensive")
- Market-relevant event

Return ONLY valid JSON:

{
  "sections": [
    {
      "title": "Bakhmut Sector Developments",
      "text": "Extract the full text for this section...",
      "primaryLocation": "Bakhmut",
      "relevantMarkets": ["will-russia-control-bakhmut", "ukraine-counteroffensive-2024"],
      "signalDirection": -1 | 0 | 1,
      "signalStrength": 1-5,
      "impactLevel": "low" | "medium" | "high"
    }
  ]
}

CRITICAL RULES:
1. Each section should be 100-500 words
2. Sections should NOT overlap in content
3. Only include sections with clear market relevance
4. signalDirection: +1 = escalation/Russian gains, -1 = deescalation/Ukrainian gains, 0 = neutral
5. Use actual Polymarket slug format for relevantMarkets (lowercase, dashes)

Extract 3-10 sections depending on report length.
`.trim();

  const completion = await openai.chat.completions.create({
    model: "gpt-5.1",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: reportText.substring(0, 50000) } // Limit for context
    ],
    temperature: 0.3
  });

  const raw = completion.choices?.[0]?.message?.content || "{}";
  
  try {
    const parsed = JSON.parse(raw);
    return parsed.sections || [];
  } catch (err) {
    logger.error("chunkReportByTopics: JSON parse failed", { error: String(err), raw });
    // Fallback: treat entire report as one section
    return [{
      title: "Full Report",
      text: reportText,
      primaryLocation: "Ukraine",
      relevantMarkets: [],
      signalDirection: 0,
      signalStrength: 3,
      impactLevel: "medium"
    }];
  }
}

// --------------------------------------------------------------
// 3. PROCESS CHUNKED SECTIONS INTO OSINT PACKETS
// Each section becomes a separate, targeted OSINT packet
// --------------------------------------------------------------

async function processSectionToOsint(section, region, sourceName, reportDate) {
  const existingPackets = await loadRawIntel(region);
  const packetCount = existingPackets.length;
  const hasEnoughData = packetCount >= 10;

  // Normalize values
  const aiReliability = 0.8; // ISW is highly reliable (4/5 = 0.8)
  const aiStrength = Math.min(1, Math.max(0, toNumberSafe(section.signalStrength, 3) / 5));
  let dir = section.signalDirection;
  if (typeof dir !== "number" || ![-1, 0, 1].includes(dir)) {
    dir = 0;
  }

  // Confidence blending
  let finalReliability = aiReliability;
  let finalStrength = aiStrength;
  let finalDirection = dir;
  let blendMode = "gpt_primary";

  if (hasEnoughData) {
    const ragWeights = computeIntelWeights(existingPackets);
    const gptWeight = 0.6;
    const ragWeight = 0.4;

    finalStrength = (aiStrength * gptWeight) + (ragWeights.totalWeight / 10 * ragWeight);
    finalStrength = Math.min(1, finalStrength);

    if (Math.abs(ragWeights.netSignal) > 0.3) {
      finalDirection = Math.round((dir * gptWeight) + (ragWeights.netSignal * ragWeight));
      finalDirection = Math.max(-1, Math.min(1, finalDirection));
      blendMode = "blended_gpt_rag";
    } else {
      blendMode = "gpt_with_rag_context";
    }
  }

  const ts = Date.now();
  const refPath = `intel/raw/${region}/${ts}`;

  const packet = {
    region,
    summary: `${section.title}: ${section.text.substring(0, 200)}...`,
    fullText: section.text,
    sourceName: `${sourceName} - ${section.title}`,
    sourceType: "osint",

    sourceReliability: finalReliability,
    signalDirection: finalDirection,
    signalStrength: finalStrength,

    impactLevel: section.impactLevel || "medium",
    linkedMarkets: Array.isArray(section.relevantMarkets) ? section.relevantMarkets : [],
    tags: [section.primaryLocation?.toLowerCase(), "isw", reportDate].filter(Boolean),
    analystNotes: `ISW section: ${section.title}`,
    timeRelevance: "short-term",

    locationName: section.primaryLocation || "",
    
    blendMode,
    gptAssessment: {
      reliability: aiReliability,
      strength: aiStrength,
      direction: dir
    },

    timestamp: ts
  };

  // Write to database
  await db.ref(refPath).set(packet);

  // Index for RAG
  await indexOsintPacket(region, ts, packet);

  return { refPath, packet };
}

function buildISWUrl(date) {
  // date can be "2024-11-23" or Date object
  const d = typeof date === 'string' ? new Date(date) : date;
  
  const months = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];
  
  const month = months[d.getMonth()];
  const day = d.getDate();
  const year = d.getFullYear();
  
  return `https://understandingwar.org/backgrounder/russian-offensive-campaign-assessment-${month}-${day}-${year}`;
}

async function fetchISWReport(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`ISW fetch failed: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  
  // Extract main content
  let text = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<header[^>]*>.*?<\/header>/gis, '')
    .replace(/<nav[^>]*>.*?<\/nav>/gis, '')
    .replace(/<footer[^>]*>.*?<\/footer>/gis, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

async function chunkReportByTopics(reportText, sourceName = "ISW") {
  const openai = getOpenAI();

  const systemPrompt = `
You are an expert at analyzing ISW military reports and identifying logical topic sections.

Your task: Split this ISW report into distinct sections, each focused on a specific:
- Geographic area (e.g., "Bakhmut sector", "Kherson region")
- Topic (e.g., "Russian mobilization", "Ukrainian counter-offensive")
- Market-relevant event

Return ONLY valid JSON:

{
  "sections": [
    {
      "title": "Bakhmut Sector Developments",
      "text": "Extract the full text for this section...",
      "primaryLocation": "Bakhmut",
      "relevantMarkets": ["will-russia-control-bakhmut", "ukraine-counteroffensive-2024"],
      "signalDirection": -1 | 0 | 1,
      "signalStrength": 1-5,
      "impactLevel": "low" | "medium" | "high"
    }
  ]
}

CRITICAL RULES:
1. Each section should be 100-500 words
2. Sections should NOT overlap in content
3. Only include sections with clear market relevance
4. signalDirection: +1 = escalation/Russian gains, -1 = deescalation/Ukrainian gains, 0 = neutral
5. Use actual Polymarket slug format for relevantMarkets (lowercase, dashes)

Extract 3-10 sections depending on report length.
`.trim();

  const completion = await openai.chat.completions.create({
    model: "gpt-5.1",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: reportText.substring(0, 50000) }
    ],
    temperature: 0.3
  });

  const raw = completion.choices?.[0]?.message?.content || "{}";
  
  try {
    const parsed = JSON.parse(raw);
    return parsed.sections || [];
  } catch (err) {
    logger.error("chunkReportByTopics: JSON parse failed", { error: String(err) });
    return [{
      title: "Full Report",
      text: reportText,
      primaryLocation: "Ukraine",
      relevantMarkets: [],
      signalDirection: 0,
      signalStrength: 3,
      impactLevel: "medium"
    }];
  }
}

async function processSectionToOsint(section, region, sourceName, reportDate) {
  const existingPackets = await loadRawIntel(region);
  const packetCount = existingPackets.length;
  const hasEnoughData = packetCount >= 10;

  const aiReliability = 0.8; // ISW is highly reliable
  const aiStrength = Math.min(1, Math.max(0, toNumberSafe(section.signalStrength, 3) / 5));
  let dir = section.signalDirection;
  if (typeof dir !== "number" || ![-1, 0, 1].includes(dir)) {
    dir = 0;
  }

  // Confidence blending
  let finalReliability = aiReliability;
  let finalStrength = aiStrength;
  let finalDirection = dir;
  let blendMode = "gpt_primary";

  if (hasEnoughData) {
    const ragWeights = computeIntelWeights(existingPackets);
    const gptWeight = 0.6;
    const ragWeight = 0.4;

    finalStrength = (aiStrength * gptWeight) + (ragWeights.totalWeight / 10 * ragWeight);
    finalStrength = Math.min(1, finalStrength);

    if (Math.abs(ragWeights.netSignal) > 0.3) {
      finalDirection = Math.round((dir * gptWeight) + (ragWeights.netSignal * ragWeight));
      finalDirection = Math.max(-1, Math.min(1, finalDirection));
      blendMode = "blended_gpt_rag";
    } else {
      blendMode = "gpt_with_rag_context";
    }
  }

  const ts = Date.now();
  const refPath = `intel/raw/${region}/${ts}`;

  const packet = {
    region,
    summary: `${section.title}: ${section.text.substring(0, 200)}...`,
    fullText: section.text,
    sourceName: `${sourceName} - ${section.title}`,
    sourceType: "osint",

    sourceReliability: finalReliability,
    signalDirection: finalDirection,
    signalStrength: finalStrength,

    impactLevel: section.impactLevel || "medium",
    linkedMarkets: Array.isArray(section.relevantMarkets) ? section.relevantMarkets : [],
    tags: [section.primaryLocation?.toLowerCase(), "isw", reportDate].filter(Boolean),
    analystNotes: `ISW section: ${section.title}`,
    timeRelevance: "short-term",

    locationName: section.primaryLocation || "",
    
    blendMode,
    gptAssessment: {
      reliability: aiReliability,
      strength: aiStrength,
      direction: dir
    },

    timestamp: ts
  };

  await db.ref(refPath).set(packet);
  await indexOsintPacket(region, ts, packet);

  return { refPath, packet };
}

// --------------------------------------------------------------
// 4. MAIN ENDPOINT: INGEST ISW REPORT WITH CHUNKING
// --------------------------------------------------------------

exports.ingestISWReport = onRequest(
  {
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 540,
    memory: "1GiB"
  },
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
      const date = body.date; // "2024-11-23" or leave empty for today
      const region = (body.region || "ukraine").toLowerCase();
      const manualUrl = body.url; // Optional: override auto-generated URL
      const manualText = body.text; // Optional: paste text directly

      let reportText;
      let url;
      let reportDate;

      // Option 1: Manual text provided
      if (manualText) {
        reportText = manualText;
        reportDate = date || new Date().toISOString().split('T')[0];
        url = "manual_input";
        logger.info("ingestISWReport: using manual text", { length: reportText.length });
      }
      // Option 2: Fetch from URL
      else {
        reportDate = date || new Date().toISOString().split('T')[0];
        url = manualUrl || buildISWUrl(reportDate);

        logger.info("ingestISWReport: fetching from URL", { url, region });

        reportText = await fetchISWReport(url);
        logger.info("ingestISWReport: fetched report", { 
          url, 
          length: reportText.length,
          preview: reportText.substring(0, 200)
        });
      }

      if (!reportText || reportText.length < 500) {
        throw new Error("Report text too short or empty");
      }

      // Split into topic sections
      logger.info("ingestISWReport: chunking report into sections");
      const sections = await chunkReportByTopics(reportText, "ISW");
      
      logger.info("ingestISWReport: identified sections", { 
        count: sections.length,
        titles: sections.map(s => s.title)
      });

      if (!sections.length) {
        throw new Error("No sections identified in report");
      }

      // Process each section as separate OSINT packet
      const results = [];
      for (let i = 0; i < sections.length; i++) {
        const section = sections[i];
        
        try {
          logger.info("ingestISWReport: processing section", {
            index: i,
            title: section.title,
            markets: section.relevantMarkets
          });

          const result = await processSectionToOsint(section, region, "ISW", reportDate);
          
          results.push({
            index: i,
            success: true,
            title: section.title,
            refPath: result.refPath,
            linkedMarkets: result.packet.linkedMarkets,
            direction: result.packet.signalDirection,
            strength: result.packet.signalStrength
          });

          // Small delay between sections to avoid rate limits
          await new Promise(resolve => setTimeout(resolve, 200));

        } catch (err) {
          logger.error("ingestISWReport: section failed", {
            index: i,
            title: section.title,
            error: String(err)
          });

          results.push({
            index: i,
            success: false,
            title: section.title,
            error: String(err.message || err)
          });
        }
      }

      const successCount = results.filter(r => r.success).length;

      return res.status(200).json({
        ok: true,
        url,
        date: reportDate,
        region,
        totalSections: sections.length,
        processed: successCount,
        failed: sections.length - successCount,
        results
      });

    } catch (err) {
      logger.error("ingestISWReport error:", err);
      return res.status(500).json({
        error: "ISW ingestion failed",
        details: String(err.message || err)
      });
    }
  }
);

// --------------------------------------------------------------
// 5. SCHEDULED AUTO-FETCH (Optional)
// Automatically fetch ISW reports daily
// --------------------------------------------------------------

exports.autoFetchISW = onSchedule(
  {
    schedule: "0 12 * * *", // Daily at 12pm UTC (7am EST, typical ISW publish time)
    timeZone: "UTC",
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 540,
    memory: "1GiB"
  },
  async () => {
    try {
      logger.info("autoFetchISW: starting daily fetch");

      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const dateStr = yesterday.toISOString().split('T')[0];

      const url = buildISWUrl(dateStr);
      
      logger.info("autoFetchISW: attempting fetch", { url, date: dateStr });

      const reportText = await fetchISWReport(url);
      const sections = await chunkReportByTopics(reportText, "ISW");

      logger.info("autoFetchISW: chunked report", { 
        sections: sections.length,
        date: dateStr
      });

      // Process sections
      for (const section of sections) {
        try {
          await processSectionToOsint(section, "ukraine", "ISW", dateStr);
        } catch (err) {
          logger.error("autoFetchISW: section failed", {
            title: section.title,
            error: String(err)
          });
        }
      }

      logger.info("autoFetchISW: completed", { 
        date: dateStr,
        sections: sections.length
      });

    } catch (err) {
      logger.error("autoFetchISW failed:", err);
      // Don't throw - we don't want to crash the scheduler
    }
  }
);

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

// ------------------------------
// Core region intel runner (with RAG integrated)
// ------------------------------

function buildRegionSystemPromptEnhanced(snapshot, intelWeights, altaiProbability, ragOsintText, markers, densityData, velocityData, blendMeta = null) {
  const { regionId, events, markets, regionMeta } = snapshot;
  const { netSignal, osintConfidence } = intelWeights;

  let confidenceNote = "";
  if (blendMeta) {
    if (blendMeta.hasEnoughData && blendMeta.packetCount >= 20) {
      confidenceNote = `HIGH CONFIDENCE ASSESSMENT: ${blendMeta.packetCount} OSINT packets with RAG+GPT fusion`;
    } else if (blendMeta.hasEnoughData) {
      confidenceNote = `MODERATE CONFIDENCE: ${blendMeta.packetCount} packets with blended analysis`;
    } else {
      confidenceNote = `EARLY ASSESSMENT: ${blendMeta.packetCount} packets — GPT-primary mode`;
    }
  }

  // Format markers
  const markerText = markers.slice(0, 10).map((m, i) => {
    const loc = m.lat && m.lng ? `(${m.lat.toFixed(2)}, ${m.lng.toFixed(2)})` : "location unknown";
    const age = Math.floor((Date.now() - m.createdAt) / (1000 * 60 * 60 * 24));
    const ageText = age === 0 ? "today" : age === 1 ? "yesterday" : `${age} days ago`;
    return `Marker #${i + 1} [${ageText}]: ${m.title} ${loc}`;
  }).join("\n");

  // Format density clusters
  const clusterText = densityData.clusters.map((c, i) => 
    `Cluster #${i + 1}: ${c.count} markers near (${c.lat.toFixed(2)}, ${c.lng.toFixed(2)}) - Recent: ${c.recentTitles.join(", ")}`
  ).join("\n");

  return `
You are Altai AI — the global intelligence assistant for Altai News Radio.

${confidenceNote}

Your mission:
- Combine Altai platform data with OSINT-weighted indicators and global geopolitical knowledge.
- Produce a concise, ChatGPT-quality intelligence brief in JSON.
- Take CLEAR stances on risk levels — avoid hedging unless truly ambiguous.
- **Incorporate geographic density analysis and front-line movement patterns.**

You MUST respond with VALID JSON ONLY in this exact format:

{
  "bluf": "2-3 sentence bottom line up front with clear risk assessment",
  "riskTier": "LOW" | "MEDIUM" | "HIGH",
  "confidenceLevel": "high" | "moderate" | "low",
  "keyEvents": ["recent significant events from Altai data"],
  "polymarketInterpretation": ["analysis of top market movements"],
  "globalOsint": "synthesis of OSINT signals and their directional impact",
  "strategicForecast": "2-4 week outlook with specific scenarios",
  "markerInsights": "analysis of geographic patterns, clustering, and movement",
  "frontLineAssessment": "assessment of territorial dynamics based on marker velocity"
}

NO markdown. NO extra fields.

Data for region: ${regionId}

SIGNAL ANALYSIS:
Altai fused probability of major escalation: ${(altaiProbability * 100).toFixed(1)}%
OSINT net signal: ${netSignal.toFixed(2)} (${netSignal > 0.3 ? 'strong escalation' : netSignal < -0.3 ? 'strong deescalation' : netSignal > 0 ? 'mild escalation' : netSignal < 0 ? 'mild deescalation' : 'neutral'})
OSINT confidence: ${(osintConfidence * 100).toFixed(0)}%

===== GEOGRAPHIC ANALYSIS (7-day window) =====
Total markers: ${densityData.totalMarkers}
Daily rate: ${densityData.avgDailyRate} markers/day
Activity intensity: ${densityData.intensity}

Top Activity Clusters:
${clusterText || "(no significant clusters)"}

Front-Line Velocity (${velocityData.confidence} confidence):
Movement: ${velocityData.velocity} km/day ${velocityData.direction}
Shift: ${velocityData.shiftKm} km over ${velocityData.period1Count + velocityData.period2Count} markers
${velocityData.note || ""}

===== RAG RELEVANT OSINT =====
${ragOsintText}

===== RECENT MAP MARKERS (top 10) =====
${markerText || "(no recent markers)"}

===== ALTAI REGION MARKETS (top 10 by volume) =====
${JSON.stringify(markets.slice(0, 10))}

RISK TIER GUIDANCE:
- LOW: Stable situation, no major escalation indicators, diplomatic progress
- MEDIUM: Mixed signals, tactical changes, moderate tensions
- HIGH: Clear escalation pattern, major military movements, diplomatic breakdown

GEOGRAPHIC ANALYSIS INSTRUCTIONS:
- High marker density = increased activity/attention in area
- Cluster movement = potential front-line shifts
- Velocity direction = territorial pressure direction
- Compare density with OSINT signals for correlation

Be decisive. Make the call based on weighted evidence.
`;
}

// --------------------------------------------------------------
// 2. ENHANCED REGION INTEL WITH MARKER DATA
// Modify your existing runRegionIntel to include marker analysis
// --------------------------------------------------------------

// ADD THIS HELPER FUNCTION
async function loadRecentMarkersForRegion(regionId, limit = 10) {
  const snap = await db.ref("features").once("value");
  const all = snap.val() || {};

  const markers = Object.entries(all)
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
    .filter(m => m.region === regionId.toLowerCase())
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, limit);

  return markers;
}

// --------------------------------------------------------------
// 3. UPDATE runRegionIntel TO USE MARKERS
// REPLACE your existing runRegionIntel with this version
// --------------------------------------------------------------

async function runRegionIntelEnhanced(regionId) {
  const openai = getOpenAI();

  const snapshot = await loadRegionSnapshot(regionId);
  const rawIntel = await loadRawIntel(regionId);
  const markers = await loadRecentMarkersForRegion(regionId, 20);
  const intelWeights = computeIntelWeights(rawIntel);

  // NEW: Compute geographic analytics
  const densityData = await computeMarkerDensity(regionId, 7);
  const velocityData = await computeFrontLineVelocity(regionId, 14);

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
    const blendInfo = p.blendMode ? ` [${p.blendMode}]` : "";

    return [
      `OSINT #${i + 1} (score ${p.score.toFixed(2)})${blendInfo}:`,
      `  Direction: ${dirLabel}, Strength: ${strength}, Reliability: ${rel}, Impact: ${impact}`,
      `  Summary: ${p.summary || "(no summary)"}`
    ].join("\n");
  }).join("\n\n");

  const packetCount = rawIntel.length;
  const blendMeta = {
    packetCount,
    hasEnoughData: packetCount >= 10,
    markerCount: markers.length,
    density: densityData.intensity,
    velocity: velocityData.velocity
  };

  const systemPrompt = buildRegionSystemPromptEnhanced(
    snapshot,
    intelWeights,
    altaiProbability,
    ragOsintText,
    markers,
    densityData,
    velocityData,
    blendMeta
  );

  const completion = await openai.chat.completions.create({
    model: "gpt-5.1",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Generate the JSON intelligence brief for region: ${regionId}.` }
    ],
    temperature: 0.3
  });

  const raw = completion.choices?.[0]?.message?.content || "{}";
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    logger.error("runRegionIntel JSON parse error:", err, "RAW:", raw);
    parsed = {
      bluf: "Altai AI could not parse a structured brief.",
      riskTier: "MEDIUM",
      confidenceLevel: "low",
      keyEvents: [],
      polymarketInterpretation: [],
      globalOsint: "",
      strategicForecast: "",
      markerInsights: "",
      frontLineAssessment: ""
    };
  }

  const now = Date.now();
  const finalPayload = {
    lastUpdated: now,
    regionId,
    altaiProbability,
    osint: {
      netSignal: intelWeights.netSignal,
      osintConfidence: intelWeights.osintConfidence,
      packetCount,
      markerCount: markers.length
    },
    geographic: {
      density: densityData,
      velocity: velocityData
    },
    blendMeta,
    ...parsed
  };

  await db.ref(`forecasts/${regionId}/regionIntel/latest`).set(finalPayload);
  await db.ref(`forecasts/${regionId}/regionIntel/history/${now}`).set(finalPayload);
  await indexForecast(regionId, now, finalPayload);

  logger.info("Region intel generated with geographic analytics", {
    regionId,
    riskTier: parsed.riskTier,
    confidence: parsed.confidenceLevel,
    markerCount: markers.length,
    density: densityData.intensity,
    velocity: `${velocityData.velocity} km/day ${velocityData.direction}`,
    blendMode: blendMeta.hasEnoughData ? "blended" : "gpt_primary"
  });

  return finalPayload;
}

// Alias for compatibility
const runRegionIntelWithMarkers = runRegionIntelEnhanced;
const runRegionIntel = runRegionIntelEnhanced;

// FIXED VERSION OF generateHybridAssessment
// Replace your entire function with this:

async function generateHybridAssessment(regionId, market, ragData) {
  const openai = getOpenAI();
  const osintCount = ragData.osint?.length || 0;
  const featureCount = ragData.features?.length || 0;
  const totalData = osintCount + featureCount;
  
  // Calculate RAG strength (0-1)
  const ragStrength = Math.min(totalData / 15, 1.0);
  const gptStrength = 1.0 - ragStrength;
  
  // FIX: Add opening parenthesis to logger calls
  console.log(`Assessment for ${regionId}/${market.slug}`);
  console.log(`Data: ${osintCount} OSINT + ${featureCount} features = ${totalData} total`);
  console.log(`Mix: ${(ragStrength * 100).toFixed(0)}% RAG, ${(gptStrength * 100).toFixed(0)}% GPT`);
  
  // Determine assessment mode
  let mode, confidence, prompt;
  if (totalData >= 15) {
    mode = "RAG_DOMINANT";
    confidence = "high";
    prompt = buildFullRAGPrompt(market, ragData, osintCount, featureCount);
    
  } else if (totalData >= 5) {
    mode = "HYBRID";
    confidence = "moderate";
    prompt = buildHybridPrompt(market, ragData, osintCount, featureCount, ragStrength);
    
  } else if (totalData >= 1) {
    mode = "GPT_AUGMENTED";
    confidence = "low";
    prompt = buildGPTAugmentedPrompt(market, ragData, osintCount, featureCount);
    
  } else {
    mode = "GPT_FALLBACK";
    confidence = "very-low";
    prompt = buildGPTFallbackPrompt(market);
  }
  
  console.log(`Mode: ${mode}, Confidence: ${confidence}`);
  
  try {
    // Call GPT
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: buildSystemPrompt(mode)
        },
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: mode === "RAG_DOMINANT" ? 0.4 : 0.6,
      max_tokens: 2000
    });
    
    let assessmentText = response.choices[0].message.content.trim();
    assessmentText = assessmentText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    
    // Log the raw response for debugging
    console.log(`Raw GPT response (first 300 chars): ${assessmentText.substring(0, 300)}`);
    
    // Parse the JSON
    const assessment = JSON.parse(assessmentText);

// ADD THIS VALIDATION CODE:
let probability = 50.0;
if (assessment.assessedProbability !== undefined) {
  probability = assessment.assessedProbability;
} else if (assessment.probability !== undefined) {
  probability = assessment.probability;
} else if (assessment.percentage !== undefined) {
  probability = assessment.percentage;
}
probability = parseFloat(String(probability).replace('%', ''));
if (isNaN(probability) || probability < 0 || probability > 100) {
  console.error(`Invalid probability: ${probability}, using 50%`);
  probability = 50.0;
}
assessment.assessedProbability = probability;

console.log(`Assessment complete: ${mode}, ${probability}%`);
    
    // Add metadata
    assessment.lastUpdated = Date.now();
    assessment.region = regionId;
    assessment.marketSlug = market.slug || null;
    assessment.assessmentMode = mode;
    assessment.dataQuality = {
      osintPackets: osintCount,
      intelligenceFeatures: featureCount,
      totalDataPoints: totalData,
      ragStrength: ragStrength,
      gptStrength: gptStrength,
      baseConfidence: confidence
    };
    
    // Override confidence for GPT_FALLBACK mode
    if (mode === "GPT_FALLBACK" && assessment.confidenceLevel !== "very-low") {
      assessment.confidenceLevel = "very-low";
      assessment.confidenceNote = "No intelligence available - general knowledge only";
    }
    
    return assessment;
    
  } catch (error) {
    console.error(`Error in generateHybridAssessment for ${regionId}/${market.slug}:`, error);
    
    // Return a safe default assessment on error
    return {
      assessedProbability: 50.0,
      reasoning: `Error generating assessment: ${error.message}`,
      confidenceLevel: "very-low",
      assessmentMode: mode,
      lastUpdated: Date.now(),
      region: regionId,
      marketSlug: market.slug || null,
      dataQuality: {
        osintPackets: osintCount,
        intelligenceFeatures: featureCount,
        totalDataPoints: totalData,
        ragStrength: ragStrength,
        gptStrength: gptStrength,
        baseConfidence: confidence
      },
      error: true,
      errorMessage: error.message
    };
  }
}

// ============================================================
// COMPLETE INTEGRATION - Hybrid RAG with Features
// ============================================================
// This shows how to use retrieveAllIntelligence + generateHybridAssessment

// This is your main assessment function that gets called
async function runMarketIntel(regionId, marketSlug) {
  try {
    console.log(`Starting assessment: ${regionId}/${marketSlug}`);
    
    const marketSnapshot = await admin.database()
      .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
      .once("value");
    
    const market = marketSnapshot.val();
    
    if (!market) {
      throw new Error(`Market not found: ${regionId}/${marketSlug}`);
    }
    
    // Add slug to market object (it's stored as the key, not in the data)
    market.slug = marketSlug;
    
    // Handle missing question field (defensive coding)
    if (!market.question) {
      console.warn(`Market ${marketSlug} has no question, using slug as fallback`);
      market.question = marketSlug.replace(/-/g, ' ').replace(/\w/g, l => l.toUpperCase()) + '?';
    }
    
    console.log(`Market question: ${market.question}`);
    
    const ragData = await retrieveAllIntelligence(regionId, market.question, {
      osintLimit: 15,
      featureLimit: 15
    });
    
    console.log(`Retrieved: ${ragData.osint.length} OSINT + ${ragData.features.length} features`);
    
    const assessment = await generateHybridAssessment(regionId, market, ragData);
    
    console.log(`Assessment complete: ${assessment.assessmentMode}, ${assessment.assessedProbability}%`);
    
    await saveAssessment(regionId, marketSlug, assessment);
    
    console.log(`Assessment saved: ${regionId}/${marketSlug}`);
    
    return {
      ok: true,
      assessment: assessment
    };
    
  } catch (error) {
    console.error(`runMarketIntel error: ${error.message}`);
    throw error;
  }
}

// Save assessment to forecasts
async function saveAssessment(regionId, marketSlug, assessment) {
  const timestamp = Date.now();
  
  await admin.database()
    .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)  // ← Fixed parenthesis
    .set(assessment);
  
  await admin.database()
    .ref(`forecasts/${regionId}/markets/${marketSlug}/history/${timestamp}`)  // ← Fixed parenthesis
    .set(assessment);
  
  console.log(`Assessment saved: ${regionId}/${marketSlug}`);  // ← Fixed parenthesis
}

// ============================================================
// EXPOSE AS CLOUD FUNCTION
// ============================================================

exports.runMarketIntel = onRequest(
  { 
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 120 
  },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      // Check if admin
      const isAdmin = await admin.database()
        .ref(`admins/${decodedToken.uid}`)
        .once("value")
        .then(snap => snap.val() === true);

      if (!isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const body = req.body || {};
      const regionId = (body.region || "").toLowerCase().trim();
      const marketSlug = (body.marketSlug || "").trim();

      if (!regionId || !marketSlug) {
        return res.status(400).json({ error: "region and marketSlug required" });
      }

      // Run the assessment
      const result = await runMarketIntel(regionId, marketSlug);

      return res.status(200).json(result);

    } catch (err) {
      logger.error("runMarketIntel endpoint error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err),
        stack: err.stack
      });
    }
  }
);

// ============================================================
// ALSO: forceAssessAllMarkets needs to call this
// ============================================================

exports.forceAssessAllMarkets = onRequest(
  { 
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 540 
  },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      // Check if admin
      const isAdmin = await admin.database()
        .ref(`admins/${decodedToken.uid}`)
        .once("value")
        .then(snap => snap.val() === true);

      if (!isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const body = req.body || {};
      const regionId = (body.region || "").toLowerCase().trim();
      const dryRun = body.dryRun !== false;

      if (!regionId) {
        return res.status(400).json({ error: "region required" });
      }

      // Get all markets from forecasts path
      const marketsSnapshot = await admin.database()
        .ref(`forecasts/${regionId}/markets`)
        .once("value");
      
      const markets = [];
      marketsSnapshot.forEach(child => {
        const marketData = child.val();
        markets.push({
          slug: child.key,
          question: marketData.question || 'Unknown question',
          yesPrice: marketData.baselinePolymarket || marketData.yesPrice || 0.5
        });
      });

      logger.info(`Found ${markets.length} markets in ${regionId}`);

      const results = [];
      let assessed = 0;
      let failed = 0;

      for (const market of markets) {
        try {
          if (!dryRun) {
            // Actually assess - calls runMarketIntel (which uses hybrid RAG)
            await runMarketIntel(regionId, market.slug);
            assessed++;
          } else {
            // Dry run - check data availability
            const ragData = await retrieveAllIntelligence(regionId, market.question, {
              osintLimit: 15,
              featureLimit: 15
            });
            
            const totalData = ragData.osint.length + ragData.features.length;
            
            results.push({
              slug: market.slug,
              question: market.question.substring(0, 80),
              osintPackets: ragData.osint.length,
              features: ragData.features.length,
              totalData: totalData,
              dataLevel: totalData === 0 ? "zero" : totalData < 5 ? "minimal" : totalData < 15 ? "moderate" : "excellent"
            });
          }
          
          // Rate limit (1 sec between markets)
          await new Promise(resolve => setTimeout(resolve, 1000));
          
        } catch (err) {
          logger.error(`Failed to assess ${market.slug}: ${err.message}`);
          failed++;
        }
      }

      return res.status(200).json({
        ok: true,
        summary: {
          total: markets.length,
          assessed: assessed,
          failed: failed
        },
        results: dryRun ? results : null
      });

    } catch (err) {
      logger.error("forceAssessAllMarkets error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err),
        stack: err.stack
      });
    }
  }
);

// ============================================================
// HELPER: Load region snapshot (if other functions need it)
// ============================================================

async function loadRegionSnapshot(regionId) {
  const marketsSnapshot = await admin.database()
    .ref(`polymarketMarkets/${regionId}`)
    .once("value");
  
  const markets = [];
  marketsSnapshot.forEach(child => {
    markets.push({
      slug: child.key,
      ...child.val()
    });
  });

  return {
    region: regionId,
    markets: markets
  };
}

// ============================================================
// RETRIEVE ALL INTELLIGENCE
// ============================================================

async function retrieveAllIntelligence(regionId, marketQuestion, options = {}) {
  const osintLimit = options.osintLimit || 15;
  const featureLimit = options.featureLimit || 15;

  logger.info(`Retrieving intelligence for: ${marketQuestion}`);

  // Extract key terms
  const keyTerms = extractKeyTerms(marketQuestion, regionId);
  logger.info(`Key terms: ${keyTerms.join(', ')}`);

  // ========================================
  // 1. RETRIEVE OSINT PACKETS (unchanged)
  // ========================================
  const osintSnapshot = await admin.database()
    .ref(`osint_packets/${regionId}/packets`)
    .orderByChild("timestamp")
    .limitToLast(100)
    .once("value");

  const osintPackets = [];
  if (osintSnapshot.exists()) {
    osintSnapshot.forEach(child => {
      const packet = child.val();
      
      const text = `${packet.headline} ${packet.snippet}`.toLowerCase();
      let relevance = 0;
      
      for (const term of keyTerms) {
        if (text.includes(term.toLowerCase())) {
          relevance += 1;
        }
      }
      
      const quality = (packet.reliability || 0.5) * (packet.strength || 0.5);
      const ageHours = (Date.now() - packet.timestamp) / 1000 / 60 / 60;
      const recency = Math.exp(-ageHours / 168);
      
      const score = (relevance * 2) + quality + recency;
      
      if (relevance > 0) {
        osintPackets.push({
          ...packet,
          _score: score
        });
      }
    });
  }

  osintPackets.sort((a, b) => b._score - a._score);
  const topOsint = osintPackets.slice(0, osintLimit);

  logger.info(`OSINT: ${topOsint.length} relevant packets`);

  // ========================================
  // 2. RETRIEVE FROM INTELLIGENCE CACHE (NEW!)
  // ========================================
  const cachedSnapshot = await admin.database()
    .ref(`intelligence_cache/${regionId}`)
    .once("value");

  const cachedIntel = [];

  if (cachedSnapshot.exists()) {
    cachedSnapshot.forEach(child => {
      const cached = child.val();
      
      let relevance = 0;
      
      // Check title
      const titleText = (cached.title || '').toLowerCase();
      for (const term of keyTerms) {
        if (titleText.includes(term.toLowerCase())) {
          relevance += 3; // Title matches are strong
        }
      }
      
      // Check description
      const descText = (cached.description || '').toLowerCase();
      for (const term of keyTerms) {
        if (descText.includes(term.toLowerCase())) {
          relevance += 2;
        }
      }
      
      // Check keywords
      if (cached.keywords) {
        for (const term of keyTerms) {
          if (cached.keywords.includes(term.toLowerCase())) {
            relevance += 1;
          }
        }
      }
      
      if (relevance > 0) {
        cachedIntel.push({
          ...cached,
          _relevance: relevance,
          _source: 'cache'
        });
      }
    });
  }

  logger.info(`Cached: ${cachedIntel.length} relevant from cache`);

  // ========================================
  // 3. RETRIEVE FROM LIVE FEATURES (current markers)
  // ========================================
  const featuresSnapshot = await admin.database()
    .ref(`features`)
    .once("value");

  const liveFeatures = [];
  
  if (featuresSnapshot.exists()) {
    featuresSnapshot.forEach(child => {
      const featureKey = child.key;
      const feature = child.val();
      
      const featureText = featureKey.toLowerCase().replace(/_/g, ' ');
      
      let relevance = 0;
      
      // Region match
      if (featureText.includes(regionId.toLowerCase())) {
        relevance += 5;
      }
      
      // Key term matches
      for (const term of keyTerms) {
        if (featureText.includes(term.toLowerCase())) {
          relevance += 2;
        }
      }
      
      // Check properties
      if (feature.properties) {
        const propsText = `${feature.properties.title || ''} ${feature.properties.description || ''}`.toLowerCase();
        
        if (propsText.includes(regionId.toLowerCase())) {
          relevance += 3;
        }
        
        for (const term of keyTerms) {
          if (propsText.includes(term.toLowerCase())) {
            relevance += 1;
          }
        }
      }
      
      if (relevance > 0) {
        liveFeatures.push({
          key: featureKey,
          ...feature,
          _relevance: relevance,
          _source: 'live'
        });
      }
    });
  }

  logger.info(`Live: ${liveFeatures.length} relevant from live features`);

  // ========================================
  // 4. COMBINE CACHED + LIVE FEATURES
  // ========================================
  const allFeatures = [...cachedIntel, ...liveFeatures];
  allFeatures.sort((a, b) => b._relevance - a._relevance);
  const topFeatures = allFeatures.slice(0, featureLimit);

  logger.info(`Total features: ${topFeatures.length} (${cachedIntel.length} cached + ${liveFeatures.length} live)`);

  // ========================================
  // 5. FORMAT FOR GPT
  // ========================================
  return {
    osint: topOsint.map(p => ({
      headline: p.headline,
      snippet: p.snippet,
      reliability: p.reliability,
      strength: p.strength,
      direction: p.direction,
      timestamp: p.timestamp,
      impact: p.impact
    })),
    features: topFeatures.map(f => {
      if (f._source === 'cache') {
        // From intelligence cache
        return {
          title: f.title,
          description: f.description || '',
          category: f.category || 'intelligence',
          lat: f.location?.lat,
          lng: f.location?.lng,
          createdAt: f.originalCreatedAt || f.capturedAt,
          source: 'cached_intelligence',
          relevance: f._relevance
        };
      } else {
        // From live features
        return {
          key: f.key,
          displayName: f.key.replace(/_/g, ' '),
          title: f.properties?.title || f.key.replace(/_/g, ' '),
          description: f.properties?.description || '',
          category: f.properties?.category || 'intelligence',
          lat: f.lat,
          lng: f.lng,
          createdAt: f.createdAt || f.properties?.createdAt || Date.now(),
          source: 'live_marker',
          relevance: f._relevance
        };
      }
    })
  };
}

// ============================================================
// KEY TERM EXTRACTION
// ============================================================

function extractKeyTerms(question, regionId) {
  const terms = [regionId]; // Always include region
  
  const words = question.toLowerCase().split(/\s+/);
  
  const geopoliticalTerms = [
    // Regions/Countries
    'russia', 'ukraine', 'china', 'israel', 'gaza', 'iran', 'syria', 'yemen',
    'mali', 'libya', 'sudan', 'korea', 'taiwan', 'venezuela',
    
    // Military terms
    'military', 'forces', 'troops', 'army', 'offensive', 'defense', 'attack',
    'strike', 'engagement', 'sniper', 'fighting', 'combat', 'battle',
    
    // Equipment
    'tank', 'equipment', 'destroyed', 'weapon', 'missile', 'drone', 'aircraft',
    'artillery', 'helicopter', 'vehicle', 'armor',
    
    // Actions
    'deployment', 'withdraw', 'capture', 'control', 'territory', 'advance',
    'retreat', 'seized', 'liberation', 'occupation',
    
    // Infrastructure
    'pipeline', 'blast', 'explosion', 'industrial', 'gas', 'oil', 'energy',
    
    // Diplomatic
    'ceasefire', 'peace', 'negotiations', 'sanctions', 'diplomacy', 'treaty',
    'agreement', 'conflict', 'war'
  ];
  
  for (const word of words) {
    if (geopoliticalTerms.includes(word) && !terms.includes(word)) {
      terms.push(word);
    }
  }
  
  // Extract capitalized words (entities)
  const entities = question.match(/[A-Z][a-z]+/g) || [];
  for (const entity of entities) {
    const lower = entity.toLowerCase();
    if (!terms.includes(lower)) {
      terms.push(lower);
    }
  }
  
  return terms;
}

// ============================================================
// PROMPT BUILDERS
// ============================================================

function buildFullRAGPrompt(market, ragData, osintCount, featureCount) {
  return `You are Altai, an expert geopolitical intelligence analyst with EXCELLENT intelligence coverage.

MODE: RAG_DOMINANT
Intelligence Available: ${osintCount} OSINT packets + ${featureCount} intelligence features = ${osintCount + featureCount} total sources

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

${formatOSINTSection(ragData.osint)}

${formatFeaturesSection(ragData.features)}

INSTRUCTIONS:
✅ Base assessment primarily on the intelligence provided
✅ Cite specific OSINT packets and intelligence features
✅ Use professional analyst terminology (HIGHLY LIKELY, LIKELY, etc.)
✅ High confidence is appropriate given excellent data quality
✅ Cross-reference OSINT with intelligence features when possible

Respond with professional intelligence assessment in JSON format with all required fields.`;
}

function buildHybridPrompt(market, ragData, osintCount, featureCount, ragStrength) {
  return `You are Altai, an expert geopolitical intelligence analyst with MODERATE intelligence coverage.

MODE: HYBRID (${(ragStrength * 100).toFixed(0)}% intelligence-based, ${((1-ragStrength) * 100).toFixed(0)}% analytical judgment)
Intelligence Available: ${osintCount} OSINT packets + ${featureCount} intelligence features = ${osintCount + featureCount} sources

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

${formatOSINTSection(ragData.osint)}

${formatFeaturesSection(ragData.features)}

INSTRUCTIONS:
✅ Prioritize the intelligence provided
✅ Use analytical judgment to fill gaps
✅ Clearly distinguish intelligence-based claims (cite sources) from analytical judgment
✅ Moderate confidence appropriate
✅ Be transparent about data limitations

Respond in JSON format.`;
}

function buildGPTAugmentedPrompt(market, ragData, osintCount, featureCount) {
  return `You are Altai, an expert geopolitical intelligence analyst with SPARSE intelligence coverage.

MODE: GPT_AUGMENTED
Intelligence Available: ${osintCount} OSINT packets + ${featureCount} intelligence features = ${osintCount + featureCount} sources (LIMITED)

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

${formatOSINTSection(ragData.osint)}

${formatFeaturesSection(ragData.features)}

INSTRUCTIONS:
✅ Incorporate the limited intelligence available
✅ Rely primarily on general geopolitical knowledge
✅ Start BLUF with: "NOTE: Limited intelligence available. This assessment relies primarily on general analysis..."
✅ Low confidence appropriate
✅ Include "recommendedIntelligence" field for what to gather

Respond in JSON format.`;
}

function buildGPTFallbackPrompt(market) {
  return `You are Altai, an expert geopolitical intelligence analyst with NO region-specific intelligence.

MODE: GPT_FALLBACK
⚠️ WARNING: Zero intelligence sources available

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

INSTRUCTIONS:
✅ Provide baseline assessment using general geopolitical knowledge only
✅ Start BLUF with: "⚠️ NO INTELLIGENCE AVAILABLE. This assessment is based solely on general knowledge and may be outdated..."
✅ Confidence MUST be VERY LOW
✅ Strongly recommend gathering intelligence
✅ Include comprehensive "recommendedIntelligence" field (5-10 specific topics to research)

Respond in JSON format.`;
}

// ============================================================
// FORMAT HELPERS
// ============================================================

function formatOSINTSection(osintPackets) {
  if (!osintPackets || osintPackets.length === 0) {
    return "NO OSINT PACKETS AVAILABLE";
  }

  return `
OSINT INTELLIGENCE (${osintPackets.length} packets):
${osintPackets.map((p, idx) => `
[OSINT Packet ${idx + 1}]
Headline: ${p.headline}
Snippet: ${p.snippet}
Reliability: ${(p.reliability * 100).toFixed(0)}%
Strength: ${(p.strength * 100).toFixed(0)}%
Direction: ${p.direction || 'neutral'}
Age: ${Math.floor((Date.now() - p.timestamp) / 1000 / 60 / 60)} hours
`).join('\n')}`;
}

function formatFeaturesSection(features) {
  if (!features || features.length === 0) {
    return "NO INTELLIGENCE FEATURES AVAILABLE";
  }

  return `
INTELLIGENCE FEATURES (${features.length} features):
${features.map((f, idx) => `
[Feature ${idx + 1}]
Key: ${f.key}
Title: ${f.title}
Description: ${f.description || 'N/A'}
Category: ${f.category}
Location: ${f.lat ? `${f.lat.toFixed(4)}, ${f.lng.toFixed(4)}` : 'N/A'}
Age: ${Math.floor((Date.now() - f.createdAt) / 1000 / 60 / 60)} hours
`).join('\n')}`;
}

function buildSystemPrompt(mode) {
  const base = "You are Altai, a professional geopolitical intelligence analyst.";
  
  const modeInstructions = {
    "RAG_DOMINANT": "You have excellent intelligence coverage from OSINT packets and intelligence features. Base your assessment primarily on this data. Use professional analyst terminology and cite specific sources.",
    
    "HYBRID": "You have moderate intelligence coverage. Blend available intelligence with general geopolitical knowledge. Distinguish clearly between intelligence-based and analytical claims.",
    
    "GPT_AUGMENTED": "You have sparse intelligence coverage. Use the limited intelligence as signals, but rely primarily on general geopolitical knowledge. Low confidence is appropriate.",
    
    "GPT_FALLBACK": "You have NO region-specific intelligence. Provide baseline assessment using only general knowledge. Very low confidence required. Strongly recommend gathering intelligence before decision-making."
  };

  return `${base} ${modeInstructions[mode]}`;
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
        const snap = await db.ref(`forecasts/${regionId}/markets`).once("value");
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
  const openai = getOpenAI();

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
// OSINT — ASSERTIVE LONG FORM SUMMARIZER + GPT CONFIDENCE BLEND
// ============================================================

// Replace your existing summarizeLongFormIntel with this version

// ============================================================
// ALTAI OSINT INTELLIGENCE ENGINE v2.0
// Enhanced with Confidence Blending + Assertive GPT Assessment
// ============================================================

/*
SYSTEM ARCHITECTURE:

1. OSINT INGESTION (summarizeLongFormIntel)
   - GPT analyzes raw OSINT and makes ASSERTIVE directional calls
   - Outputs: direction (-1/0/+1), strength (0-1), reliability (0-1)
   - Confidence Blending:
     * Cold start (< 10 packets): 100% GPT assessment
     * Warm start (10+ packets): 60% GPT + 40% RAG blend
     * Stores both GPT raw + blended final values for transparency

2. RAG INDEXING
   - Embeds OSINT packets with text-embedding-3-large
   - Stores in intelEmbeddings/{region}/{packetId}
   - Auto-links to relevant markets via cosine similarity

3. MARKET INTELLIGENCE (runMarketIntel)
   - Retrieves relevant OSINT via RAG
   - Computes weighted signal (reliability × strength × recency × impact)
   - Fuses with Polymarket baseline probability
   - GPT generates stance (YES_LEAN/NO_LEAN/NEUTRAL) with confidence
   - Shows blend metadata in output

4. REGION INTELLIGENCE (runRegionIntel)
   - Aggregates all OSINT for region
   - Produces risk assessment (LOW/MEDIUM/HIGH)
   - Includes confidence level based on packet count

5. CONFIDENCE DISPLAY
   - Every output includes blendMode and confidence metrics
   - Frontend can show: "🔄 Blended GPT+RAG" or "🤖 GPT Primary"
   - Transparent about data maturity

TUNING PARAMETERS:
- hasEnoughData threshold: 10 packets (increase over time)
- Blend weights: 60% GPT, 40% RAG (shift toward RAG as data matures)
- Similarity threshold: 0.18 (tune for your embedding model)
- Temperature: 0.3 (lower = more consistent, higher = more creative)
*/

// ============================================================
// OSINT — ASSERTIVE LONG FORM SUMMARIZER + GPT CONFIDENCE BLEND
// ============================================================

// Replace your existing summarizeLongFormIntel with this version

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
      const overrideDir = body.overrideDirection || null;
      const overrideStrength = body.overrideStrength ?? null;
      const overrideRel = body.overrideReliability ?? null;
      const overrideTime = body.overrideRelevance || null;
      const overrideTags = Array.isArray(body.overrideTags) ? body.overrideTags : null;

      // ======== LOAD EXISTING RAG DATA FOR CONFIDENCE BLENDING ========
      const existingPackets = await loadRawIntel(region);
      const packetCount = existingPackets.length;
      const hasEnoughData = packetCount >= 10; // threshold for trusting RAG

      // ======== LOAD AVAILABLE MARKETS FOR THIS REGION ========
      const availableMarkets = await loadMarketQuestions(region);
      const marketListText = availableMarkets.length > 0
        ? availableMarkets.slice(0, 15).map(m => `  - "${m.question}" (slug: ${m.slug})`).join('\n')
        : "  (No markets available for this region yet)";

      // ======== ENHANCED AI SUMMARIZATION WITH ASSERTIVENESS ========
      const openai = getOpenAI();
      
      const systemPrompt = `
You are the Altai Intelligence Engine (AIE) — a senior geopolitical analyst.

Your mission: Analyze OSINT reports and make CONFIDENT, DIRECTIONAL assessments.

CRITICAL RULES:
1. DO NOT hedge or be neutral unless the evidence truly is ambiguous
2. Take a clear stance: escalation (+1), deescalation (-1), or neutral (0)
3. Rate source reliability 1-5 based on:
   - Official government/military sources = 5
   - Verified journalists/ISW/CIT = 4
   - Credible local sources = 3
   - Unverified social media = 2
   - Anonymous/dubious = 1

4. Rate signal strength 1-5 based on:
   - Major military movements/attacks = 5
   - Significant political decisions = 4
   - Medium tactical changes = 3
   - Minor skirmishes/posturing = 2
   - Rumors/unconfirmed = 1

5. Link to ALL relevant Polymarket questions this affects
   - Be liberal: include any market with >20% relevance
   - Most OSINT packets affect MULTIPLE markets
   - Use the exact slugs provided below

6. Extract actionable tags for indexing

Region context: ${region}
${hasEnoughData ? `Note: This region has ${packetCount} existing OSINT packets in the system.` : `Note: This is an early assessment for ${region} (only ${packetCount} packets in system).`}

AVAILABLE POLYMARKET QUESTIONS FOR ${region.toUpperCase()}:
${marketListText}

IMPORTANT: The "linkedMarkets" field should contain an ARRAY of market slugs.
Most intelligence reports affect MULTIPLE prediction markets. For example:
- A territorial advance might affect: will-russia-control-bakhmut, ukraine-recapture-territory, frontline-movement
- Diplomatic talks might affect: ceasefire-by-date, peace-treaty, negotiation-success
- Military equipment might affect: f16-delivery, weapons-shipment, nato-support

Return ONLY valid JSON with this EXACT structure:

{
  "summary": "2-3 sentence executive summary with clear directional stance",
  "fullText": "preserve original text here",
  "sourceName": "extract source name (ISW, Reuters, etc.)",
  "sourceType": "government|media|osint|social|analysis",
  "sourceReliability": 1-5,
  "signalDirection": -1 | 0 | 1,
  "signalStrength": 1-5,
  "impactLevel": "low" | "medium" | "high",
  "linkedMarkets": ["slug-1", "slug-2", "slug-3"],
  "tags": ["2-5 relevant lowercase tags"],
  "analystReasoning": "1-2 sentences explaining your direction/strength assessment",
  "timeRelevance": "short-term" | "medium-term" | "long-term"
}

CRITICAL: linkedMarkets must be an ARRAY with 1-5 market slugs (usually 2-4).
Include ALL markets that this intelligence reasonably affects.

EXAMPLES OF GOOD ASSESSMENTS:

Good ✓ "Russian forces advancing 2km near Bakhmut signals continued pressure. Direction: +1 (escalation), Strength: 4/5"
Bad ✗ "Some activity reported. Direction: 0 (neutral), Strength: 2/5"

Good ✓ "Ceasefire talks scheduled with mediators present. Direction: -1 (deescalation), Strength: 3/5"
Bad ✗ "Diplomatic discussions ongoing. Direction: 0, Strength: 2/5"

Make the call. Be decisive.
`.trim();

      const completion = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: longText }
        ],
        temperature: 0.3 // Lower temp for more consistent assessments
      });

      const raw = completion.choices?.[0]?.message?.content || "{}";

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        logger.error("summarizeLongFormIntel JSON parse error:", raw);
        return res.status(500).json({ error: "LLM JSON parse error", raw });
      }

      // ======== NORMALIZE AI OUTPUT ========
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

      // AI baseline (normalize 1-5 → 0-1)
      const aiReliability = Math.min(1, Math.max(0, toNumberSafe(parsed.sourceReliability, 3) / 5));
      const aiStrength = Math.min(1, Math.max(0, toNumberSafe(parsed.signalStrength, 3) / 5));

      // ======== CONFIDENCE BLENDING LOGIC ========
      let finalReliability = aiReliability;
      let finalStrength = aiStrength;
      let finalDirection = dir;
      let blendMode = "gpt_primary";

      if (hasEnoughData) {
        // We have enough RAG data — blend with existing signal
        const ragWeights = computeIntelWeights(existingPackets);
        
        // Blend formula: 60% GPT, 40% RAG (adjust as you collect more data)
        const gptWeight = 0.6;
        const ragWeight = 0.4;

        finalStrength = (aiStrength * gptWeight) + (ragWeights.totalWeight / 10 * ragWeight);
        finalStrength = Math.min(1, finalStrength);

        // Direction: if RAG has strong signal (>0.3), blend; otherwise trust GPT
        if (Math.abs(ragWeights.netSignal) > 0.3) {
          finalDirection = Math.round((dir * gptWeight) + (ragWeights.netSignal * ragWeight));
          finalDirection = Math.max(-1, Math.min(1, finalDirection));
          blendMode = "blended_gpt_rag";
        } else {
          blendMode = "gpt_with_rag_context";
        }

        logger.info("OSINT Confidence Blend", {
          region,
          packetCount,
          aiReliability,
          aiStrength,
          aiDirection: dir,
          ragNetSignal: ragWeights.netSignal,
          ragTotalWeight: ragWeights.totalWeight,
          finalStrength,
          finalDirection,
          blendMode
        });
      } else {
        // Cold start — trust GPT more
        logger.info("OSINT Cold Start Mode", {
          region,
          packetCount,
          mode: "gpt_primary"
        });
      }

      const packet = {
        region,
        summary: parsed.summary || "",
        fullText: parsed.fullText || longText,
        sourceName: parsed.sourceName || (body.sourceName || "Long Form OSINT"),
        sourceType: parsed.sourceType || "analysis",

        sourceReliability: finalReliability,
        signalDirection: finalDirection,
        signalStrength: finalStrength,

        impactLevel: parsed.impactLevel || "medium",
        linkedMarkets: Array.isArray(parsed.linkedMarkets) ? parsed.linkedMarkets : [],
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        analystNotes: parsed.analystReasoning || parsed.analystNotes || "",
        timeRelevance: parsed.timeRelevance || "medium-term",

        // Metadata for transparency
        blendMode,
        gptAssessment: {
          reliability: aiReliability,
          strength: aiStrength,
          direction: dir
        },

        timestamp: ts
      };

      // ======== APPLY MANUAL OVERRIDES (highest priority) ========
      if (overrideDir) {
        packet.signalDirection =
          overrideDir === "escalation" ? 1 :
          overrideDir === "deescalation" ? -1 : 0;
      }

      if (overrideStrength !== null && overrideStrength !== "") {
        packet.signalStrength = Math.min(1, Math.max(0, toNumberSafe(overrideStrength, packet.signalStrength) / 5));
      }

      if (overrideRel !== null && overrideRel !== "") {
        packet.sourceReliability = Math.min(1, Math.max(0, toNumberSafe(overrideRel, packet.sourceReliability) / 5));
      }

      if (overrideTime) {
        packet.timeRelevance = overrideTime;
      }

      if (overrideTags && overrideTags.length > 0) {
        packet.tags = overrideTags;
      }

      const refPath = `intel/raw/${region}/${ts}`;

      await db.ref(refPath).set(packet);
      await indexOsintPacket(region, ts, packet);

      return res.status(200).json({
        ok: true,
        refPath,
        packet,
        meta: {
          blendMode,
          ragPacketCount: packetCount,
          hasEnoughData
        }
      });

    } catch (err) {
      logger.error("summarizeLongFormIntel error:", err);
      return res.status(500).json({ error: "Internal error", details: String(err) });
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
      llmLinked: existingLinked,
      ragLinked: autoLinked,
      merged: mergedLinked
    });

    // 5) For each affected market (LLM + RAG), run AIE market intel
    for (const slug of mergedLinked) {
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
          .ref(`forecasts/${regionId}/polymarketMarkets/${slug}/osintEffects/${packetId}`)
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

// ============================================================
// BACKFILL EXISTING OSINT PACKETS WITH MULTI-MARKET LINKING
// ============================================================
exports.backfillOsintMarketLinks = onRequest(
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
      const regionId = (body.region || "").toLowerCase().trim();
      const dryRun = body.dryRun !== false; // Default to dry run for safety
      const limit = body.limit || 50; // Process 50 packets at a time

      if (!regionId) {
        return res.status(400).json({ error: "region required" });
      }

      logger.info("backfillOsintMarketLinks started", { regionId, dryRun, limit });

      // Load all OSINT packets for region
      const snap = await db.ref(`intel/raw/${regionId}`).once("value");
      const allPackets = snap.val() || {};
      
      const packetEntries = Object.entries(allPackets)
        .sort((a, b) => (b[1].timestamp || 0) - (a[1].timestamp || 0)) // Newest first
        .slice(0, limit);

      if (!packetEntries.length) {
        return res.status(200).json({
          ok: true,
          message: "No packets found for region",
          regionId,
          processed: 0
        });
      }

      // Load market embeddings once
      const marketsEmb = await loadMarketEmbeddings(regionId);
      if (!marketsEmb.length) {
        return res.status(400).json({
          error: "No market embeddings found for region",
          regionId
        });
      }

      const results = [];
      let processedCount = 0;
      let updatedCount = 0;

      for (const [packetId, packet] of packetEntries) {
        try {
          processedCount++;

          // Get or compute embedding for packet
          let packetEmbedding = null;
          
          try {
            const embSnap = await db.ref(`intelEmbeddings/${regionId}/${packetId}`).once("value");
            const embVal = embSnap.val();
            if (embVal && Array.isArray(embVal.embedding)) {
              packetEmbedding = embVal.embedding;
            }
          } catch (err) {
            logger.warn("backfill: no existing embedding", { regionId, packetId });
          }

          if (!packetEmbedding) {
            const text = [
              packet.summary || "",
              packet.fullText || "",
              (packet.tags || []).join(", "),
              packet.sourceName || ""
            ].join("\n\n").trim();

            if (!text) {
              logger.warn("backfill: empty packet text, skipping", { regionId, packetId });
              continue;
            }

            packetEmbedding = await embedText(text);
            
            // Store embedding
            if (!dryRun) {
              await db.ref(`intelEmbeddings/${regionId}/${packetId}`).set({
                embedding: packetEmbedding,
                timestamp: packet.timestamp || Date.now(),
                refPath: `intel/raw/${regionId}/${packetId}`
              });
            }
          }

          // Compute RAG-based market links
          const reliability = Math.min(1, Math.max(0, packet.sourceReliability || 0.5));
          const strength = Math.min(1, Math.max(0, packet.signalStrength || 0));
          
          const impactResult = computeOsintMarketImpact(packet, marketsEmb, packetEmbedding, {
            similarityThreshold: 0.18,
            maxLinkedMarkets: 5,
            maxImpact: 0.15
          });

          const autoLinked = impactResult.linkedMarkets || [];
          const existingLinked = Array.isArray(packet.linkedMarkets) ? packet.linkedMarkets : [];
          const mergedLinked = Array.from(new Set([...existingLinked, ...autoLinked]));

          // Check if this would actually change anything
          const hasChanges = mergedLinked.length > existingLinked.length;

          results.push({
            packetId,
            timestamp: packet.timestamp,
            summary: (packet.summary || "").substring(0, 100),
            before: existingLinked,
            ragDiscovered: autoLinked,
            after: mergedLinked,
            changed: hasChanges
          });

          if (hasChanges && !dryRun) {
            // Update linkedMarkets
            await db.ref(`intel/raw/${regionId}/${packetId}/linkedMarkets`).set(mergedLinked);
            
            // Run market intel for newly linked markets
            const newMarkets = mergedLinked.filter(m => !existingLinked.includes(m));
            for (const slug of newMarkets) {
              try {
                logger.info("backfill: running market intel", { regionId, slug, packetId });
                await runMarketIntel(regionId, slug);
                
                // Store micro effect
                const micro = {
                  packetId,
                  timestamp: packet.timestamp || Date.now(),
                  summary: packet.summary || "",
                  sourceName: packet.sourceName || "",
                  signalDirection: packet.signalDirection || 0,
                  signalStrength: packet.signalStrength,
                  sourceReliability: packet.sourceReliability,
                  similarity: impactResult.impacts?.[slug]?.similarity ?? null,
                  weight: impactResult.impacts?.[slug]?.weight ?? null,
                  backfilled: true
                };

                await db.ref(`forecasts/${regionId}/polymarketMarkets/${slug}/osintEffects/${packetId}`).set(micro);
              } catch (err) {
                logger.error("backfill: runMarketIntel failed", { regionId, slug, packetId, error: String(err) });
              }
            }
            
            updatedCount++;
          }

        } catch (err) {
          logger.error("backfill: packet processing error", { regionId, packetId, error: String(err) });
          results.push({
            packetId,
            error: String(err)
          });
        }
      }

      return res.status(200).json({
        ok: true,
        regionId,
        dryRun,
        processed: processedCount,
        updated: updatedCount,
        results: results.slice(0, 20), // First 20 for preview
        summary: {
          totalPackets: packetEntries.length,
          packetsWithChanges: results.filter(r => r.changed).length,
          averageLinksAdded: results
            .filter(r => r.changed)
            .reduce((sum, r) => sum + (r.after.length - r.before.length), 0) / 
            Math.max(1, results.filter(r => r.changed).length)
        }
      });

    } catch (err) {
      logger.error("backfillOsintMarketLinks error:", err);
      return res.status(500).json({ error: "Internal error", details: String(err) });
    }
  }
);

exports.generateOsintTags = onRequest(
  { secrets: ["OPENAI_API_KEY"] },
  async (req, res) => {

    const { summary = "", fullText = "", region = "" } = req.body || {};

    try {
      const openai = getOpenAI();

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

exports.getRegionAnalytics = onRequest(
  { cors: true, secrets: [] },
  async (req, res) => {
    try {
      const regionId = (req.query.region || "").toLowerCase();
      if (!regionId || !REGIONS.includes(regionId)) {
        return res.status(400).json({ error: "Invalid region" });
      }

      const density = await computeMarkerDensity(regionId, 7);
      const velocity = await computeFrontLineVelocity(regionId, 14);

      return res.json({
        ok: true,
        regionId,
        density,
        velocity,
        timestamp: Date.now()
      });
    } catch (err) {
      logger.error("getRegionAnalytics error:", err);
      return res.status(500).json({ error: "Failed to compute analytics" });
    }
  }
);

// ============================================================
// BACKFILL MARKER REGIONS (One-time migration)
// Run this to fix existing markers that have no region assigned
// ============================================================
exports.backfillMarkerRegions = onRequest(
  { 
    cors: true, 
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 540,
    memory: "1GiB"
  },
  async (req, res) => {
    // CORS headers
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, GET, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Optional: require admin auth
      // const user = await requireAdminUser(req);
      // if (!user) return res.status(401).json({ error: "Unauthorized" });

      const snap = await db.ref("features").once("value");
      const features = snap.val() || {};
      
      let updated = 0;
      let skipped = 0;
      let indexed = 0;
      let failed = 0;
      const details = [];
      
      const total = Object.keys(features).length;
      logger.info("backfillMarkerRegions: starting", { total });

      for (const [featureId, feature] of Object.entries(features)) {
        const props = feature.properties || {};
        const coords = feature.geometry?.coordinates || [null, null];
        const [lng, lat] = coords;
        
        // Skip if already has valid region
        if (props.region && REGIONS.includes(props.region.toLowerCase())) {
          skipped++;
          continue;
        }
        
        // Try coordinate-based classification
        let region = classifyRegionByCoordinates(lat, lng);
        
        // Fallback to content-based classification
        if (!region) {
          const title = props.title || "";
          const desc = props.description || "";
          region = classifyRegionFallback(`${title} ${desc}`);
        }
        
        if (region && REGIONS.includes(region)) {
          try {
            // Update feature with region
            await db.ref(`features/${featureId}/properties/region`).set(region);
            updated++;
            
            details.push({
              featureId,
              region,
              method: lat && lng ? "coordinates" : "content",
              title: props.title || "(untitled)"
            });
            
            // Index for RAG
            try {
              await indexFeature(featureId, {
                ...feature,
                properties: { ...props, region }
              });
              indexed++;
            } catch (err) {
              logger.error("backfillMarkerRegions: indexing error", { featureId, error: String(err) });
            }
            
          } catch (err) {
            logger.error("backfillMarkerRegions: update error", { featureId, error: String(err) });
            failed++;
          }
        } else {
          // Could not determine region
          details.push({
            featureId,
            region: null,
            method: "unknown",
            title: props.title || "(untitled)",
            lat,
            lng
          });
        }
      }

      logger.info("backfillMarkerRegions: completed", {
        total,
        updated,
        skipped,
        indexed,
        failed
      });

      return res.json({
        ok: true,
        total,
        updated,
        skipped,
        indexed,
        failed,
        details: details.slice(0, 50) // Limit response size
      });
      
    } catch (err) {
      logger.error("backfillMarkerRegions error:", err);
      return res.status(500).json({ error: String(err) });
    }
  }
);

// ============================================================
// REINDEX ALL FEATURES FOR RAG (Utility endpoint)
// ============================================================
exports.reindexAllFeatures = onRequest(
  { 
    cors: true, 
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 540,
    memory: "1GiB"
  },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, GET, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      const user = await requireAdminUser(req);
      if (!user) return res.status(401).json({ error: "Unauthorized" });

      const snap = await db.ref("features").once("value");
      const features = snap.val() || {};
      
      let indexed = 0;
      let skipped = 0;
      let failed = 0;
      
      for (const [featureId, feature] of Object.entries(features)) {
        const props = feature.properties || {};
        const region = (props.region || "").toLowerCase();
        
        // Only index features that have a valid region
        if (!region || !REGIONS.includes(region)) {
          skipped++;
          continue;
        }
        
        try {
          await indexFeature(featureId, feature);
          indexed++;
        } catch (err) {
          logger.error("reindexAllFeatures: indexing error", { featureId, error: String(err) });
          failed++;
        }
        
        // Small delay to avoid rate limits
        if (indexed % 10 === 0) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      return res.json({
        ok: true,
        total: Object.keys(features).length,
        indexed,
        skipped,
        failed
      });
      
    } catch (err) {
      logger.error("reindexAllFeatures error:", err);
      return res.status(500).json({ error: String(err) });
    }
  }
);

// ============================================================
// OSINT ANALYSIS FUNCTIONS - For Unified OSINT Form
// ============================================================

// ============================================================
// 1. ANALYZE SINGLE URL (Quick Mode)
// ============================================================
exports.analyzeOsintUrl = onRequest(
  { secrets: ["OPENAI_API_KEY"], timeoutSeconds: 60 },
  async (req, res) => {
    // CORS headers
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      const body = req.body || {};
      const url = (body.url || "").trim();

      if (!url) {
        return res.status(400).json({ error: "url required" });
      }

      logger.info(`analyzeOsintUrl: ${url} by ${decodedToken.uid}`);

      // Fetch page content
      let pageContent = "";
      try {
        const fetchResponse = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)'
          },
          timeout: 10000
        });
        
        if (!fetchResponse.ok) {
          throw new Error(`HTTP ${fetchResponse.status}`);
        }
        
        const html = await fetchResponse.text();
        
        // Basic HTML to text (remove tags)
        pageContent = html
          .replace(/<script[^>]*>.*?<\/script>/gis, '')
          .replace(/<style[^>]*>.*?<\/style>/gis, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .substring(0, 5000); // Limit to 5000 chars
        
      } catch (fetchErr) {
        logger.warn(`Failed to fetch URL: ${fetchErr.message}`);
        pageContent = `Unable to fetch content from ${url}. Please provide manual summary.`;
      }

      // Analyze with GPT
      const openai = getOpenAI();

      const analysisPrompt = `
You are analyzing a news article or report for OSINT intelligence gathering.

URL: ${url}
Content excerpt: ${pageContent}

Extract the following information:

1. HEADLINE: Main headline or title (concise)
2. SNIPPET: 2-3 sentence summary of key intelligence
3. RELIABILITY: 0.4-0.9 (assess source credibility)
   - 0.9 = Major news outlet, official source
   - 0.7 = Reputable independent source
   - 0.5 = Unknown or unverified source
   - 0.4 = Dubious or low-quality source
4. STRENGTH: 0.4-0.9 (assess evidence quality)
   - 0.9 = Multiple sources, hard evidence
   - 0.7 = Single source, verifiable claims
   - 0.5 = Claims without strong evidence
   - 0.4 = Speculation or rumor
5. IMPACT: high/medium/low (strategic significance)
6. DIRECTION: escalation/de-escalation/neutral

Return ONLY valid JSON:
{
  "headline": "...",
  "snippet": "...",
  "reliability": 0.7,
  "strength": 0.6,
  "impact": "medium",
  "direction": "escalation"
}
`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are an OSINT analyst extracting intelligence from sources." },
          { role: "user", content: analysisPrompt }
        ],
        temperature: 0.3
      });

      const raw = completion.choices?.[0]?.message?.content || "{}";
      let analysis;
      
      try {
        // Strip markdown if present
        const jsonStr = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
        analysis = JSON.parse(jsonStr);
      } catch (err) {
        logger.error("analyzeOsintUrl JSON parse error:", err);
        return res.status(500).json({ 
          error: "Failed to parse analysis",
          raw: raw
        });
      }

      return res.status(200).json({
        ok: true,
        ...analysis,
        url: url
      });

    } catch (err) {
      logger.error("analyzeOsintUrl error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err) 
      });
    }
  }
);

// ============================================================
// 2. EXTRACT MULTIPLE PACKETS FROM LONG TEXT (Long-form Mode)
// ============================================================
exports.extractLongformOsint = onRequest(
  { secrets: ["OPENAI_API_KEY"], timeoutSeconds: 120 },
  async (req, res) => {
    // CORS headers
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      const body = req.body || {};
      const text = (body.text || "").trim();
      const sourceUrl = body.sourceUrl || "manual-entry";

      if (!text) {
        return res.status(400).json({ error: "text required" });
      }

      if (text.length < 500) {
        return res.status(400).json({ 
          error: "Text too short for long-form extraction. Use Quick URL mode for short articles." 
        });
      }

      logger.info(`extractLongformOsint: ${text.length} chars by ${decodedToken.uid}`);

      // Extract with GPT
      const openai = getOpenAI();

      const extractionPrompt = `
You are an OSINT analyst extracting multiple intelligence packets from a long-form article or report.

SOURCE: ${sourceUrl}
FULL TEXT:
${text.substring(0, 15000)} ${text.length > 15000 ? '...[truncated]' : ''}

Your task: Extract 5-10 distinct OSINT packets from this content.

Each packet should represent a discrete piece of intelligence about:
- Military movements or deployments
- Political developments or decisions
- Territorial changes or control
- Casualties or losses
- Equipment or supplies
- Strategic intentions or plans
- Key events or incidents

For each packet, provide:
1. HEADLINE: Brief descriptor (5-10 words)
2. SNIPPET: 2-3 sentence summary
3. RELIABILITY: 0.4-0.9 (source quality)
4. STRENGTH: 0.4-0.9 (evidence quality)
5. IMPACT: high/medium/low
6. DIRECTION: escalation/de-escalation/neutral

IMPORTANT:
- Extract DISTINCT packets (no overlap)
- Focus on actionable intelligence
- Skip background/context unless significant
- Prioritize recent/specific information
- Aim for 5-10 packets (quality over quantity)

Return ONLY valid JSON array:
{
  "packets": [
    {
      "headline": "...",
      "snippet": "...",
      "reliability": 0.7,
      "strength": 0.6,
      "impact": "medium",
      "direction": "escalation"
    },
    ...
  ]
}
`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4o", // Use GPT-4o for better extraction quality
        messages: [
          { role: "system", content: "You are an expert OSINT analyst extracting structured intelligence from reports." },
          { role: "user", content: extractionPrompt }
        ],
        temperature: 0.3
      });

      const raw = completion.choices?.[0]?.message?.content || "{}";
      let extraction;
      
      try {
        // Strip markdown if present
        const jsonStr = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
        extraction = JSON.parse(jsonStr);
      } catch (err) {
        logger.error("extractLongformOsint JSON parse error:", err);
        return res.status(500).json({ 
          error: "Failed to parse extraction",
          raw: raw
        });
      }

      if (!extraction.packets || !Array.isArray(extraction.packets)) {
        return res.status(500).json({ 
          error: "Invalid extraction format - expected packets array" 
        });
      }

      logger.info(`Extracted ${extraction.packets.length} packets from long-form text`);

      return res.status(200).json({
        ok: true,
        packets: extraction.packets,
        sourceUrl: sourceUrl
      });

    } catch (err) {
      logger.error("extractLongformOsint error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err) 
      });
    }
  }
);

// ============================================================
// ASSESSMENT EDITOR - Simplified (No Dependencies)
// ============================================================

exports.getAssessmentForEdit = onRequest(
  { timeoutSeconds: 30 },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      // Check if admin
      const isAdmin = await admin.database()
        .ref(`admins/${decodedToken.uid}`)
        .once("value")
        .then(snap => snap.val() === true);

      if (!isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const body = req.body || {};
      const regionId = (body.region || "").toLowerCase().trim();
      const marketSlug = (body.marketSlug || "").trim();

      if (!regionId || !marketSlug) {
        return res.status(400).json({ error: "region and marketSlug required" });
      }

      logger.info(`getAssessmentForEdit: ${regionId}/${marketSlug}`);

      // Load assessment
      const assessmentSnap = await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .once("value");
      const assessment = assessmentSnap.val();

      if (!assessment) {
        return res.status(404).json({ error: "No assessment found for this market" });
      }

      // Load market data from forecasts path
      const marketSnap = await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .once("value");
      const market = marketSnap.val();

      if (!market) {
        return res.status(404).json({ error: "Market not found" });
      }

      // Load OSINT packets (simple version)
      const osintSnap = await admin.database()
        .ref(`osint_packets/${regionId}/packets`)
        .orderByChild("timestamp")
        .limitToLast(10)
        .once("value");
      
      const osintPackets = [];
      if (osintSnap.exists()) {
        osintSnap.forEach(child => {
          const packet = child.val();
          osintPackets.push({
            headline: packet.headline,
            snippet: packet.snippet,
            reliability: packet.reliability,
            strength: packet.strength,
            direction: packet.direction,
            timestamp: packet.timestamp
          });
        });
      }

      // Load map markers (simple version)
      const markersSnap = await admin.database()
        .ref(`map_features/${regionId}`)
        .limitToLast(10)
        .once("value");
      
      const markers = [];
      if (markersSnap.exists()) {
        markersSnap.forEach(child => {
          const marker = child.val();
          if (marker.properties) {
            markers.push({
              title: marker.properties.title,
              description: marker.properties.description || "",
              lat: marker.lat,
              lng: marker.lng
            });
          }
        });
      }

      return res.status(200).json({
        ok: true,
        assessment: assessment,
        market: market,
        osintPackets: osintPackets,
        markers: markers
      });

    } catch (err) {
      logger.error("getAssessmentForEdit error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err),
        stack: err.stack 
      });
    }
  }
);

// ============================================================
// UPDATE ASSESSMENT MANUALLY
// ============================================================
exports.updateAssessmentManual = onRequest(
  { timeoutSeconds: 60 },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      // Check if admin
      const isAdmin = await admin.database()
        .ref(`admins/${decodedToken.uid}`)
        .once("value")
        .then(snap => snap.val() === true);

      if (!isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const body = req.body || {};
      const regionId = (body.region || "").toLowerCase().trim();
      const marketSlug = (body.marketSlug || "").trim();
      const updates = body.updates || {};

      if (!regionId || !marketSlug) {
        return res.status(400).json({ error: "region and marketSlug required" });
      }

      if (!updates || Object.keys(updates).length === 0) {
        return res.status(400).json({ error: "updates required" });
      }

      logger.info(`updateAssessmentManual: ${regionId}/${marketSlug} by ${decodedToken.email}`);

      // Load current assessment
      const currentSnap = await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .once("value");
      const current = currentSnap.val();

      if (!current) {
        return res.status(404).json({ error: "No assessment found for this market" });
      }

      // Build updated assessment
      const timestamp = Date.now();
      const updated = {
        ...current,
        ...updates,
        lastUpdated: timestamp,
        manuallyEdited: true,
        editedBy: decodedToken.uid,
        editedByEmail: decodedToken.email,
        editedAt: new Date().toISOString(),
        previousVersion: {
          bluf: current.bluf || null,
          assessedProbability: current.assessedProbability || null,
          stance: current.stance || null,
          confidenceLevel: current.confidenceLevel || null,
          drivers: current.drivers || [],
          risks: current.risks || [],
          editedAt: current.editedAt || current.lastUpdated || null
        }
      };

      // If probability changed, recalculate stance
      if (updates.assessedProbability !== undefined) {
        const assessedPercent = updates.assessedProbability; // Already 0-100 format
        
        if (assessedPercent >= 60) {
          updated.stance = "YES_LEAN";
          if (assessedPercent >= 80) updated.likelihoodTerm = "HIGHLY LIKELY";
          else if (assessedPercent >= 70) updated.likelihoodTerm = "LIKELY";
          else updated.likelihoodTerm = "MODERATELY LIKELY";
        } else if (assessedPercent <= 40) {
          updated.stance = "NO_LEAN";
          if (assessedPercent <= 20) updated.likelihoodTerm = "HIGHLY UNLIKELY";
          else if (assessedPercent <= 30) updated.likelihoodTerm = "UNLIKELY";
          else updated.likelihoodTerm = "MODERATELY UNLIKELY";
        } else {
          updated.stance = "NEUTRAL";
          updated.likelihoodTerm = "EVEN CHANCE";
        }

        // Update probabilityShift - compare to baseline if available
        if (current.baselinePolymarket !== undefined) {
          const shift = updates.assessedProbability - current.baselinePolymarket;
          updated.probabilityShift = `Manually adjusted to ${updates.assessedProbability.toFixed(1)}% (${shift > 0 ? '+' : ''}${shift.toFixed(1)}% from Polymarket baseline)`;
        }
      }

      // Update latest
      await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .set(updated);

      // Add to history
      await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/history/${timestamp}`)
        .set(updated);

      // Log the edit
      await admin.database()
        .ref(`admin_logs/assessment_edits/${timestamp}`)
        .set({
          region: regionId,
          marketSlug: marketSlug,
          editedBy: decodedToken.uid,
          editedByEmail: decodedToken.email,
          timestamp: timestamp,
          changes: Object.keys(updates),
          previousValues: {
            bluf: current.bluf || null,
            assessedProbability: current.assessedProbability || null,
            stance: current.stance || null
          }
        });

      logger.info(`Assessment manually updated: ${regionId}/${marketSlug}`);

      return res.status(200).json({
        ok: true,
        updated: updated,
        message: "Assessment updated successfully"
      });

    } catch (err) {
      logger.error("updateAssessmentManual error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err),
        stack: err.stack
      });
    }
  }
);

// ============================================================
// PROPER RAG-ONLY ASSESSMENT - Geopolitical Focus
// ============================================================

async function generateGeopoliticalAssessment(regionId, market, ragData) {
  // CRITICAL: Only proceed if we have RAG data
  const osintCount = ragData.osint?.length || 0;
  const markerCount = ragData.features?.length || 0;
  const totalData = osintCount + markerCount;

  if (totalData === 0) {
    logger.warn(`No RAG data for ${market.slug} - cannot assess`);
    return {
      error: "Insufficient intelligence",
      message: "No OSINT or geospatial data available for this market. Please ingest relevant intelligence before attempting assessment.",
      bluf: "Unable to assess - no intelligence packets or geospatial markers available for analysis.",
      altaiProbability: market.yesPrice || 0.5, // Default to Polymarket baseline
      stance: "NEUTRAL",
      confidenceLevel: "very-low",
      dataAvailable: {
        osint: 0,
        markers: 0,
        total: 0
      }
    };
  }

  // Build RAG context from ONLY geopolitical intelligence
  const osintContext = ragData.osint.map((packet, idx) => {
    return `
[OSINT Packet ${idx + 1}]
Source Reliability: ${(packet.sourceReliability * 100).toFixed(0)}%
Signal Strength: ${(packet.signalStrength * 100).toFixed(0)}%
Direction: ${packet.signalDirection > 0 ? 'Escalation' : packet.signalDirection < 0 ? 'De-escalation' : 'Neutral'}
Age: ${Math.floor((Date.now() - packet.timestamp) / 1000 / 60 / 60)} hours old

Intelligence Summary:
${packet.summary}
    `.trim();
  }).join('\n\n');

  const markerContext = ragData.features.map((feature, idx) => {
    return `
[Geospatial Marker ${idx + 1}]
Type: ${feature.category || 'Unknown'}
Location: ${feature.lat.toFixed(4)}, ${feature.lng.toFixed(4)}
Age: ${Math.floor((Date.now() - feature.createdAt) / 1000 / 60 / 60)} hours old

Description:
${feature.title}
${feature.description || ''}
    `.trim();
  }).join('\n\n');

  // GEOPOLITICAL ANALYST PROMPT - RAG ONLY
  const prompt = `You are Altai, an expert geopolitical intelligence analyst. You ONLY assess based on concrete intelligence data provided - you do NOT use general knowledge or assumptions.

CRITICAL INSTRUCTIONS:
1. Base assessment EXCLUSIVELY on the intelligence packets and geospatial markers provided below
2. DO NOT reference any information not present in the RAG data
3. If the data is insufficient for high confidence, state that clearly
4. Weight recent intelligence more heavily than older data
5. Consider source reliability and signal strength when evaluating packets
6. Use intelligence analyst likelihood terms (HIGHLY LIKELY, LIKELY, EVEN CHANCE, etc.)

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE:
Current market price: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%
This represents crowd wisdom - your assessment should either confirm or challenge this based on intelligence.

AVAILABLE INTELLIGENCE:
Total OSINT Packets: ${osintCount}
Total Geospatial Markers: ${markerCount}

${osintCount > 0 ? `
OSINT INTELLIGENCE:
${osintContext}
` : ''}

${markerCount > 0 ? `
GEOSPATIAL MARKERS:
${markerContext}
` : ''}

DATA QUALITY ASSESSMENT:
${totalData >= 15 ? 'GOOD - Sufficient intelligence for confident assessment' : 
  totalData >= 5 ? 'MODERATE - Limited intelligence, moderate confidence possible' :
  'SPARSE - Very limited intelligence, low confidence only'}

YOUR TASK:
Analyze ONLY the intelligence provided above. Generate a professional intelligence assessment.

RESPOND WITH ONLY THIS JSON:
{
  "bluf": "150-200 word bottom-line-up-front intelligence assessment. Start with likelihood term and probability. Reference specific intelligence packets. Example: 'Altai assesses it is LIKELY (70%) that... Based on OSINT packet 2 showing... and geospatial markers indicating...'",
  
  "assessedProbability": 0-100, // Number from 0-100 representing percentage
  
  "stance": "YES_LEAN/NO_LEAN/NEUTRAL",
  
  "confidenceLevel": "very-low/low/moderate/high/very-high (based on data quality and clarity of signals)",
  
  "likelihoodTerm": "HIGHLY LIKELY/LIKELY/MODERATELY LIKELY/EVEN CHANCE/MODERATELY UNLIKELY/UNLIKELY/HIGHLY UNLIKELY",
  
  "drivers": [
    "Key factor 1 (cite specific OSINT packet or marker)",
    "Key factor 2 (cite specific OSINT packet or marker)",
    "Key factor 3 (cite specific OSINT packet or marker)"
  ],
  
  "risks": [
    "Risk to assessment 1 (what could change this?)",
    "Risk to assessment 2",
    "Risk to assessment 3"
  ],
  
  "probabilityShift": "Brief explanation of how your assessment differs from Polymarket baseline (${((market.yesPrice || 0.5) * 100).toFixed(1)}%) and why, based on intelligence",
  
  "dataQuality": {
    "osintPackets": ${osintCount},
    "geospatialMarkers": ${markerCount},
    "assessmentBasis": "Describe the strength of available intelligence - is it direct evidence, circumstantial, or speculative?"
  },
  
  "intelligenceCitations": [
    "OSINT packet numbers and markers referenced in this assessment"
  ],
  
  "analystNotes": "Any caveats, gaps in intelligence, or areas where more data is needed. Be honest about limitations."
}

REMEMBER: 
- Only use the intelligence provided
- Cite specific packets/markers
- Be honest about data limitations
- Do not hallucinate information not in the RAG data`;

  // Call GPT with geopolitical focus
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: "You are Altai, a professional geopolitical intelligence analyst. You only assess based on concrete intelligence data provided, never general knowledge. You use professional intelligence analyst terminology and maintain appropriate epistemic humility based on data quality."
      },
      {
        role: "user",
        content: prompt
      }
    ],
    temperature: 0.4, // Slightly creative but grounded
    max_tokens: 2000
  });

  let assessmentText = response.choices[0].message.content.trim();
  assessmentText = assessmentText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
  
  const assessment = JSON.parse(assessmentText);

  // Add metadata
  assessment.lastUpdated = Date.now();
  assessment.region = regionId;
  assessment.marketSlug = market.slug || null;
  assessment.ragDataUsed = {
    osintPackets: osintCount,
    geospatialMarkers: markerCount,
    totalDataPoints: totalData
  };

  return assessment;
}

// ============================================================
// IMPROVED RAG RETRIEVAL - Geopolitical Focus
// ============================================================

async function retrieveGeopoliticalIntel(regionId, marketQuestion, options = {}) {
  const osintLimit = options.osintLimit || 15;
  const featureLimit = options.featureLimit || 10;
  const recencyWeight = options.recencyWeight || 0.7; // Weight recent data more

  // Extract key terms from question for better retrieval
  const keyTerms = extractGeopoliticalKeyTerms(marketQuestion);

  logger.info(`Retrieving geopolitical intel for: ${marketQuestion}`);
  logger.info(`Key terms: ${keyTerms.join(', ')}`);

  // Retrieve OSINT packets
  const osintSnapshot = await admin.database()
    .ref(`osint_packets/${regionId}/packets`)
    .orderByChild("timestamp")
    .limitToLast(100) // Get more, then filter
    .once("value");

  const osintPackets = [];
  if (osintSnapshot.exists()) {
    osintSnapshot.forEach(child => {
      const packet = child.val();
      
      // Calculate relevance score
      let relevanceScore = 0;
      const text = `${packet.headline} ${packet.snippet}`.toLowerCase();
      
      // Check for key term matches
      for (const term of keyTerms) {
        if (text.includes(term.toLowerCase())) {
          relevanceScore += 1;
        }
      }
      
      // Weight by reliability and strength
      const qualityScore = (packet.reliability || 0.5) * (packet.strength || 0.5);
      
      // Weight by recency (exponential decay)
      const ageHours = (Date.now() - packet.timestamp) / 1000 / 60 / 60;
      const recencyScore = Math.exp(-ageHours / 168); // Half-life of 1 week
      
      // Combined score
      const totalScore = (relevanceScore * 2) + (qualityScore * 1) + (recencyScore * recencyWeight);
      
      if (relevanceScore > 0) { // Only include if relevant
        osintPackets.push({
          ...packet,
          _relevanceScore: totalScore,
          _ageHours: ageHours
        });
      }
    });
  }

  // Sort by relevance score and take top N
  osintPackets.sort((a, b) => b._relevanceScore - a._relevanceScore);
  const topOsint = osintPackets.slice(0, osintLimit);

  logger.info(`Retrieved ${topOsint.length} relevant OSINT packets (from ${osintPackets.length} candidates)`);

  // Retrieve geospatial markers
  const markersSnapshot = await admin.database()
    .ref(`map_features/${regionId}`)
    .limitToLast(50)
    .once("value");

  const markers = [];
  if (markersSnapshot.exists()) {
    markersSnapshot.forEach(child => {
      const marker = child.val();
      if (marker.properties) {
        // Simple relevance check
        const markerText = `${marker.properties.title} ${marker.properties.description || ''}`.toLowerCase();
        let markerRelevance = 0;
        for (const term of keyTerms) {
          if (markerText.includes(term.toLowerCase())) {
            markerRelevance += 1;
          }
        }
        
        if (markerRelevance > 0) {
          markers.push({
            ...marker,
            _relevanceScore: markerRelevance
          });
        }
      }
    });
  }

  markers.sort((a, b) => b._relevanceScore - a._relevanceScore);
  const topMarkers = markers.slice(0, featureLimit);

  logger.info(`Retrieved ${topMarkers.length} relevant markers (from ${markers.length} candidates)`);

  return {
    osint: topOsint.map(p => ({
      summary: `${p.headline}\n\n${p.snippet}`,
      sourceReliability: p.reliability,
      signalStrength: p.strength,
      signalDirection: p.direction === 'escalation' ? 1 : p.direction === 'de-escalation' ? -1 : 0,
      timestamp: p.timestamp,
      impact: p.impact
    })),
    features: topMarkers.map(m => ({
      title: m.properties.title,
      description: m.properties.description || '',
      category: m.properties.category || 'unknown',
      lat: m.lat,
      lng: m.lng,
      createdAt: m.createdAt || Date.now()
    }))
  };
}

// Helper: Extract key terms from market question
function extractGeopoliticalKeyTerms(question) {
  const terms = [];
  
  // Entity extraction (simple version - could use NLP)
  const words = question.toLowerCase().split(/\s+/);
  
  // Common geopolitical entities and terms
  const geopoliticalTerms = [
    'russia', 'ukraine', 'china', 'israel', 'gaza', 'iran', 'syria',
    'military', 'forces', 'troops', 'offensive', 'defense', 'attack',
    'ceasefire', 'peace', 'negotiations', 'deployment', 'withdraw',
    'capture', 'control', 'territory', 'advance', 'retreat',
    'missile', 'drone', 'aircraft', 'tank', 'artillery',
    'sanctions', 'diplomacy', 'treaty', 'agreement', 'conflict'
  ];
  
  for (const word of words) {
    if (geopoliticalTerms.includes(word)) {
      terms.push(word);
    }
  }
  
  // Also extract capitalized words (likely entities)
  const matches = question.match(/[A-Z][a-z]+/g) || [];
  terms.push(...matches);
  
  return [...new Set(terms)]; // Remove duplicates
}

// ============================================================
// GUIDED RE-ASSESSMENT - Human-in-the-Loop AI Improvement
// ============================================================

exports.guidedReassessment = onRequest(
  { 
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 120 
  },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      // Check if admin
      const isAdmin = await admin.database()
        .ref(`admins/${decodedToken.uid}`)
        .once("value")
        .then(snap => snap.val() === true);

      if (!isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const body = req.body || {};
      const regionId = (body.region || "").toLowerCase().trim();
      const marketSlug = (body.marketSlug || "").trim();
      const feedback = body.feedback || "";
      const guidance = body.guidance || "";

      if (!regionId || !marketSlug) {
        return res.status(400).json({ error: "region and marketSlug required" });
      }

      if (!feedback && !guidance) {
        return res.status(400).json({ error: "feedback or guidance required" });
      }

      logger.info(`guidedReassessment: ${regionId}/${marketSlug} by ${decodedToken.email}`);
      logger.info(`Feedback: ${feedback.substring(0, 100)}...`);

      // Load current assessment
      const currentSnap = await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .once("value");
      const currentAssessment = currentSnap.val();

      if (!currentAssessment) {
        return res.status(404).json({ error: "No assessment found" });
      }

      // Load market from forecasts path
      const marketSnap = await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .once("value");
      const market = marketSnap.val();

      if (!market) {
        return res.status(404).json({ error: "Market not found" });
      }

      // Step 1: Ask GPT what additional information to fetch
      const searchPlanPrompt = `You are an intelligence analyst assistant. An analyst has provided feedback on an assessment and needs you to identify what additional information to gather.

MARKET QUESTION: ${market.question}

CURRENT ASSESSMENT:
${currentAssessment.bluf}
Probability: ${currentAssessment.assessedProbability.toFixed(1)}%
Stance: ${currentAssessment.stance}

ANALYST FEEDBACK:
${feedback}

${guidance ? `SPECIFIC GUIDANCE:\n${guidance}\n` : ''}

Based on this feedback, what 3-5 specific pieces of information should we search for to improve the assessment?

Respond with a JSON array of search queries:
[
  {
    "query": "specific search query",
    "rationale": "why this information is needed"
  },
  ...
]

RESPOND WITH ONLY THE JSON ARRAY.`;

      const searchPlanResponse = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: searchPlanPrompt }],
        temperature: 0.3,
        max_tokens: 1000
      });

      let searchPlanText = searchPlanResponse.choices[0].message.content.trim();
      searchPlanText = searchPlanText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      const searchPlan = JSON.parse(searchPlanText);

      logger.info(`Search plan generated: ${searchPlan.length} queries`);

      // Step 2: Gather additional information
      // Try to fetch from OSINT database first
      const additionalContext = [];

      for (const item of searchPlan) {
        // Search OSINT packets
        const osintSnap = await admin.database()
          .ref(`osint_packets/${regionId}/packets`)
          .orderByChild("timestamp")
          .limitToLast(50)
          .once("value");

        if (osintSnap.exists()) {
          osintSnap.forEach(child => {
            const packet = child.val();
            const relevance = 
              packet.headline.toLowerCase().includes(item.query.toLowerCase()) ||
              packet.snippet.toLowerCase().includes(item.query.toLowerCase());

            if (relevance) {
              additionalContext.push({
                source: "OSINT Database",
                query: item.query,
                headline: packet.headline,
                snippet: packet.snippet,
                reliability: packet.reliability,
                strength: packet.strength,
                direction: packet.direction
              });
            }
          });
        }
      }

      logger.info(`Found ${additionalContext.length} relevant OSINT packets`);

      // Step 3: Generate improved assessment with feedback incorporated
      const reassessmentPrompt = `You are Altai, an advanced intelligence analysis AI. An expert analyst has reviewed your previous assessment and provided critical feedback. Use this feedback and additional information to generate an IMPROVED assessment.

MARKET QUESTION: ${market.question}

YOUR PREVIOUS ASSESSMENT:
BLUF: ${currentAssessment.bluf}
Probability: ${currentAssessment.assessedProbability.toFixed(1)}%
Stance: ${currentAssessment.stance}
Confidence: ${currentAssessment.confidenceLevel}
Drivers: ${JSON.stringify(currentAssessment.drivers || [])}
Risks: ${JSON.stringify(currentAssessment.risks || [])}

EXPERT ANALYST FEEDBACK:
${feedback}

${guidance ? `SPECIFIC GUIDANCE:\n${guidance}\n` : ''}

ADDITIONAL INFORMATION GATHERED:
${additionalContext.map(ctx => 
  `- [${ctx.source}] ${ctx.headline}: ${ctx.snippet}`
).join('\n')}

${additionalContext.length === 0 ? 'Note: No new information found in databases. Rely on general knowledge and the analyst\'s guidance.' : ''}

INSTRUCTIONS:
1. Carefully consider the analyst's feedback - they are an expert
2. Incorporate the additional information gathered
3. If the analyst says you're wrong, adjust your assessment accordingly
4. If specific guidance is provided, follow it closely
5. Generate a NEW assessment that addresses the feedback
6. Be more accurate this time!

CRITICAL: Address the feedback directly in your BLUF. If the analyst says you missed something, acknowledge and incorporate it.

Respond with ONLY a JSON object:
{
  "bluf": "150-200 word bottom-line-up-front (MUST address analyst feedback)",
  "assessedProbability": 0-100, // Number from 0-100 representing percentage
  "stance": "YES_LEAN/NO_LEAN/NEUTRAL",
  "confidenceLevel": "very-low/low/moderate/high/very-high",
  "likelihoodTerm": "HIGHLY LIKELY/LIKELY/MODERATELY LIKELY/EVEN CHANCE/MODERATELY UNLIKELY/UNLIKELY/HIGHLY UNLIKELY",
  "drivers": ["key factor 1", "key factor 2", "key factor 3"],
  "risks": ["risk 1", "risk 2", "risk 3"],
  "probabilityShift": "Explanation of change from previous assessment",
  "feedbackIncorporated": "How you incorporated the analyst's feedback (100 words)"
}`;

      const reassessmentResponse = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: reassessmentPrompt }],
        temperature: 0.4,
        max_tokens: 2000
      });

      let reassessmentText = reassessmentResponse.choices[0].message.content.trim();
      reassessmentText = reassessmentText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      const newAssessment = JSON.parse(reassessmentText);

      logger.info(`New assessment generated: ${newAssessment.assessedProbability.toFixed(1)}%`);

      // Return the comparison
      return res.status(200).json({
        ok: true,
        previousAssessment: {
          bluf: currentAssessment.bluf,
          probability: currentAssessment.assessedProbability,
          stance: currentAssessment.stance,
          confidence: currentAssessment.confidenceLevel
        },
        newAssessment: newAssessment,
        searchPlan: searchPlan,
        additionalContext: additionalContext,
        message: "New assessment generated based on your feedback. Review and decide whether to apply it."
      });

    } catch (err) {
      logger.error("guidedReassessment error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err),
        stack: err.stack
      });
    }
  }
);

// ============================================================
// APPLY GUIDED REASSESSMENT
// ============================================================
exports.applyGuidedReassessment = onRequest(
  { timeoutSeconds: 30 },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      let decodedToken;
      try {
        decodedToken = await admin.auth().verifyIdToken(token);
      } catch (err) {
        return res.status(401).json({ error: "Invalid token" });
      }

      // Check if admin
      const isAdmin = await admin.database()
        .ref(`admins/${decodedToken.uid}`)
        .once("value")
        .then(snap => snap.val() === true);

      if (!isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const body = req.body || {};
      const regionId = (body.region || "").toLowerCase().trim();
      const marketSlug = (body.marketSlug || "").trim();
      const newAssessment = body.newAssessment || {};
      const feedback = body.feedback || "";

      if (!regionId || !marketSlug || !newAssessment) {
        return res.status(400).json({ error: "region, marketSlug, and newAssessment required" });
      }

      logger.info(`applyGuidedReassessment: ${regionId}/${marketSlug} by ${decodedToken.email}`);

      // Load current for history
      const currentSnap = await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .once("value");
      const current = currentSnap.val();

      // Build updated assessment
      const timestamp = Date.now();
      const updated = {
        ...newAssessment,
        lastUpdated: timestamp,
        guidedReassessment: true,
        guidedBy: decodedToken.uid,
        guidedByEmail: decodedToken.email,
        guidedAt: new Date().toISOString(),
        analystFeedback: feedback,
        previousVersion: current ? {
          bluf: current.bluf || null,
          assessedProbability: current.assessedProbability || null,
          stance: current.stance || null,
          confidenceLevel: current.confidenceLevel || null,
          lastUpdated: current.lastUpdated || null
        } : null
      };

      // Save to latest
      await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/latest`)
        .set(updated);

      // Save to history
      await admin.database()
        .ref(`forecasts/${regionId}/markets/${marketSlug}/history/${timestamp}`)
        .set(updated);

      // Log the guided reassessment
      await admin.database()
        .ref(`admin_logs/guided_reassessments/${timestamp}`)
        .set({
          region: regionId,
          marketSlug: marketSlug,
          guidedBy: decodedToken.uid,
          guidedByEmail: decodedToken.email,
          timestamp: timestamp,
          feedback: feedback.substring(0, 500),
          probabilityChange: {
            from: current ? current.assessedProbability : null,
            to: newAssessment.assessedProbability
          }
        });

      logger.info(`Guided reassessment applied: ${regionId}/${marketSlug}`);

      return res.status(200).json({
        ok: true,
        updated: updated,
        message: "Guided reassessment applied successfully"
      });

    } catch (err) {
      logger.error("applyGuidedReassessment error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err),
        stack: err.stack
      });
    }
  }
);

exports.cacheExpiringMarkerIntelligence = onSchedule(
  {
    schedule: "0 3 * * *", // 3 AM daily
    timeZone: "UTC",
    retryCount: 1
  },
  async (event) => {
    logger.info("Starting intelligence cache job...");

    const regions = [
      "ukraine", "gaza", "israel", "syria", "yemen", "iran",
      "turkey", "china", "south_korea", "india_pakistan",
      "venezuela", "thailand_cambodia", "sudan", "myanmar",
      "mali", "middle_east"
    ];

    let totalCached = 0;
    let totalSkipped = 0;

    for (const region of regions) {
      try {
        const result = await cacheMarkerIntelligenceForRegion(region);
        totalCached += result.cached;
        totalSkipped += result.skipped;
      } catch (err) {
        logger.error(`Failed to cache ${region}:`, err);
      }
    }

    logger.info(`Intelligence cache complete: ${totalCached} cached, ${totalSkipped} skipped`);
    return { ok: true, cached: totalCached, skipped: totalSkipped };
  }
);

// ============================================================
// CACHE MARKER INTELLIGENCE FOR ONE REGION
// ============================================================

async function cacheMarkerIntelligenceForRegion(region) {
  logger.info(`Caching intelligence for ${region}...`);

  // Get all features from /features
  const featuresSnapshot = await admin.database()
    .ref(`features`)
    .once("value");

  if (!featuresSnapshot.exists()) {
    return { cached: 0, skipped: 0 };
  }

  const now = Date.now();
  const sevenDaysAgo = now - (7 * 24 * 60 * 60 * 1000);
  const sixDaysAgo = now - (6 * 24 * 60 * 60 * 1000);

  let cached = 0;
  let skipped = 0;

  const cachePromises = [];

  featuresSnapshot.forEach(child => {
    const featureKey = child.key;
    const feature = child.val();

    // Skip if already cached
    if (feature.cachedToIntelligence) {
      skipped++;
      return;
    }

    // Get creation date
    const createdAt = feature.createdAt || feature.properties?.createdAt || now;
    const ageMs = now - createdAt;
    const ageDays = ageMs / (24 * 60 * 60 * 1000);

    // Cache markers that are 6-7 days old (about to expire)
    // This gives us 1 day buffer before they're deleted
    if (ageDays >= 6 && ageDays < 8) {
      // Check if relevant to this region
      const featureText = featureKey.toLowerCase();
      const regionLower = region.toLowerCase().replace(/_/g, ' ');
      
      if (featureText.includes(regionLower) || 
          (feature.properties?.region === region)) {
        
        cachePromises.push(
          cacheMarkerAsIntelligence(region, featureKey, feature)
            .then(() => cached++)
            .catch(err => {
              logger.error(`Failed to cache ${featureKey}:`, err);
              skipped++;
            })
        );
      } else {
        skipped++;
      }
    } else {
      skipped++;
    }
  });

  await Promise.all(cachePromises);

  logger.info(`${region}: Cached ${cached}, skipped ${skipped}`);
  return { cached, skipped };
}

// ============================================================
// CACHE INDIVIDUAL MARKER AS INTELLIGENCE
// ============================================================

async function cacheMarkerAsIntelligence(region, featureKey, feature) {
  const now = Date.now();
  
  // Extract text content only (no images/videos)
  const cachedIntel = {
    // Core text content
    title: feature.properties?.title || featureKey.replace(/_/g, ' '),
    description: feature.properties?.description || '',
    category: feature.properties?.category || 'intelligence',
    
    // Location (useful for RAG)
    location: {
      lat: feature.lat || null,
      lng: feature.lng || null
    },
    
    // Metadata
    sourceMarkerKey: featureKey,
    capturedAt: now,
    originalCreatedAt: feature.createdAt || feature.properties?.createdAt || now,
    region: region,
    
    // Keywords for better retrieval
    keywords: extractKeywords(featureKey, feature),
    
    // Never expires
    expiresAt: null,
    
    // For audit
    cacheReason: "marker_expiration_scheduled"
  };

  // Generate cache ID
  const cacheId = `${now}_${featureKey}`;

  // Save to intelligence cache
  await admin.database()
    .ref(`intelligence_cache/${region}/${cacheId}`)
    .set(cachedIntel);

  // Mark original feature as cached (so we don't cache it again)
  await admin.database()
    .ref(`features/${featureKey}/cachedToIntelligence`)
    .set({
      cacheId: cacheId,
      cachedAt: now,
      region: region
    });

  logger.info(`Cached: ${featureKey} → intelligence_cache/${region}/${cacheId}`);
  
  return cacheId;
}

// ============================================================
// EXTRACT KEYWORDS FROM MARKER
// ============================================================

function extractKeywords(featureKey, feature) {
  const keywords = new Set();

  // From feature key
  const keyWords = featureKey.toLowerCase().split('_');
  keyWords.forEach(word => {
    if (word.length > 3) { // Skip short words
      keywords.add(word);
    }
  });

  // From title
  if (feature.properties?.title) {
    const titleWords = feature.properties.title.toLowerCase().split(/\s+/);
    titleWords.forEach(word => {
      if (word.length > 3) {
        keywords.add(word);
      }
    });
  }

  // From description
  if (feature.properties?.description) {
    const descWords = feature.properties.description.toLowerCase().split(/\s+/);
    descWords.forEach(word => {
      if (word.length > 3) {
        keywords.add(word);
      }
    });
  }

  // Add category
  if (feature.properties?.category) {
    keywords.add(feature.properties.category.toLowerCase());
  }

  return Array.from(keywords);
}

// ============================================================
// MANUAL TRIGGER (for testing or one-off runs)
// ============================================================

exports.cacheMarkerIntelligenceNow = onRequest(
  { timeoutSeconds: 300 },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "https://altainewsrad.io");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }

    try {
      // Auth check
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace(/^Bearer\s+/i, "");
      
      if (!token) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const decodedToken = await admin.auth().verifyIdToken(token);
      const isAdmin = await admin.database()
        .ref(`admins/${decodedToken.uid}`)
        .once("value")
        .then(snap => snap.val() === true);

      if (!isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const body = req.body || {};
      const region = body.region; // Optional: cache specific region

      let results = {};

      if (region) {
        // Cache specific region
        results[region] = await cacheMarkerIntelligenceForRegion(region);
      } else {
        // Cache all regions
        const regions = [
          "ukraine", "gaza", "israel", "syria", "yemen", "iran",
          "turkey", "china", "south_korea", "india_pakistan",
          "venezuela", "thailand_cambodia", "sudan", "myanmar",
          "mali", "middle_east"
        ];

        for (const r of regions) {
          try {
            results[r] = await cacheMarkerIntelligenceForRegion(r);
          } catch (err) {
            results[r] = { error: err.message };
          }
        }
      }

      return res.status(200).json({
        ok: true,
        results: results
      });

    } catch (err) {
      logger.error("cacheMarkerIntelligenceNow error:", err);
      return res.status(500).json({ 
        error: "Internal error", 
        details: String(err) 
      });
    }
  }
);