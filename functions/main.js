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

// NOTE: REMOVED - const { handleCors } = require('./cors');

// ============================================================
// LAZY LOADING - Prevents deployment timeout
// All heavy dependencies are loaded on first use, not at module load
// ============================================================

const admin = require("firebase-admin");
const timestamps = require('./timestamps.js');
const stripe = require('stripe');

// Initialize admin immediately (required for auth to work)
// This is fast - it's the database/openai/cheerio that are slow
if (!admin.apps.length) {
  admin.initializeApp({
    databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com"
  });
}

// Re-export health functions from separate file (to reduce memory usage)
const healthFunctions = require('./health');
exports.getSystemHealth = healthFunctions.getSystemHealth;
exports.getPipelineAudit = healthFunctions.getPipelineAudit;
exports.recordHeartbeat = healthFunctions.recordHeartbeat;

// OpenTimestamps - blockchain verification
const functions = require("firebase-functions");
const timestampFunctions = timestamps.createTimestampFunctions(functions, admin);

// Lazy database initialization (still helps with cold starts)
let _db = null;
function getDb() {
  if (!_db) {
    _db = admin.database();
  }
  return _db;
}

// For backwards compatibility - create a proxy that lazy-loads
const db = new Proxy({}, {
  get: (target, prop) => {
    return getDb()[prop].bind(getDb());
  }
});

// Lazy load heavy NPM packages
let _OpenAI = null;
function getOpenAIClass() {
  if (!_OpenAI) {
    _OpenAI = require('openai');
  }
  return _OpenAI;
}

let _axios = null;
function getAxios() {
  if (!_axios) {
    _axios = require('axios');
  }
  return _axios;
}

// Make axios available as a proxy for backwards compatibility
const axios = new Proxy(function(){}, {
  get: (target, prop) => {
    const realAxios = getAxios();
    const value = realAxios[prop];
    return typeof value === 'function' ? value.bind(realAxios) : value;
  },
  apply: (target, thisArg, args) => {
    return getAxios().apply(thisArg, args);
  }
});

let _cheerio = null;
function getCheerio() {
  if (!_cheerio) {
    _cheerio = require('cheerio');
  }
  return _cheerio;
}

// Make cheerio available as a proxy
const cheerio = new Proxy({}, {
  get: (target, prop) => {
    const real = getCheerio();
    const value = real[prop];
    return typeof value === 'function' ? value.bind(real) : value;
  }
});

// Lazy load indicator library
let _INDICATOR_LIBRARY = null;
let _MARKET_INDICATOR_TEMPLATES = null;

function getIndicatorLibrary() {
  if (!_INDICATOR_LIBRARY) {
    const lib = require('./indicator-library');
    _INDICATOR_LIBRARY = lib.INDICATOR_LIBRARY;
    _MARKET_INDICATOR_TEMPLATES = lib.MARKET_INDICATOR_TEMPLATES;
  }
  return { INDICATOR_LIBRARY: _INDICATOR_LIBRARY, MARKET_INDICATOR_TEMPLATES: _MARKET_INDICATOR_TEMPLATES };
}

// Create proxies for backwards compatibility
const INDICATOR_LIBRARY = new Proxy({}, {
  get: (target, prop) => getIndicatorLibrary().INDICATOR_LIBRARY[prop],
  ownKeys: () => Object.keys(getIndicatorLibrary().INDICATOR_LIBRARY),
  getOwnPropertyDescriptor: (target, prop) => ({
    enumerable: true,
    configurable: true,
    value: getIndicatorLibrary().INDICATOR_LIBRARY[prop]
  })
});

const MARKET_INDICATOR_TEMPLATES = new Proxy({}, {
  get: (target, prop) => getIndicatorLibrary().MARKET_INDICATOR_TEMPLATES[prop],
  ownKeys: () => Object.keys(getIndicatorLibrary().MARKET_INDICATOR_TEMPLATES),
  getOwnPropertyDescriptor: (target, prop) => ({
    enumerable: true,
    configurable: true,
    value: getIndicatorLibrary().MARKET_INDICATOR_TEMPLATES[prop]
  })
});

// Helper function to get OpenAI client
function getOpenAI() {
  if (!global._openaiClient) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not set');
    }
    const OpenAI = getOpenAIClass();
    global._openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }
  return global._openaiClient;
}

// ============================================================
// OPENAI RATE LIMITING
// ============================================================

const openaiUsage = {
  requestCount: 0,
  tokenCount: 0,
  lastReset: Date.now(),
  errors: []
};

function checkOpenAIRateLimit() {
  const now = Date.now();
  
  // Reset every minute
  if (now - openaiUsage.lastReset > 60000) {
    openaiUsage.requestCount = 0;
    openaiUsage.tokenCount = 0;
    openaiUsage.lastReset = now;
    openaiUsage.errors = [];
  }
  
  if (openaiUsage.requestCount >= CONFIG.MAX_REQUESTS_PER_MINUTE) {
    throw new Error(`OpenAI rate limit: ${CONFIG.MAX_REQUESTS_PER_MINUTE} requests/minute exceeded`);
  }
}

/**
 * Safe wrapper for OpenAI chat completions with rate limiting
 */
async function safeChatCompletion(messages, options = {}) {
  checkOpenAIRateLimit();
  
  const openai = getOpenAI();
  
  // Enforce max tokens
  const maxTokens = Math.min(
    options.max_tokens || CONFIG.MAX_OPENAI_TOKENS_PER_REQUEST,
    CONFIG.MAX_OPENAI_TOKENS_PER_REQUEST
  );
  
  // Estimate input tokens (rough: ~4 chars per token)
  const inputText = messages.map(m => m.content || '').join(' ');
  const estimatedInputTokens = Math.ceil(inputText.length / 4);
  
  if (estimatedInputTokens > 8000) {
    throw new Error(`Input too long: ~${estimatedInputTokens} tokens (max 8000)`);
  }
  
  openaiUsage.requestCount++;
  
  const response = await openai.chat.completions.create({
    model: options.model || "gpt-4o-mini",
    messages,
    temperature: options.temperature ?? 0.3,
    max_tokens: maxTokens
  });
  
  // Track usage
  if (response.usage) {
    openaiUsage.tokenCount += response.usage.total_tokens || 0;
  }
  
  return response;
}

/**
 * Safe wrapper for OpenAI embeddings with rate limiting
 */
async function safeEmbedding(text, model = "text-embedding-3-small") {
  checkOpenAIRateLimit();
  
  const openai = getOpenAI();
  
  // Truncate text to prevent huge embedding requests
  const truncatedText = text.substring(0, 8000);
  
  openaiUsage.requestCount++;
  
  const response = await openai.embeddings.create({
    model,
    input: truncatedText
  });
  
  return response.data[0].embedding;
}

const runtimeOpts = {
  timeoutSeconds: 540,
  memory: '1GB'
};

// ============================================================
// SECURITY CONFIGURATION
// ============================================================

const CONFIG = {
  // Security limits
  MAX_QUERY_RESULTS: 500,
  MAX_EMBEDDING_SEARCH: 100,
  MAX_OPENAI_TOKENS_PER_REQUEST: 4000,
  MAX_REQUESTS_PER_MINUTE: 60,
  
  // Image proxy allowlist (SSRF protection)
  ALLOWED_IMAGE_DOMAINS: [
    'storage.googleapis.com',
    'firebasestorage.googleapis.com',
    'i.imgur.com',
    'pbs.twimg.com',
    'cdn.discordapp.com',
    'media.discordapp.net',
    'upload.wikimedia.org',
    'polymarket.com',
    'polymarket-upload.s3.us-east-2.amazonaws.com'
  ],
  
  // Blocked URL patterns (SSRF protection)
  BLOCKED_URL_PATTERNS: [
    /^file:/i,
    /^ftp:/i,
    /^gopher:/i,
    /localhost/i,
    /127\.\d+\.\d+\.\d+/,
    /\[::1\]/,
    /169\.254\.\d+\.\d+/,  // AWS/GCP metadata
    /10\.\d+\.\d+\.\d+/,   // Private networks
    /172\.(1[6-9]|2\d|3[01])\.\d+\.\d+/,
    /192\.168\.\d+\.\d+/,
    /metadata\.google/i,
    /metadata\.aws/i
  ]
};

// ============================================================
// CORS HELPER FUNCTION - SECURE VERSION
// ============================================================

const ALLOWED_ORIGINS = new Set([
  "https://altainewsrad.io",
  "https://www.altainewsrad.io",
  "https://anrtestmap.web.app",
  "https://anrtestmap.firebaseapp.com"
]);

const DEV_ORIGINS = new Set([
  "http://localhost:8000",
  "http://localhost:3000",
  "http://localhost:5000",
  "http://127.0.0.1:8000",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5000"
]);

/**
 * Sets CORS headers for credentialed requests (strict origin checking)
 */
function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  
  // Check production origins
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
  } 
  // Check dev origins only in non-production
  else if (origin && process.env.NODE_ENV !== 'production' && DEV_ORIGINS.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
  }
  // No origin match - don't set CORS headers (request will fail if credentials sent)
  
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept');
  res.set('Access-Control-Max-Age', '86400');
}

/**
 * Sets CORS headers for public endpoints (no credentials)
 */
function setCorsHeadersPublic(req, res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
}

// ============================================================
// ADMIN SECURITY - Database-only lookup
// Admin users are stored at /admins/{uid} with { email: "..." }
// ============================================================

// Cache admin list for 5 minutes to reduce DB reads
let _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
const ADMIN_CACHE_TTL = 5 * 60 * 1000;

async function getAdminData() {
  const now = Date.now();
  
  // Return cached if fresh
  if (_adminCache.emails.size > 0 && (now - _adminCache.lastFetch) < ADMIN_CACHE_TTL) {
    return _adminCache;
  }
  
  try {
    // Fetch from database
    const snap = await getDb().ref('admins').once('value');
    const admins = snap.val() || {};
    
    const emails = new Set();
    const uids = new Set();
    
    // Add all admin entries
    for (const [uid, data] of Object.entries(admins)) {
      uids.add(uid);
      if (data && data.email) {
        emails.add(data.email.toLowerCase().trim());
      }
      // Also support simple boolean format: admins/{uid}: true
      if (data === true) {
        uids.add(uid);
      }
    }
    
    _adminCache = { emails, uids, lastFetch: now };
    logger.info(`Admin cache refreshed: ${emails.size} emails, ${uids.size} UIDs`);
    return _adminCache;
    
  } catch (err) {
    logger.error("Failed to fetch admin list:", err);
    // Return empty - will deny all if DB is down (fail secure)
    return { emails: new Set(), uids: new Set() };
  }
}

// Helper to check if a UID is admin
async function isAdminUid(uid) {
  const { uids } = await getAdminData();
  return uids.has(uid);
}

// Helper to check if an email is admin
async function isAdminEmail(email) {
  if (!email) return false;
  const { emails } = await getAdminData();
  return emails.has(email.toLowerCase().trim());
}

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

// ============================================================
// REGION ALIASES – Allow cross-region intelligence retrieval
// ============================================================

/**
 * Maps primary region to related regions for intelligence retrieval
 * Example: When assessing Iran markets, also check middle_east for relevant data
 */
const REGION_ALIASES = {
  // Iran-related
  'iran': ['iran', 'middle_east'],
  'middle_east': ['middle_east', 'iran', 'israel', 'gaza', 'yemen', 'syria'],
  
  // Israel/Palestine
  'israel': ['israel', 'gaza', 'middle_east'],
  'gaza': ['gaza', 'israel', 'middle_east'],
  
  // Korea
  'south_korea': ['south_korea', 'korea'],
  'north_korea': ['north_korea', 'korea', 'south_korea'],
  'korea': ['korea', 'south_korea', 'north_korea'],
  
  // Ukraine/Russia
  'ukraine': ['ukraine', 'russia_ukraine'],
  'russia': ['russia', 'russia_ukraine'],
  'russia_ukraine': ['russia_ukraine', 'ukraine', 'russia'],
  
  // India/Pakistan
  'india_pakistan': ['india_pakistan', 'india', 'pakistan'],
  'india': ['india', 'india_pakistan'],
  'pakistan': ['pakistan', 'india_pakistan'],
  
  // Middle East conflicts
  'yemen': ['yemen', 'middle_east'],
  'syria': ['syria', 'middle_east'],
  
  // Southeast Asia
  'thailand_cambodia': ['thailand_cambodia', 'thailand', 'cambodia']
};

/**
 * Get all regions to check for a given primary region
 */
function getRelatedRegions(primaryRegion) {
  const normalized = primaryRegion.toLowerCase();
  return REGION_ALIASES[normalized] || [normalized];
}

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
    const uid = decoded.uid;
    
    // Check admin claim first (most reliable, set via Admin SDK)
    if (decoded.admin === true) {
      return decoded;
    }
    
    // Check if UID is in admins database
    if (await isAdminUid(uid)) {
      return decoded;
    }
    
    // Check if email is in admins database
    if (await isAdminEmail(email)) {
      return decoded;
    }

    logger.warn("requireAdminUser: unauthorized user:", email || uid);
    return null;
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
// ============================================================
// SSRF PROTECTION FOR IMAGE PROXY
// ============================================================

function isUrlSafe(urlString) {
  try {
    const parsed = new URL(urlString);
    
    // Only allow http/https
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { safe: false, reason: 'Invalid protocol' };
    }
    
    // Check blocked patterns (SSRF protection)
    for (const pattern of CONFIG.BLOCKED_URL_PATTERNS) {
      if (pattern.test(urlString)) {
        return { safe: false, reason: 'Blocked URL pattern' };
      }
    }
    
    // Check domain allowlist
    const hostname = parsed.hostname.toLowerCase();
    const isAllowed = CONFIG.ALLOWED_IMAGE_DOMAINS.some(domain => 
      hostname === domain || hostname.endsWith('.' + domain)
    );
    
    if (!isAllowed) {
      return { safe: false, reason: `Domain not allowed: ${hostname}` };
    }
    
    return { safe: true };
  } catch (e) {
    return { safe: false, reason: 'Invalid URL' };
  }
}

exports.imageProxy = onRequest(async (req, res) => {
  // Use public CORS for image proxy (no credentials needed)
  setCorsHeadersPublic(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const url =
      (req.query.url && String(req.query.url)) ||
      (req.body && req.body.url && String(req.body.url));

    if (!url) {
      res.status(400).json({ error: "Missing 'url' parameter." });
      return;
    }

    // SSRF Protection: Validate URL
    const urlCheck = isUrlSafe(url);
    if (!urlCheck.safe) {
      logger.warn(`imageProxy blocked: ${urlCheck.reason} - ${url}`);
      res.status(403).json({ error: urlCheck.reason });
      return;
    }

    logger.info("Proxying image:", url);

    // Add timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SignalNoiseBot/1.0'
        }
      });
      clearTimeout(timeout);
      
      if (!response.ok) {
        logger.error(`Image fetch failed: ${response.status} ${response.statusText}`);
        res.status(response.status).json({ error: `Failed: ${response.statusText}` });
        return;
      }

      // Validate content type
      const ct = response.headers.get("content-type") || "";
      if (!ct.startsWith("image/")) {
        res.status(400).json({ error: "URL does not return an image" });
        return;
      }

      res.set("Content-Type", ct);
      res.set("Cache-Control", "public, max-age=3600");
      res.set("X-Content-Type-Options", "nosniff");

      const buffer = Buffer.from(await response.arrayBuffer());
      
      // Size limit: 10MB
      if (buffer.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: "Image too large" });
        return;
      }
      
      res.status(200).send(buffer);
      
    } catch (fetchErr) {
      clearTimeout(timeout);
      if (fetchErr.name === 'AbortError') {
        res.status(504).json({ error: "Upstream timeout" });
      } else {
        throw fetchErr;
      }
    }
    
  } catch (err) {
    logger.error("imageProxy error:", err);
    res.status(500).json({ error: "Internal Server Error" });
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

// ============================================================
// EXTRACT INDICATORS FROM OSINT TEXT
// ============================================================

async function extractIndicatorsFromOSINT(text, region, source, openai) {
  // Build list of indicator types for the prompt
  const indicatorTypes = Object.entries(INDICATOR_LIBRARY).map(([type, info]) => 
    `- ${type}: ${info.description} (${info.direction}, ${info.baseWeight > 0 ? '+' : ''}${(info.baseWeight * 100).toFixed(0)}%)`
  ).join('\n');

  const prompt = `You are an intelligence analyst. Extract military and diplomatic indicators from this OSINT report.

AVAILABLE INDICATOR TYPES:
${indicatorTypes}

OSINT REPORT (${source}):
"""
${text.substring(0, 4000)}
"""

INSTRUCTIONS:
1. Identify specific events/facts that match indicator types
2. For each indicator found, extract the specific evidence
3. Assign relevance to prediction markets if obvious (e.g., "Russia offensive" → offensive markets)
4. Be conservative - only extract clear, specific indicators with evidence

Respond with JSON array:
[
  {
    "type": "<indicator_type from list above>",
    "details": "<specific evidence from the text - be precise>",
    "confidence": "<high|medium|low>",
    "relevantMarkets": ["<market keywords this affects>"],
    "location": "<geographic location if mentioned>"
  }
]

If no clear indicators found, return empty array: []
Respond ONLY with valid JSON array, no other text.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini", // Use mini for cost efficiency on high-volume extraction
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: 2000
    });

    const responseText = response.choices[0].message.content.trim();
    
    // Parse JSON
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      logger.warn('No indicators extracted from OSINT');
      return [];
    }
    
    const indicators = JSON.parse(jsonMatch[0]);
    
    // Validate and enrich with library data
    const validIndicators = indicators
      .filter(ind => INDICATOR_LIBRARY[ind.type]) // Only known types
      .map(ind => {
        const libEntry = INDICATOR_LIBRARY[ind.type];
        return {
          type: ind.type,
          category: libEntry.category,
          direction: libEntry.direction,
          weight: libEntry.baseWeight,
          details: ind.details,
          confidence: ind.confidence || 'medium',
          relevantMarkets: ind.relevantMarkets || [],
          location: ind.location || null,
          source: source,
          extractedAt: Date.now(),
          autoExtracted: true
        };
      });
    
    logger.info(`Extracted ${validIndicators.length} indicators from ${source} OSINT`);
    return validIndicators;
    
  } catch (error) {
    logger.error('Error extracting indicators:', error);
    return [];
  }
}

// ============================================================
// SAVE EXTRACTED INDICATORS TO FIREBASE
// ============================================================

async function saveExtractedIndicators(indicators, region) {
  if (!indicators.length) return { saved: 0 };
  
  const now = Date.now();
  const batch = {};
  
  for (const indicator of indicators) {
    const indicatorId = `auto_${now}_${Math.random().toString(36).substr(2, 6)}`;
    
    // Determine if this should be global or market-specific
    // For now, save to global (region-wide) since market matching is complex
    batch[indicatorId] = {
      ...indicator,
      active: true,
      createdAt: now,
      expiresAt: now + (7 * 24 * 60 * 60 * 1000) // Auto-expire after 7 days
    };
  }
  
  // Save to region's auto-extracted indicators
  await db.ref(`indicators/${region}/_auto`).update(batch);
  
  logger.info(`Saved ${Object.keys(batch).length} auto-extracted indicators for ${region}`);
  
  return { saved: Object.keys(batch).length };
}

// ============================================================
// ENHANCED OSINT INGESTION WITH INDICATOR EXTRACTION
// ============================================================
// 
// Modify your existing ingestReports function to call this
// after saving the OSINT packet

async function ingestOSINTWithIndicators(reportText, source, region, openai) {
  // 1. Extract indicators from the report
  const indicators = await extractIndicatorsFromOSINT(reportText, region, source, openai);
  
  // 2. Save indicators to Firebase
  const result = await saveExtractedIndicators(indicators, region);
  
  return {
    indicatorsExtracted: indicators.length,
    indicatorsSaved: result.saved,
    indicators: indicators
  };
}

// ============================================================
// LOAD INDICATORS (UPDATED TO INCLUDE AUTO-EXTRACTED)
// ============================================================

async function loadMarketIndicatorsWithAuto(region, marketSlug) {
  try {
    const now = Date.now();
    
    // Load manual global indicators
    const globalRef = db.ref(`indicators/${region}/_global`);
    const globalSnap = await globalRef.once('value');
    const globalIndicators = globalSnap.val() || {};
    
    // Load auto-extracted indicators (filter expired)
    const autoRef = db.ref(`indicators/${region}/_auto`);
    const autoSnap = await autoRef.once('value');
    const autoIndicators = autoSnap.val() || {};
    
    // Load market-specific indicators
    let marketIndicators = {};
    if (marketSlug) {
      const marketRef = db.ref(`indicators/${region}/${marketSlug}`);
      const marketSnap = await marketRef.once('value');
      marketIndicators = marketSnap.val() || {};
    }
    
    const indicators = [];
    const counterIndicators = [];
    
    // Process all indicators
    const allSources = [
      { data: globalIndicators, source: 'manual_global' },
      { data: autoIndicators, source: 'auto_extracted' },
      { data: marketIndicators, source: 'manual_market' }
    ];
    
    for (const { data, source } of allSources) {
      for (const [id, indicator] of Object.entries(data)) {
        // Skip expired auto-indicators
        if (indicator.expiresAt && indicator.expiresAt < now) {
          continue;
        }
        
        // Skip inactive
        if (indicator.active === false) {
          continue;
        }
        
        const libEntry = INDICATOR_LIBRARY[indicator.type] || {};
        const processed = {
          id,
          ...libEntry,
          ...indicator,
          indicatorSource: source
        };
        
        if (processed.direction === 'escalation') {
          indicators.push(processed);
        } else {
          counterIndicators.push(processed);
        }
      }
    }
    
    // Sort by recency (newest first) and limit
    const sortByRecent = (a, b) => (b.extractedAt || b.createdAt || 0) - (a.extractedAt || a.createdAt || 0);
    indicators.sort(sortByRecent);
    counterIndicators.sort(sortByRecent);
    
    // Add this before the return statement
logger.info(`[Indicators] Region: ${region}, Slug: ${marketSlug}`);
logger.info(`[Indicators] Found: global=${Object.keys(globalIndicators).length}, auto=${Object.keys(autoIndicators).length}, market=${Object.keys(marketIndicators).length}`);
logger.info(`[Indicators] After filtering: escalation=${indicators.length}, deescalation=${counterIndicators.length}`);

    // Limit to top 10 of each to avoid prompt bloat
    return {
      indicators: indicators.slice(0, 10),
      counterIndicators: counterIndicators.slice(0, 10)
    };
    
  } catch (error) {
    logger.error('Error loading indicators:', error);
    return { indicators: [], counterIndicators: [] };
  }
}

// ============================================================
// CLEANUP EXPIRED AUTO-INDICATORS (Run daily)
// ============================================================

async function cleanupExpiredIndicators(region) {
  const now = Date.now();
  const autoRef = db.ref(`indicators/${region}/_auto`);
  const snapshot = await autoRef.once('value');
  const indicators = snapshot.val() || {};
  
  let deleted = 0;
  for (const [id, indicator] of Object.entries(indicators)) {
    if (indicator.expiresAt && indicator.expiresAt < now) {
      await autoRef.child(id).remove();
      deleted++;
    }
  }
  
  logger.info(`Cleaned up ${deleted} expired indicators for ${region}`);
  return { deleted };
}

// ============================================================
// CLOUD FUNCTION: MANUAL INDICATOR EXTRACTION TRIGGER
// ============================================================

exports.extractIndicatorsNow = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 300,
  memory: '1GiB',
  cors: true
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
    
    const { region, hours = 24 } = req.body;
    
    if (!region) {
      return res.status(400).json({ error: 'Missing region' });
    }
    
    const openai = getOpenAI();
    const cutoff = Date.now() - (hours * 60 * 60 * 1000);
    
    // Load recent OSINT packets
    const osintRef = db.ref(`intel/raw/${region}`);
    const snapshot = await osintRef.orderByChild('timestamp').startAt(cutoff).once('value');
    const packets = snapshot.val() || {};
    
    let totalExtracted = 0;
    const results = [];
    
    for (const [id, packet] of Object.entries(packets)) {
      const text = packet.fullText || packet.summary || '';
      if (text.length < 100) continue; // Skip tiny packets
      
      const source = packet.sourceName || 'Unknown';
      
      try {
        const indicators = await extractIndicatorsFromOSINT(text, region, source, openai);
        
        if (indicators.length > 0) {
          await saveExtractedIndicators(indicators, region);
          totalExtracted += indicators.length;
          
          results.push({
            packetId: id,
            source,
            indicatorsFound: indicators.length,
            types: indicators.map(i => i.type)
          });
        }
        
        // Rate limit
        await new Promise(r => setTimeout(r, 500));
        
      } catch (error) {
        logger.error(`Error processing packet ${id}:`, error);
      }
    }
    
    return res.json({
      ok: true,
      region,
      packetsProcessed: Object.keys(packets).length,
      totalIndicatorsExtracted: totalExtracted,
      results
    });
    
  } catch (error) {
    logger.error('extractIndicatorsNow error:', error);
    return res.status(500).json({ error: error.message });
  }
});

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

  // ---------------- WRITE POLYMARKET CACHE (PRESERVE ASSESSMENTS) ----------------
  try {
    // Read existing data to preserve assessments
    const existingData = {};
    for (const region of regions) {
      const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
      existingData[region] = snap.val() || {};
    }
    
    // Merge new data with existing assessments
    for (const [region, markets] of Object.entries(byRegion)) {
      for (const [slug, record] of Object.entries(markets)) {
        // Preserve existing assessment if it exists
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

      // NEW: index market for RAG so OSINT sources can link to it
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
    schedule: "every 6 hours",
    timeZone: "UTC",
    memory: "1GiB",
    timeoutSeconds: 300,
    secrets: ["OPENAI_API_KEY"],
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
    memory: "1GiB",
    timeoutSeconds: 300,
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
    setCorsHeaders(req, res);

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
    setCorsHeaders(req, res);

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

AVAILABLE INTELLIGENCE (15 OSINT sources + 10 markers):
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
2. Reference specific OSINT sources and markers by number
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
// DEEP ASSESSMENT - DETAILED MARKET ANALYSIS ON-DEMAND
// Add this to index.js after the assessSingleMarket function
// ============================================================

/**
 * Generate a comprehensive deep assessment for a single market
 * This is more expensive (uses more tokens) but provides detailed analysis
 * 
 * @param {Object} market - Market object with question, closeDate, etc.
 * @param {string} region - Region identifier
 * @param {Object} openai - OpenAI client
 * @returns {Object} Deep assessment object
 */
async function generateDeepAssessment(market, region, openai) {
  // ========================================
  // 1. GET MORE INTELLIGENCE (25 items vs 12 for short form)
  // ========================================
  const relevantIntel = await getUnifiedIntelligence(
    market.question,
    region,
    25 // More intel for deep analysis
  );
  
  // ========================================
  // 2. GET INDICATORS
  // ========================================
  const marketSlug = market.slug || market.marketId || '';
  const { indicators, counterIndicators } = await loadMarketIndicatorsWithAuto(region, marketSlug);
  const weights = await calculateIndicatorWeights(indicators, counterIndicators);
  
  // ========================================
  // 3. GET POLYMARKET BASELINE
  // ========================================
  const polymarketYes = market.outcomes?.[0]?.price ?? 0.5;
  const baselinePct = Math.round(polymarketYes * 100);
  
  // ========================================
  // 4. GET EXISTING SHORT ASSESSMENT (if any)
  // ========================================
  const shortAssessment = market.assessment || {};
  
  // ========================================
  // 5. FORMAT INTELLIGENCE WITH SOURCE DETAILS
  // ========================================
  const intelWithSources = relevantIntel.map((intel, i) => {
    const age = intel.timestamp ? 
      Math.round((Date.now() - intel.timestamp) / (1000 * 60 * 60)) + 'h ago' : 
      'unknown';
    
    return `[${i+1}] ${intel.source} (${age}) - Reliability: ${intel.reliability || 'moderate'}
${intel.headline}
${(intel.content || '').substring(0, 400)}${(intel.content || '').length > 400 ? '...' : ''}
URL: ${intel.url || 'N/A'}`;
  }).join('\n\n---\n\n');

  const indicatorText = formatIndicatorsForPrompt(indicators, counterIndicators);
  
  // ========================================
  // 6. BUILD DEEP ASSESSMENT PROMPT
  // ========================================
  const prompt = `You are AIE (Altai Intelligence Engine), an expert geopolitical forecasting analyst. Provide a COMPREHENSIVE assessment of this prediction market.

═══════════════════════════════════════════════════════════════════════════════
MARKET DETAILS
═══════════════════════════════════════════════════════════════════════════════
QUESTION: ${market.question}
CLOSE DATE: ${market.closeDate || 'Unknown'}
CURRENT POLYMARKET PRICE: ${baselinePct}% YES
${shortAssessment.probability ? `AIE SHORT ASSESSMENT: ${shortAssessment.probability}% (${shortAssessment.confidence} confidence)` : ''}

═══════════════════════════════════════════════════════════════════════════════
INTELLIGENCE CORPUS (${relevantIntel.length} sources)
═══════════════════════════════════════════════════════════════════════════════
${intelWithSources}

═══════════════════════════════════════════════════════════════════════════════
ACTIVE INDICATORS
═══════════════════════════════════════════════════════════════════════════════
${indicatorText}
Net Signal: ${weights.netSignal > 0 ? '+' : ''}${(weights.netSignal * 100).toFixed(0)}%

═══════════════════════════════════════════════════════════════════════════════
ANALYSIS REQUIREMENTS
═══════════════════════════════════════════════════════════════════════════════
Provide a comprehensive assessment in JSON format:

{
  "executiveSummary": "<3-4 sentence BLUF - Bottom Line Up Front>",
  
  "detailedAnalysis": "<2-3 paragraphs of detailed analysis covering: current situation, key actors and their incentives, recent developments, and trajectory>",
  
  "probability": <0-100>,
  "confidence": "<low|medium|high>",
  
  "scenarioAnalysis": {
    "bullCase": {
      "probability": <number>,
      "scenario": "<What would need to happen for YES>",
      "triggers": ["trigger1", "trigger2"],
      "likelihood": "<unlikely|possible|likely>"
    },
    "baseCase": {
      "probability": <number>,
      "scenario": "<Most likely outcome path>",
      "triggers": ["trigger1", "trigger2"],
      "likelihood": "<unlikely|possible|likely>"
    },
    "bearCase": {
      "probability": <number>,
      "scenario": "<What would need to happen for NO>",
      "triggers": ["trigger1", "trigger2"],
      "likelihood": "<unlikely|possible|likely>"
    }
  },
  
  "keyUncertainties": [
    {"factor": "<uncertainty>", "impact": "<how it could affect outcome>", "monitoringIndicator": "<what to watch>"}
  ],
  
  "keyDrivers": ["driver1", "driver2", "driver3"],
  "counterFactors": ["counter1", "counter2"],
  
  "sourceAssessment": {
    "strongestEvidence": "<which sources/intel most support the assessment>",
    "conflictingSignals": "<any contradictory information>",
    "informationGaps": "<what information is missing>"
  },
  
  "historicalContext": "<relevant historical precedents or patterns>",
  
  "timeHorizonAnalysis": {
    "shortTerm": "<0-2 weeks outlook>",
    "mediumTerm": "<2-8 weeks outlook>",
    "byCloseDate": "<assessment for market close date>"
  },
  
  "confidenceBreakdown": {
    "dataQuality": "<poor|moderate|good|excellent>",
    "sourceAgreement": "<low|moderate|high>",
    "timeSensitivity": "<how much could change before close>",
    "modelConfidence": "<low|medium|high>"
  },
  
  "divergenceAnalysis": {
    "vsPolymarket": <difference from Polymarket in percentage points>,
    "divergenceReason": "<explain if >5% different>",
    "edgeConfidence": "<low|medium|high> - how confident in the divergence"
  },
  
  "redTeam": {
    "wrongScenarios": [
      "<Scenario 1 where this prediction fails>",
      "<Scenario 2 where this prediction fails>",
      "<Scenario 3 where this prediction fails>"
    ],
    "flipTriggers": [
      "<Specific event that would flip YES→NO or NO→YES>"
    ],
    "blindSpots": "<What information might we be missing or misinterpreting?>",
    "manipulationRisks": "<Any market manipulation, disinfo, or bias concerns>",
    "overconfidenceCheck": "<Why might we be overconfident in this assessment?>"
  },
  
  "watchList": [
    "<specific event or indicator to monitor>",
    "<specific event or indicator to monitor>"
  ]
}

Be thorough but precise. Cite specific intelligence where relevant. JSON only, no markdown.`;

  // ========================================
  // 7. CALL LLM (GPT-4o for quality)
  // ========================================
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.3,
    max_tokens: 4000 // More tokens for detailed response
  });
  
  const assessmentText = response.choices[0].message.content.trim();
  const jsonMatch = assessmentText.match(/\{[\s\S]*\}/);
  
  if (!jsonMatch) {
    throw new Error("Failed to parse deep assessment JSON");
  }
  
  const deepAssessment = JSON.parse(jsonMatch[0]);
  
  // ========================================
  // 8. ENRICH WITH METADATA
  // ========================================
  return {
    ...deepAssessment,
    
    // Metadata
    timestamp: Date.now(),
    marketSlug: market.slug || null,
    marketQuestion: market.question,
    region,
    
    // Intelligence stats
    intelligenceUsed: relevantIntel.length,
    intelligenceBreakdown: {
      osint: relevantIntel.filter(i => i._type === 'osint').length,
      cache: relevantIntel.filter(i => i._type === 'cache').length,
      indicators: relevantIntel.filter(i => i._type?.includes('indicator')).length
    },
    
    // Indicator stats
    indicatorSummary: {
      escalationCount: indicators.length,
      deescalationCount: counterIndicators.length,
      netSignal: Number.isFinite(weights.netSignal) ? weights.netSignal : 0
    },
    
    // Comparison to short assessment
    shortAssessmentProbability: shortAssessment.probability || null,
    polymarketBaseline: baselinePct,
    
    // Model info
    model: "gpt-4o",
    version: "deep-assessment-v1",
    tokensUsed: response.usage?.total_tokens || null
  };
}


// ============================================================
// CLOUD FUNCTION: Deep Assess Single Market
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
    
    const { region, marketId } = req.body;
    
    if (!region || !marketId) {
      return res.status(400).json({ error: "Missing region or marketId" });
    }
    
    // Fetch the market
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: "Market not found" });
    }
    
    logger.info(`Generating deep assessment for ${marketId} in ${region}`);
    
    const openai = getOpenAI();
    const deepAssessment = await generateDeepAssessment(market, region, openai);
    
    // Save to market
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
    
    logger.info(`Deep assessment complete for ${marketId}`);
    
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
// CLOUD FUNCTION: Get Deep Assessment (or generate if missing)
// ============================================================


exports.getDeepAssessment = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 120,
  memory: '1GiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const { region, marketId, forceRefresh } = req.method === 'POST' ? req.body : req.query;
    
    if (!region || !marketId) {
      return res.status(400).json({ error: "Missing region or marketId" });
    }
    
    // Fetch the market
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: "Market not found" });
    }
    
    // Check if deep assessment exists and is fresh (< 24 hours)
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
    
    logger.info(`Generating deep assessment for ${marketId} in ${region}`);
    
    const openai = getOpenAI();
    const deepAssessment = await generateDeepAssessment(market, region, openai);
    
    // Save to market
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
    
    // Auto-timestamp for blockchain verification
    try {
      const assessmentPath = `polymarketMarkets/${region}/${marketId}/deepAssessment`;
      await timestampFunctions.autoTimestampAssessment(assessmentPath, deepAssessment);
      logger.info(`✓ Timestamped deep assessment for ${marketId}`);
      
      // Fetch updated with _timestamp
      const updatedSnap = await db.ref(assessmentPath).once('value');
      return res.json({
        ok: true,
        cached: false,
        marketId,
        region,
        deepAssessment: updatedSnap.val()
      });
    } catch (tsErr) {
      logger.warn(`Timestamp failed: ${tsErr.message}`);
      return res.json({
        ok: true,
        cached: false,
        marketId,
        region,
        deepAssessment
      });
    }
    
  } catch (error) {
    logger.error("Get deep assessment error:", error);
    return res.status(500).json({ error: error.message });
  }
});


// ============================================================
// SCHEDULED: Auto-Generate Deep Assessments (Runs at 3 AM UTC)
// ============================================================

exports.autoGenerateDeepAssessments = onSchedule({
  schedule: "0 3 * * *",  // 3 AM UTC daily
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 3600,   // 1 hour max
  memory: "2GiB"
}, async (event) => {
  logger.info("Starting auto deep assessment generation");
  
  const openai = getOpenAI();
  const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];
  const MARKETS_PER_REGION = 5;
  const DELAY_BETWEEN_MARKETS = 5000; // 5 seconds between markets
  const STALE_THRESHOLD = 24 * 60 * 60 * 1000; // 24 hours
  
  const stats = {
    total: 0,
    generated: 0,
    skipped: 0,
    errors: 0,
    byRegion: {}
  };
  
  for (const region of regions) {
    stats.byRegion[region] = { generated: 0, skipped: 0, errors: 0 };
    
    try {
      // Get all markets, sorted by volume
      const marketsSnap = await getDb().ref(`polymarketMarkets/${region}`).once('value');
      const marketsData = marketsSnap.val() || {};
      
      const markets = Object.entries(marketsData)
        .map(([id, m]) => ({ id, ...m }))
        .filter(m => !m.resolution) // Skip resolved markets
        .sort((a, b) => (b.volume || 0) - (a.volume || 0))
        .slice(0, MARKETS_PER_REGION);
      
      logger.info(`Processing ${markets.length} top markets for ${region}`);
      
      for (const market of markets) {
        stats.total++;
        
        // Check if deep assessment exists and is fresh
        const existingDeep = market.deepAssessment;
        const isFresh = existingDeep?.timestamp && 
                        (Date.now() - existingDeep.timestamp) < STALE_THRESHOLD;
        
        if (isFresh) {
          stats.skipped++;
          stats.byRegion[region].skipped++;
          logger.info(`Skipping ${market.slug} - fresh deep assessment exists`);
          continue;
        }
        
        try {
          logger.info(`Generating deep assessment for ${market.slug} in ${region}`);
          
          const deepAssessment = await generateDeepAssessment(market, region, openai);
          
          // Save to market
          await getDb().ref(`polymarketMarkets/${region}/${market.id}/deepAssessment`).set(deepAssessment);
          
          stats.generated++;
          stats.byRegion[region].generated++;
          logger.info(`Deep assessment complete for ${market.slug}: ${deepAssessment.probability}%`);
          
          // Rate limit
          await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_MARKETS));
          
        } catch (err) {
          stats.errors++;
          stats.byRegion[region].errors++;
          logger.error(`Error generating deep for ${market.slug}:`, err.message);
        }
      }
      
    } catch (err) {
      logger.error(`Error processing region ${region}:`, err.message);
    }
  }
  
  // Save stats
  await getDb().ref(`deep_assessment_stats/${new Date().toISOString().split('T')[0]}`).set({
    ...stats,
    completedAt: Date.now()
  });
  
  logger.info(`Auto deep assessment complete:`, stats);
});


// ============================================================
// MANUAL: Run Deep Assessments Now (Admin Dashboard Trigger)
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
    
    const { region, limit = 5, forceAll = false } = req.body || req.query;
    const openai = getOpenAI();
    
    // If region specified, just do that region; otherwise do all
    const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];
    const MARKETS_PER_REGION = Math.min(parseInt(limit) || 5, 10); // Max 10 per region
    const DELAY_BETWEEN_MARKETS = 3000; // 3 seconds
    const STALE_THRESHOLD = forceAll ? Infinity : (24 * 60 * 60 * 1000);
    
    const stats = {
      total: 0,
      generated: 0,
      skipped: 0,
      errors: 0,
      markets: []
    };
    
    for (const r of regions) {
      try {
        const marketsSnap = await getDb().ref(`polymarketMarkets/${r}`).once('value');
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
          
          if (isFresh && !forceAll) {
            stats.skipped++;
            continue;
          }
          
          try {
            logger.info(`Generating deep: ${market.slug} (${r})`);
            
            const deepAssessment = await generateDeepAssessment(market, r, openai);
            await getDb().ref(`polymarketMarkets/${r}/${market.id}/deepAssessment`).set(deepAssessment);
            
            stats.generated++;
            stats.markets.push({
              region: r,
              slug: market.slug,
              probability: deepAssessment.probability,
              confidence: deepAssessment.confidence
            });
            
            await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_MARKETS));
            
          } catch (err) {
            stats.errors++;
            logger.error(`Error: ${market.slug}:`, err.message);
            stats.markets.push({
              region: r,
              slug: market.slug,
              error: err.message
            });
          }
        }
      } catch (err) {
        logger.error(`Error processing ${r}:`, err.message);
      }
    }
    
    return res.json({
      ok: true,
      ...stats
    });
    
  } catch (error) {
    logger.error("Run deep assessments error:", error);
    return res.status(500).json({ error: error.message });
  }
});


// ============================================================
// Helper: Format deep assessment for display (plain text version)
// ============================================================

function formatDeepAssessmentText(deep) {
  if (!deep) return 'No deep assessment available.';
  
  return `
═══════════════════════════════════════════════════════════════════════════════
EXECUTIVE SUMMARY
═══════════════════════════════════════════════════════════════════════════════
${deep.executiveSummary}

Probability: ${deep.probability}% | Confidence: ${deep.confidence}
vs Polymarket: ${deep.polymarketBaseline}% (${deep.divergenceAnalysis?.vsPolymarket > 0 ? '+' : ''}${deep.divergenceAnalysis?.vsPolymarket || 0}pp divergence)

═══════════════════════════════════════════════════════════════════════════════
DETAILED ANALYSIS
═══════════════════════════════════════════════════════════════════════════════
${deep.detailedAnalysis}

═══════════════════════════════════════════════════════════════════════════════
SCENARIO ANALYSIS
═══════════════════════════════════════════════════════════════════════════════
📈 BULL CASE (${deep.scenarioAnalysis?.bullCase?.probability}%): ${deep.scenarioAnalysis?.bullCase?.scenario}
   Triggers: ${deep.scenarioAnalysis?.bullCase?.triggers?.join(', ')}
   Likelihood: ${deep.scenarioAnalysis?.bullCase?.likelihood}

📊 BASE CASE (${deep.scenarioAnalysis?.baseCase?.probability}%): ${deep.scenarioAnalysis?.baseCase?.scenario}
   Triggers: ${deep.scenarioAnalysis?.baseCase?.triggers?.join(', ')}
   Likelihood: ${deep.scenarioAnalysis?.baseCase?.likelihood}

📉 BEAR CASE (${deep.scenarioAnalysis?.bearCase?.probability}%): ${deep.scenarioAnalysis?.bearCase?.scenario}
   Triggers: ${deep.scenarioAnalysis?.bearCase?.triggers?.join(', ')}
   Likelihood: ${deep.scenarioAnalysis?.bearCase?.likelihood}

═══════════════════════════════════════════════════════════════════════════════
KEY UNCERTAINTIES
═══════════════════════════════════════════════════════════════════════════════
${deep.keyUncertainties?.map((u, i) => `${i+1}. ${u.factor}\n   Impact: ${u.impact}\n   Monitor: ${u.monitoringIndicator}`).join('\n\n')}

═══════════════════════════════════════════════════════════════════════════════
TIME HORIZON ANALYSIS
═══════════════════════════════════════════════════════════════════════════════
Short-term (0-2 weeks): ${deep.timeHorizonAnalysis?.shortTerm}
Medium-term (2-8 weeks): ${deep.timeHorizonAnalysis?.mediumTerm}
By Close Date: ${deep.timeHorizonAnalysis?.byCloseDate}

═══════════════════════════════════════════════════════════════════════════════
WATCH LIST
═══════════════════════════════════════════════════════════════════════════════
${deep.watchList?.map((w, i) => `• ${w}`).join('\n')}

═══════════════════════════════════════════════════════════════════════════════
METADATA
═══════════════════════════════════════════════════════════════════════════════
Generated: ${new Date(deep.timestamp).toISOString()}
Intelligence sources used: ${deep.intelligenceUsed}
Model: ${deep.model} (${deep.version})
`.trim();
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
    setCorsHeaders(req, res);
    if (req.method === "OPTIONS") return res.status(204).end();
    
    try {
      // Only allow existing Altai admins (by email or custom claim) to grant admin.
      const caller = await requireAdminUser(req);
      if (!caller) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const { targetUid, targetEmail, remove } = req.body || {};
      
      // If no uid is provided, look it up by email or default to caller
      let uid = targetUid || (req.query && (req.query.uid || req.query.targetUid));
      
      if (!uid && targetEmail) {
        try {
          const userRecord = await admin.auth().getUserByEmail(targetEmail);
          uid = userRecord.uid;
        } catch (e) {
          return res.status(404).json({ error: `User not found: ${targetEmail}` });
        }
      }
      
      if (!uid) uid = caller.uid;

      if (remove) {
        // Remove admin
        await admin.auth().setCustomUserClaims(uid, { admin: false });
        await db.ref(`admins/${uid}`).remove();
        _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
        logger.info(`Admin removed: ${uid} by ${caller.email}`);
        return res.json({ ok: true, removed: uid });
      }

      // Add admin
      await admin.auth().setCustomUserClaims(uid, { admin: true });
      
      // Also save to database
      const email = targetEmail || (await admin.auth().getUser(uid)).email || "";
      await db.ref(`admins/${uid}`).set({
        email: email,
        addedAt: Date.now(),
        addedBy: caller.uid
      });
      
      // Clear cache
      _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };

      logger.info(`Admin added: ${email} (${uid}) by ${caller.email}`);
      return res.json({ ok: true, uid: uid, email: email });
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

function buildISWUrlForType(date, reportType) {
  const d = typeof date === 'string' ? new Date(date) : date;
  
  const months = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];
  
  const month = months[d.getMonth()];
  const day = d.getDate();
  const year = d.getFullYear();
  
  const patterns = {
    ukraine: `russian-offensive-campaign-assessment-${month}-${day}-${year}`,
    iran: `iran-update-${month}-${day}-${year}`
  };
  
  const pattern = patterns[reportType];
  if (!pattern) return null;
  
  return `https://understandingwar.org/backgrounder/${pattern}`;
}

function buildISWUrlForType(date, reportType) {
  const d = typeof date === 'string' ? new Date(date) : date;
  
  const months = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];
  
  const month = months[d.getMonth()];
  const day = d.getDate();
  const year = d.getFullYear();
  
  const patterns = {
    ukraine: `russian-offensive-campaign-assessment-${month}-${day}-${year}`,
    iran: `iran-update-${month}-${day}-${year}`
  };
  
  const pattern = patterns[reportType];
  if (!pattern) return null;
  
  return `https://understandingwar.org/backgrounder/${pattern}`;
}

// Detect if content is relevant to a specific region
function detectRegionRelevance(text) {
  const regionKeywords = {
    // Primary regions
    iran: [
      'iran', 'iranian', 'irgc', 'tehran', 'khamenei', 'raisi', 
      'quds force', 'islamic republic', 'persian gulf'
    ],
    israel: [
      'israel', 'israeli', 'idf', 'netanyahu', 'tel aviv', 'jerusalem',
      'hezbollah', 'nasrallah', 'lebanese', 'lebanon', 'golan'
    ],
    gaza: [
      'gaza', 'hamas', 'palestinian', 'west bank', 'rafah', 
      'khan younis', 'islamic jihad', 'pij'
    ],
    syria: [
      'syria', 'syrian', 'assad', 'damascus', 'aleppo', 'idlib',
      'deir ez-zor', 'sdf', 'kurdish', 'hts'
    ],
    yemen: [
      'yemen', 'yemeni', 'houthi', 'sanaa', 'aden', 'red sea',
      'bab al-mandeb', 'ansarallah'
    ],
    ukraine: [
      'ukraine', 'ukrainian', 'kyiv', 'zelensky', 'donbas', 
      'crimea', 'kherson', 'bakhmut', 'zaporizhzhia'
    ],
    // Iraq - maps to middle_east
    middle_east: [
      'iraq', 'iraqi', 'baghdad', 'kata\'ib hezbollah', 
      'popular mobilization', 'pmf', 'militia'
    ]
  };
  
  const textLower = (text || '').toLowerCase();
  const relevance = {};
  
  for (const [region, keywords] of Object.entries(regionKeywords)) {
    const matches = keywords.filter(kw => textLower.includes(kw));
    if (matches.length > 0) {
      relevance[region] = matches.length;
    }
  }
  
  return relevance;
}

async function tryFetchISWReport(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`ISW fetch failed: ${response.status}`);
    }
    
    const html = await response.text();
    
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
  } catch (err) {
    logger.warn(`ISW fetch attempt failed: ${url}`, { error: err.message });
    return null;
  }
}

// Try to fetch a report, return null if 404
async function tryFetchISWReport(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`ISW fetch failed: ${response.status}`);
    }
    
    const html = await response.text();
    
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
  } catch (err) {
    logger.warn(`ISW fetch attempt failed: ${url}`, { error: err.message });
    return null;
  }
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
    setCorsHeaders(req, res);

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
    schedule: "0 12 * * *", // Daily at 12pm UTC
    timeZone: "UTC",
    secrets: ["OPENAI_API_KEY"],
    timeoutSeconds: 540,
    memory: "1GiB"
  },
  async () => {
    const results = {
      ukraine: { fetched: false, sections: 0 },
      iran: { fetched: false, sections: 0 },
      crossPosted: []
    };
    
    try {
      logger.info("autoFetchISW: starting multi-region fetch");

      // Try yesterday and today
      const dates = [];
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      dates.push(yesterday);
      dates.push(new Date());

      // ========================================
      // 1. FETCH UKRAINE REPORTS (Daily)
      // ========================================
      for (const date of dates) {
        if (results.ukraine.fetched) break;
        
        const dateStr = date.toISOString().split('T')[0];
        const url = buildISWUrlForType(date, 'ukraine');
        
        logger.info("autoFetchISW: trying Ukraine report", { url, date: dateStr });
        
        const reportText = await tryFetchISWReport(url);
        if (reportText) {
          const sections = await chunkReportByTopics(reportText, "ISW");
          
          logger.info("autoFetchISW: Ukraine report found", { 
            sections: sections.length,
            date: dateStr
          });

          for (const section of sections) {
            try {
              const relevance = detectRegionRelevance(section.content || section.text || '');
              
              // Always post to Ukraine
              await processSectionToOsint(section, "ukraine", "ISW", dateStr);
              results.ukraine.sections++;
              
              // Cross-post to Israel if highly relevant
              if (relevance.israel && relevance.israel >= 3) {
                await processSectionToOsint(section, "israel", "ISW", dateStr);
                results.crossPosted.push({ from: 'ukraine', to: 'israel' });
              }
              
              // Cross-post to Iran if highly relevant  
              if (relevance.iran && relevance.iran >= 3) {
                await processSectionToOsint(section, "iran", "ISW", dateStr);
                results.crossPosted.push({ from: 'ukraine', to: 'iran' });
              }
              
            } catch (err) {
              logger.error("autoFetchISW: Ukraine section failed", {
                title: section.title,
                error: String(err)
              });
            }
          }
          
          results.ukraine.fetched = true;
        }
      }

      // ========================================
      // 2. FETCH IRAN UPDATES (check last 3 days)
      // ========================================
      const iranDates = [];
      for (let i = 0; i < 3; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        iranDates.push(d);
      }
      
      for (const date of iranDates) {
        if (results.iran.fetched) break;
        
        const dateStr = date.toISOString().split('T')[0];
        const url = buildISWUrlForType(date, 'iran');
        
        // Check if already processed
        const existingSnap = await db.ref(`intel/raw/ISW/iran/${dateStr.replace(/-/g, '_')}`).once('value');
        if (existingSnap.exists()) {
          continue;
        }
        
        logger.info("autoFetchISW: trying Iran report", { url, date: dateStr });
        
        const reportText = await tryFetchISWReport(url);
        if (reportText) {
          const sections = await chunkReportByTopics(reportText, "ISW");
          
          logger.info("autoFetchISW: Iran report found", { 
            sections: sections.length,
            date: dateStr
          });

          for (const section of sections) {
            try {
              const relevance = detectRegionRelevance(section.content || section.text || '');
              
              // Post to Iran
              await processSectionToOsint(section, "iran", "ISW", dateStr);
              results.iran.sections++;
              
              // Cross-post to ALL relevant regions (ISW Iran Update covers many)
              if (relevance.israel && relevance.israel >= 2) {
                await processSectionToOsint(section, "israel", "ISW", dateStr);
                results.crossPosted.push({ from: 'iran', to: 'israel' });
              }
              if (relevance.gaza && relevance.gaza >= 2) {
                await processSectionToOsint(section, "gaza", "ISW", dateStr);
                results.crossPosted.push({ from: 'iran', to: 'gaza' });
              }
              if (relevance.syria && relevance.syria >= 2) {
                await processSectionToOsint(section, "syria", "ISW", dateStr);
                results.crossPosted.push({ from: 'iran', to: 'syria' });
              }
              if (relevance.yemen && relevance.yemen >= 2) {
                await processSectionToOsint(section, "yemen", "ISW", dateStr);
                results.crossPosted.push({ from: 'iran', to: 'yemen' });
              }
              if (relevance.middle_east && relevance.middle_east >= 2) {
                await processSectionToOsint(section, "middle_east", "ISW", dateStr);
                results.crossPosted.push({ from: 'iran', to: 'middle_east' });
              }
              
            } catch (err) {
              logger.error("autoFetchISW: Iran section failed", {
                title: section.title,
                error: String(err)
              });
            }
          }
          
          results.iran.fetched = true;
        }
      }

      logger.info("autoFetchISW: completed", results);

    } catch (err) {
      logger.error("autoFetchISW failed:", err);
    }
  }
);

exports.runISWScraperNow = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"],
  invoker: "public"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const results = {
      ukraine: { fetched: false, sections: 0, url: null },
      iran: { fetched: false, sections: 0, url: null },
      crossPosted: []
    };
    
    // Try last 3 days for each report type
    const dates = [];
    for (let i = 0; i < 3; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dates.push(d);
    }
    
    // Fetch Ukraine
    for (const date of dates) {
      if (results.ukraine.fetched) break;
      
      const dateStr = date.toISOString().split('T')[0];
      const url = buildISWUrlForType(date, 'ukraine');
      results.ukraine.url = url;
      
      const reportText = await tryFetchISWReport(url);
      if (reportText) {
        const sections = await chunkReportByTopics(reportText, "ISW");
        
        for (const section of sections) {
          try {
            const relevance = detectRegionRelevance(section.content || section.text || '');
            
            await processSectionToOsint(section, "ukraine", "ISW", dateStr);
            results.ukraine.sections++;
            
            if (relevance.israel && relevance.israel >= 3) {
              await processSectionToOsint(section, "israel", "ISW", dateStr);
              results.crossPosted.push({ to: 'israel' });
            }
            if (relevance.iran && relevance.iran >= 3) {
              await processSectionToOsint(section, "iran", "ISW", dateStr);
              results.crossPosted.push({ to: 'iran' });
            }
          } catch (err) {
            logger.error("ISW section failed", { error: String(err) });
          }
        }
        results.ukraine.fetched = true;
      }
    }
    
    // Fetch Iran
    for (const date of dates) {
      if (results.iran.fetched) break;
      
      const dateStr = date.toISOString().split('T')[0];
      const url = buildISWUrlForType(date, 'iran');
      results.iran.url = url;
      
      const reportText = await tryFetchISWReport(url);
      if (reportText) {
        const sections = await chunkReportByTopics(reportText, "ISW");
        
        for (const section of sections) {
          try {
            const relevance = detectRegionRelevance(section.content || section.text || '');
            
            await processSectionToOsint(section, "iran", "ISW", dateStr);
            results.iran.sections++;
            
            if (relevance.israel && relevance.israel >= 2) {
              await processSectionToOsint(section, "israel", "ISW", dateStr);
              results.crossPosted.push({ to: 'israel' });
            }
            if (relevance.yemen && relevance.yemen >= 2) {
              await processSectionToOsint(section, "yemen", "ISW", dateStr);
              results.crossPosted.push({ to: 'yemen' });
            }
          } catch (err) {
            logger.error("ISW section failed", { error: String(err) });
          }
        }
        results.iran.fetched = true;
      }
    }
    
    return res.json({ 
      ok: true, 
      results,
      message: `Ukraine: ${results.ukraine.sections} sections, Iran: ${results.iran.sections} sections, Cross-posts: ${results.crossPosted.length}`
    });
    
  } catch (error) {
    logger.error("runISWScraperNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.runISWScraperNow_v2 = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"],
  invoker: "public"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const results = {
      ukraine: { fetched: false, sections: 0, url: null },
      iran: { fetched: false, sections: 0, url: null },
      crossPosted: []
    };
    
    // Try last 3 days for each report type
    const dates = [];
    for (let i = 0; i < 3; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dates.push(d);
    }
    
    // Fetch Ukraine
    for (const date of dates) {
      if (results.ukraine.fetched) break;
      
      const dateStr = date.toISOString().split('T')[0];
      const url = buildISWUrlForType(date, 'ukraine');
      results.ukraine.url = url;
      
      const reportText = await tryFetchISWReport(url);
      if (reportText) {
        const sections = await chunkReportByTopics(reportText, "ISW");
        
        for (const section of sections) {
          try {
            const relevance = detectRegionRelevance(section.content || section.text || '');
            
            await processSectionToOsint(section, "ukraine", "ISW", dateStr);
            results.ukraine.sections++;
            
            if (relevance.israel && relevance.israel >= 3) {
              await processSectionToOsint(section, "israel", "ISW", dateStr);
              results.crossPosted.push({ to: 'israel' });
            }
            if (relevance.iran && relevance.iran >= 3) {
              await processSectionToOsint(section, "iran", "ISW", dateStr);
              results.crossPosted.push({ to: 'iran' });
            }
          } catch (err) {
            logger.error("ISW section failed", { error: String(err) });
          }
        }
        results.ukraine.fetched = true;
      }
    }
    
    // Fetch Iran
    for (const date of dates) {
      if (results.iran.fetched) break;
      
      const dateStr = date.toISOString().split('T')[0];
      const url = buildISWUrlForType(date, 'iran');
      results.iran.url = url;
      
      const reportText = await tryFetchISWReport(url);
      if (reportText) {
        const sections = await chunkReportByTopics(reportText, "ISW");
        
        for (const section of sections) {
          try {
            const relevance = detectRegionRelevance(section.content || section.text || '');
            
            await processSectionToOsint(section, "iran", "ISW", dateStr);
            results.iran.sections++;
            
            if (relevance.israel && relevance.israel >= 2) {
              await processSectionToOsint(section, "israel", "ISW", dateStr);
              results.crossPosted.push({ to: 'israel' });
            }
            if (relevance.yemen && relevance.yemen >= 2) {
              await processSectionToOsint(section, "yemen", "ISW", dateStr);
              results.crossPosted.push({ to: 'yemen' });
            }
          } catch (err) {
            logger.error("ISW section failed", { error: String(err) });
          }
        }
        results.iran.fetched = true;
      }
    }
    
    return res.json({ 
      ok: true, 
      results,
      message: `Ukraine: ${results.ukraine.sections} sections, Iran: ${results.iran.sections} sections, Cross-posts: ${results.crossPosted.length}`
    });
    
  } catch (error) {
    logger.error("runISWScraperNow error:", error);
    return res.status(500).json({ error: error.message });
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
  const allIntel = [];
  
  // 1. Primary source: intel/raw/{region}
  try {
    const rawSnap = await db.ref(`intel/raw/${regionId}`).once("value");
    const rawData = rawSnap.val() || {};
    Object.entries(rawData).forEach(([id, v]) => {
      allIntel.push({ id, source: 'intel_raw', ...v });
    });
  } catch (err) {
    logger.warn(`loadRawIntel: failed to load intel/raw/${regionId}:`, err.message);
  }
  
  // 2. OSINT Packets (where dailyIntelligenceScraper stores data!)
  try {
    const osintSnap = await db.ref(`osint_packets/${regionId}/packets`)
      .orderByChild('timestamp')
      .limitToLast(200)
      .once("value");
    const osintData = osintSnap.val() || {};
    Object.entries(osintData).forEach(([id, v]) => {
      allIntel.push({
        id,
        source: 'osint_packets',
        summary: v.headline || v.snippet || '',
        fullText: v.content || v.snippet || '',
        sourceName: v.source || 'unknown',
        sourceReliability: v.reliability || v.sourceReliability || 0.5,
        sourceImportance: v.importance || v.sourceImportance || 0.5,
        signalDirection: v.signalDirection || 0,
        signalStrength: v.strength || v.signalStrength || 0.5,
        impactLevel: v.impact || 'medium',
        timestamp: v.timestamp || v.scrapedAt || Date.now(),
        ...v
      });
    });
  } catch (err) {
    logger.warn(`loadRawIntel: failed to load osint_packets/${regionId}:`, err.message);
  }
  
  // 3. Intel Embeddings (historical ISW data is stored here!)
  const embeddingSources = ['ISW', 'REUTERS', 'AP', 'BBC'];
  for (const source of embeddingSources) {
    try {
      const embSnap = await db.ref(`intelEmbeddings/${source}/${regionId}`)
        .limitToLast(100)
        .once("value");
      const embData = embSnap.val() || {};
      Object.entries(embData).forEach(([id, v]) => {
        const meta = v.metadata || {};
        allIntel.push({
          id,
          source: 'intelEmbeddings',
          summary: v.text?.substring(0, 200) || '',
          fullText: v.text || '',
          sourceName: meta.source || source,
          sourceReliability: meta.sourceReliability || 0.7,
          sourceImportance: meta.sourceImportance || 0.6,
          signalDirection: 0,
          signalStrength: 0.5,
          impactLevel: 'medium',
          timestamp: v.scrapedAt || v.createdAt || Date.now(),
          ...meta
        });
      });
    } catch (err) {
      // Silently skip missing embedding sources
    }
  }
  
  logger.info(`loadRawIntel(${regionId}): loaded ${allIntel.length} total intel items`);
  return allIntel;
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
    // Add after srcReliability:
    const srcImportance = typeof item.sourceImportance === "number"
      ? clamp(item.sourceImportance, 0, 1)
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

    const baseWeight = srcReliability * srcImportance * strength * recencyFactor;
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
      confidenceNote = `HIGH CONFIDENCE ASSESSMENT: ${blendMeta.packetCount} OSINT sources with RAG+GPT fusion`;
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
// Now with Bayesian math fusion like assessSingleMarket

async function generateHybridAssessment(regionId, market, ragData) {
  const openai = getOpenAI();
  const osintCount = ragData.osint?.length || 0;
  const featureCount = ragData.features?.length || 0;
  const totalData = osintCount + featureCount;
  
  // Calculate RAG strength (0-1)
  const ragStrength = Math.min(totalData / 15, 1.0);
  const gptStrength = 1.0 - ragStrength;
  
  console.log(`Assessment for ${regionId}/${market.slug}`);
  console.log(`Data: ${osintCount} OSINT + ${featureCount} features = ${totalData} total`);
  console.log(`Mix: ${(ragStrength * 100).toFixed(0)}% RAG, ${(gptStrength * 100).toFixed(0)}% GPT`);
  
  // ========================================
  // 🆕 MATH FUSION: Get indicators and compute anchor
  // ========================================
  const marketSlug = market.slug || market.marketId || '';
  const { indicators, counterIndicators } = await loadMarketIndicatorsWithAuto(regionId, marketSlug);
  const weights = await calculateIndicatorWeights(indicators, counterIndicators);
  
  // Get Polymarket baseline
  const polymarketYes = market.outcomes?.[0]?.price ?? 0.5;
  
  // Compute mathematical probability anchor
  const mathProb = computeMathProbability({
    polymarketBaseline: polymarketYes,
    indicatorWeights: weights,
    market,
    relevantIntel: ragData.osint || []
  });
  
  console.log(`Math anchor: ${mathProb.probabilityPct}% (baseline ${Math.round(polymarketYes * 100)}%)`);
  
  // ========================================
  // Determine assessment mode
  // ========================================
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
  
  // ========================================
  // 🆕 Add math anchor constraint to prompt
  // ========================================
  const minAllowed = Math.max(1, mathProb.probabilityPct - 15);
  const maxAllowed = Math.min(99, mathProb.probabilityPct + 15);
  
  const anchorConstraint = `

═══════════════════════════════════════════════════════════
MATHEMATICAL PROBABILITY ANCHOR: ${mathProb.probabilityPct}%
═══════════════════════════════════════════════════════════
A quantitative fusion layer computed this baseline using:
• Polymarket price: ${mathProb.breakdown.baselinePct}%
• Indicator adjustment: ${mathProb.breakdown.indicatorAdjustmentPct > 0 ? '+' : ''}${mathProb.breakdown.indicatorAdjustmentPct}%
• Liquidity trust: ${(mathProb.breakdown.liquidityTrust * 100).toFixed(0)}%
• Momentum: ${mathProb.breakdown.momentumPct > 0 ? '+' : ''}${mathProb.breakdown.momentumPct}%

CONSTRAINT: Your probability MUST be between ${minAllowed}% and ${maxAllowed}%.
If you deviate significantly from ${mathProb.probabilityPct}%, explain why.
`;
  
  // Inject anchor into prompt
  prompt = prompt.replace(
    /Respond ONLY with JSON/i, 
    anchorConstraint + '\n\nRespond ONLY with JSON'
  );
  
  console.log(`Mode: ${mode}, Confidence: ${confidence}`);
  
  try {
    // Call GPT
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",  // Changed from gpt-4o for 94% cost reduction during testing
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
      temperature: mode === "RAG_DOMINANT" ? 0.3 : 0.4,  // Lower temp for consistency
      max_tokens: 2000
    });
    
    let assessmentText = response.choices[0].message.content.trim();
    assessmentText = assessmentText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    
    // Log the raw response for debugging
    console.log(`Raw GPT response (first 300 chars): ${assessmentText.substring(0, 300)}`);
    
    // Parse the JSON
    const assessment = JSON.parse(assessmentText);

    // ========================================
    // 🆕 Extract and CLAMP probability to allowed range
    // ========================================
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
      console.error(`Invalid probability: ${probability}, using math anchor`);
      probability = mathProb.probabilityPct;
    }
    
    // Clamp to allowed range
    const originalProbability = probability;
    probability = Math.max(minAllowed, Math.min(maxAllowed, probability));
    const wasClamped = probability !== originalProbability;
    
    if (wasClamped) {
      console.warn(`LLM output ${originalProbability}% clamped to ${probability}% (allowed: ${minAllowed}-${maxAllowed})`);
    }
    
    // 🆕 STANDARDIZE: Set both field names for compatibility
    assessment.probability = probability;
    assessment.assessedProbability = probability;
    
    console.log(`Assessment complete: ${mode}, ${probability}% (math anchor was ${mathProb.probabilityPct}%)`);
    
    // ========================================
    // Add math backbone metadata
    // ========================================
    assessment.mathProbability = Number.isFinite(mathProb.probabilityPct) ? mathProb.probabilityPct : null;
    assessment.mathBreakdown = mathProb.breakdown;
    assessment.llmAdjustment = Number.isFinite(probability) && Number.isFinite(mathProb.probabilityPct) 
      ? probability - mathProb.probabilityPct 
      : null;
    assessment.wasClamped = wasClamped;
    assessment.allowedRange = { min: minAllowed, max: maxAllowed };
    
    // Divergence from Polymarket
    const polyPct = Math.round(polymarketYes * 100);
    assessment.polymarketBaseline = polyPct;
    assessment.divergence = probability - polyPct;
    assessment.divergenceDirection = assessment.divergence > 5 ? 'bullish' : assessment.divergence < -5 ? 'bearish' : 'aligned';
    
    // Add standard metadata
    assessment.lastUpdated = Date.now();
    assessment.timestamp = Date.now();
    assessment.region = regionId;
    assessment.marketSlug = market.slug || null;
    assessment.assessmentMode = mode;
    assessment.model = "gpt-4o-mini";
    assessment.version = "aie-4.0-bayesian-fusion";
    
    assessment.dataQuality = {
      osintPackets: osintCount,
      intelligenceFeatures: featureCount,
      totalDataPoints: totalData,
      ragStrength: ragStrength,
      gptStrength: gptStrength,
      baseConfidence: confidence
    };
    
    // Indicator metadata
    assessment.indicatorsUsed = weights.indicatorCount;
    assessment.indicatorSummary = {
      escalationCount: indicators.length,
      deescalationCount: counterIndicators.length,
      netSignal: Number.isFinite(weights.netSignal) ? weights.netSignal : 0,
      avgStrength: Number.isFinite(weights.avgStrength) ? weights.avgStrength : 0,
      dominantDirection: weights.dominantDirection || 'neutral'
    };
    
    // Override confidence for GPT_FALLBACK mode
    if (mode === "GPT_FALLBACK" && assessment.confidenceLevel !== "very-low") {
      assessment.confidenceLevel = "very-low";
      assessment.confidenceNote = "No intelligence available - general knowledge only";
    }
    
    // Build source citations for frontend verification
    const sourceCitations = [];
    
    // Add OSINT packets as sources (numbered 1, 2, 3...)
    if (ragData && ragData.osint) {
      ragData.osint.forEach((packet, idx) => {
        sourceCitations.push({
          id: `source_${idx + 1}`,
          number: idx + 1,
          type: 'osint',
          headline: packet.headline || 'Intelligence Report',
          snippet: packet.snippet || '',
          source: packet.source || 'Intelligence Report',
          sourceUrl: packet.url || packet.sourceUrl || null,
          timestamp: packet.timestamp || Date.now(),
          reliability: packet.reliability || 0.5,
          location: null
        });
      });
    }
    
    // Add features/markers (numbered after OSINT: N+1, N+2, N+3...)
    if (ragData && ragData.features) {
      ragData.features.forEach((feature, idx) => {
        const sourceNum = (ragData.osint ? ragData.osint.length : 0) + idx + 1;
        sourceCitations.push({
          id: `source_${sourceNum}`,
          number: sourceNum,
          type: 'feature',
          headline: feature.title || feature.displayName || 'Map Feature',
          snippet: feature.description || '',
          source: 'Intelligence Feature',
          sourceUrl: null,
          timestamp: feature.createdAt || Date.now(),
          reliability: null,
          location: (feature.lat && feature.lng) ? {
            lat: feature.lat,
            lng: feature.lng
          } : null
        });
      });
    }
    
    // Add citations array to assessment
    assessment.sourceCitations = sourceCitations;
    
    // 🆕 Save prediction snapshot for calibration loop (with full context for backtesting)
    await savePredictionSnapshot(regionId, market.slug || market.marketId || '', assessment, {
      market: market,
      osintPackets: ragData?.osint || [],
      indicators: [...(indicators || []), ...(counterIndicators || [])],
      assessmentMode: mode,
      osintCutoffTime: Date.now()
    });
    
    return assessment;
    
  } catch (error) {
    console.error(`Error in generateHybridAssessment for ${regionId}/${market.slug}:`, error);
    
    // Return a safe default assessment on error
    // Use math anchor if available, otherwise 50%
    const fallbackProb = mathProb?.probabilityPct || 50;
    
    return {
      probability: fallbackProb,           // Standardized field
      assessedProbability: fallbackProb,   // Legacy field
      mathProbability: mathProb?.probabilityPct || null,
      reasoning: `Error generating assessment: ${error.message}`,
      confidenceLevel: "very-low",
      assessmentMode: mode,
      lastUpdated: Date.now(),
      timestamp: Date.now(),
      region: regionId,
      marketSlug: market.slug || null,
      model: "error-fallback",
      version: "aie-4.0-bayesian-fusion",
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
    setCorsHeaders(req, res);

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
// FORCE ASSESS ALL MARKETS - BATCH PROCESSING VERSION
// ============================================================

exports.forceAssessAllMarkets = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 540,
  memory: '2GiB'
}, async (req, res) => {
  
  // CORS headers - must be first!
  setCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  // Get parameters from body or query
  const params = req.method === 'POST' ? req.body : req.query;
  const region = params.region;
  const dryRun = params.dryRun === 'true' || params.dryRun === true;
  const batchSize = Math.min(parseInt(params.batchSize) || 10, 15); // Default 10, cap at 15 to prevent timeouts
  const includeRecent = params.includeRecent === 'true' || params.includeRecent === true;
  const offset = parseInt(params.offset) || 0; // Track progress across calls when includeRecent=true

  if (!region) {
    res.status(400).json({ error: "Missing region parameter" });
    return;
  }

  logger.info(`Force Assess - Region: ${region}, Dry Run: ${dryRun}, Batch: ${batchSize}, Offset: ${offset}, Include Recent: ${includeRecent}`);

  try {
    const openai = getOpenAI();

    // Fetch ALL markets for this region
    const marketsRef = db.ref(`polymarketMarkets/${region}`);
    const marketsSnapshot = await marketsRef.once('value');
    const allMarkets = marketsSnapshot.val() || {};
    
    const marketIds = Object.keys(allMarkets);
    const totalMarkets = marketIds.length;

    logger.info(`Found ${totalMarkets} total markets for ${region}`);

    if (totalMarkets === 0) {
      res.json({
        region,
        dryRun,
        total: 0,
        assessed: 0,
        failed: 0,
        skipped: 0,
        remainingMarkets: 0,
        message: "No markets found for this region"
      });
      return;
    }

    // ============ THE FIX: Filter BEFORE slicing ============
    const now = Date.now();
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    
    const needsAssessment = [];
    const recentlyAssessed = [];
    
    for (const marketId of marketIds) {
      const market = allMarkets[marketId];
      
      if (!includeRecent && market.assessment && market.assessment.timestamp) {
        const assessmentAge = now - market.assessment.timestamp;
        if (assessmentAge < TWENTY_FOUR_HOURS) {
          recentlyAssessed.push(marketId);
          continue;
        }
      }
      needsAssessment.push(marketId);
    }
    
    logger.info(`Markets breakdown: ${needsAssessment.length} need assessment, ${recentlyAssessed.length} recently assessed`);
    
    if (needsAssessment.length === 0) {
      res.json({
        region,
        dryRun,
        totalMarkets,
        batchSize: 0,
        assessed: 0,
        failed: 0,
        skipped: recentlyAssessed.length,
        remainingMarkets: 0,
        message: `All ${totalMarkets} markets already assessed (within 24 hours)`
      });
      return;
    }
    
    // OFFSET LOGIC:
    // - When includeRecent=false: Don't use offset. The 24-hour filter already excludes assessed markets.
    // - When includeRecent=true: Use offset to track progress since there's no timestamp filter.
    const effectiveOffset = includeRecent ? offset : 0;
    
    const marketsToProcess = needsAssessment.slice(effectiveOffset, effectiveOffset + batchSize);
    const remainingMarkets = needsAssessment.length - effectiveOffset - marketsToProcess.length;
    const nextOffset = effectiveOffset + marketsToProcess.length; // For frontend to track progress

    logger.info(`Processing batch of ${marketsToProcess.length} markets at offset ${effectiveOffset} (${remainingMarkets} remaining after this batch)`);

    // Handle case where offset exceeds available markets (all done)
    if (marketsToProcess.length === 0) {
      res.json({
        region,
        dryRun,
        totalMarkets,
        batchSize: 0,
        assessed: 0,
        failed: 0,
        skipped: recentlyAssessed.length,
        remainingMarkets: 0,
        offset: effectiveOffset,
        nextOffset: effectiveOffset,
        message: `All markets in queue have been processed.`
      });
      return;
    }

    const results = {
      region,
      dryRun,
      batchSize: marketsToProcess.length,
      totalMarkets,
      remainingMarkets,
      offset: effectiveOffset,
      nextOffset,
      assessed: 0,
      failed: 0,
      skipped: recentlyAssessed.length,
      errors: []
    };
    
    // RATE LIMITING: Add delay between assessments to prevent 502 errors
    const DELAY_BETWEEN_ASSESSMENTS = 2000; // 2 seconds
    const ASSESSMENT_TIMEOUT = 60000; // 60 seconds max per assessment
    
    for (let i = 0; i < marketsToProcess.length; i++) {
      const marketId = marketsToProcess[i];
      const market = allMarkets[marketId];
      const startTime = Date.now();
      
      try {
        logger.info(`[${i+1}/${marketsToProcess.length}] Assessing market: ${marketId}`);

        if (dryRun) {
          results.assessed++;
        } else {
          // Wrap in timeout to prevent hanging
          const assessmentPromise = assessSingleMarket(market, region, openai);
          const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Assessment timed out after 60s')), ASSESSMENT_TIMEOUT)
          );
          
          const assessment = await Promise.race([assessmentPromise, timeoutPromise]);
          
          await db.ref(`polymarketMarkets/${region}/${marketId}/assessment`).set({
            ...assessment,
            timestamp: Date.now(),
            assessedBy: 'forceAssessAllMarkets'
          });
          
          // Auto-timestamp for blockchain verification
          try {
            const assessmentPath = `polymarketMarkets/${region}/${marketId}/assessment`;
            await timestampFunctions.autoTimestampAssessment(assessmentPath, assessment);
            logger.info(`✓ Timestamped ${marketId}`);
          } catch (tsErr) {
            logger.warn(`Timestamp failed for ${marketId}: ${tsErr.message}`);
          }

          const duration = Date.now() - startTime;
          results.assessed++;
          logger.info(`✅ Assessed in ${duration}ms: ${market.question?.substring(0, 50)}...`);
        }

      } catch (error) {
        const duration = Date.now() - startTime;
        logger.error(`Failed to assess ${marketId} after ${duration}ms:`, error.message);
        results.failed++;
        results.errors.push({
          marketId,
          error: error.message,
          duration
        });
      }
      
      // CRITICAL: Add delay between assessments to prevent rate limiting and 502 errors
      if (i < marketsToProcess.length - 1 && !dryRun) {
        await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_ASSESSMENTS));
      }
    }

    // Build response message
    let message;
    if (remainingMarkets > 0) {
      message = `Batch complete. ${results.assessed} assessed, ${results.failed} failed. Run again with offset=${nextOffset} to process ${remainingMarkets} remaining markets.`;
    } else {
      message = `All done! ${results.assessed} markets assessed, ${results.failed} failed. ${results.skipped} were skipped.`;
    }

    logger.info(`Batch complete: ${results.assessed} assessed, ${results.failed} failed, ${remainingMarkets} remaining`);
    
    res.json({
      ...results,
      message
    });

  } catch (error) {
    logger.error("Error in forceAssessAllMarkets:", error);
    res.status(500).json({ 
      error: error.message,
      stack: error.stack 
    });
  }
});

// ============================================================
// LOAD INDICATORS FOR A MARKET
// ============================================================

async function loadMarketIndicators(region, marketSlug) {
  try {
    const indicators = [];
    const counterIndicators = [];
    const now = Date.now();
    
    // 1. Load _global indicators
    const globalRef = db.ref(`indicators/${region}/_global`);
    const globalSnap = await globalRef.once('value');
    const globalIndicators = globalSnap.val() || {};
    
    // 2. Load _auto indicators (THIS WAS MISSING!)
    const autoRef = db.ref(`indicators/${region}/_auto`);
    const autoSnap = await autoRef.once('value');
    const autoIndicators = autoSnap.val() || {};
    
    // 3. Load market-specific indicators
    const marketRef = db.ref(`indicators/${region}/${marketSlug}`);
    const marketSnap = await marketRef.once('value');
    const marketIndicators = marketSnap.val() || {};
    
    // Combine all
    const allIndicators = { 
      ...globalIndicators, 
      ...autoIndicators,    // ← Added
      ...marketIndicators 
    };
    
    for (const [id, indicator] of Object.entries(allIndicators)) {
      // Skip inactive or expired
      if (indicator.active === false) continue;
      if (indicator.expiresAt && indicator.expiresAt < now) continue;
      
      const libEntry = INDICATOR_LIBRARY[indicator.type] || {};
      const processed = {
        id,
        ...libEntry,
        ...indicator
      };
      
      if (processed.direction === 'escalation') {
        indicators.push(processed);
      } else {
        counterIndicators.push(processed);
      }
    }
    
    logger.info(`Loaded ${indicators.length} escalation + ${counterIndicators.length} de-escalation indicators for ${region}`);
    
    return { indicators, counterIndicators };
  } catch (error) {
    logger.error('Error loading indicators:', error);
    return { indicators: [], counterIndicators: [] };
  }
}

/**
 * Calculate indicator weights using granular per-indicator scoring
 * 
 * Each indicator contributes: direction × strength × weight
 * - direction: +1 (escalation) or -1 (de-escalation)
 * - strength: 0-1, how strong/confident is this signal (default 0.5)
 * - weight: base weight for this indicator type (from indicator library)
 * 
 * @param {Array} indicators - Escalation indicators (+)
 * @param {Array} counterIndicators - De-escalation indicators (-)
 * @returns {Object} Weights and net signal
 */
/**
 * Calculate indicator weights using granular per-indicator scoring
 * Now uses calibrated weights from the calibration loop when available
 * 
 * Each indicator contributes: direction × strength × weight
 * - direction: +1 (escalation) or -1 (de-escalation)
 * - strength: 0-1, how strong/confident is this signal (default 0.5)
 * - weight: calibrated weight (or base weight if no calibration data)
 * 
 * @param {Array} indicators - Escalation indicators (+)
 * @param {Array} counterIndicators - De-escalation indicators (-)
 * @param {boolean} useCalibrated - Whether to fetch calibrated weights (default true)
 * @returns {Object} Weights and net signal
 */
async function calculateIndicatorWeights(indicators, counterIndicators, useCalibrated = true) {
  let netDelta = 0;
  let escalationContribution = 0;
  let deescalationContribution = 0;
  const breakdown = [];
  
  // Process escalation indicators (direction = +1)
  for (const ind of indicators) {
    const direction = +1;
    const strength = Number(ind.strength ?? ind.confidence ?? 0.5) || 0.5;  // How strong is this signal
    const baseWeight = Number(ind.weight || ind.baseWeight || 0.05) || 0.05;  // Base weight for type
    
    // 🆕 Get calibrated weight if available
    let weight = baseWeight;
    if (useCalibrated && ind.type) {
      try {
        weight = await getCalibratedWeight(ind.type, baseWeight);
      } catch (e) {
        // Fall back to base weight
      }
    }
    
    const contribution = direction * strength * weight;
    netDelta += contribution;
    escalationContribution += Math.abs(contribution);
    
    breakdown.push({
      type: ind.type || 'escalation',
      direction,
      strength,
      baseWeight,
      weight,  // Calibrated weight (or base if not available)
      isCalibrated: weight !== baseWeight,
      contribution,
      description: ind.details || ind.description || 'Unknown'
    });
  }
  
  // Process de-escalation indicators (direction = -1)
  for (const ind of counterIndicators) {
    const direction = -1;
    const strength = Number(ind.strength ?? ind.confidence ?? 0.5) || 0.5;
    const baseWeight = Number(ind.weight || ind.baseWeight || 0.05) || 0.05;
    
    // 🆕 Get calibrated weight if available
    let weight = baseWeight;
    if (useCalibrated && ind.type) {
      try {
        weight = await getCalibratedWeight(ind.type, baseWeight);
      } catch (e) {
        // Fall back to base weight
      }
    }
    
    const contribution = direction * strength * weight;
    netDelta += contribution;
    deescalationContribution += Math.abs(contribution);
    
    breakdown.push({
      type: ind.type || 'deescalation',
      direction,
      strength,
      baseWeight,
      weight,
      isCalibrated: weight !== baseWeight,
      contribution,
      description: ind.details || ind.description || 'Unknown'
    });
  }
  
  // Clamp net signal to reasonable range (±50% max total adjustment)
  const netSignal = Math.max(-0.5, Math.min(0.5, netDelta));
  
  // Count how many indicators used calibrated weights
  const calibratedCount = breakdown.filter(b => b.isCalibrated).length;
  
  return {
    // Legacy fields (for backwards compatibility)
    escalationWeight: escalationContribution,
    deescalationWeight: deescalationContribution,
    
    // New granular fields
    netDelta,           // Raw sum before clamping
    netSignal,          // Clamped to ±0.5
    indicatorCount: indicators.length + counterIndicators.length,
    calibratedCount,    // 🆕 How many used calibrated weights
    breakdown,          // Per-indicator contributions
    
    // Summary stats
    avgStrength: breakdown.length > 0 
      ? breakdown.reduce((sum, b) => sum + b.strength, 0) / breakdown.length 
      : 0,
    dominantDirection: netDelta > 0.02 ? 'escalation' : netDelta < -0.02 ? 'deescalation' : 'neutral'
  };
}

/**
 * Format indicators for LLM prompt with granular scoring visible
 */
function formatIndicatorsForPrompt(indicators, counterIndicators) {
  let text = '';
  
  if (indicators.length > 0) {
    text += '📈 ESCALATION INDICATORS:\n';
    indicators.forEach((ind, i) => {
      const strength = ind.strength ?? ind.confidence ?? 0.5;
      const weight = ind.weight || ind.baseWeight || 0.05;
      const contribution = (strength * weight * 100).toFixed(1);
      const strengthLabel = strength >= 0.7 ? 'strong' : strength >= 0.4 ? 'moderate' : 'weak';
      
      text += `${i + 1}. [${ind.type}] ${ind.details || ind.description}\n`;
      text += `   Signal: ${strengthLabel} (${(strength * 100).toFixed(0)}%) | Contribution: +${contribution}%\n`;
    });
    text += '\n';
  }
  
  if (counterIndicators.length > 0) {
    text += '📉 DE-ESCALATION INDICATORS:\n';
    counterIndicators.forEach((ind, i) => {
      const strength = ind.strength ?? ind.confidence ?? 0.5;
      const weight = ind.weight || ind.baseWeight || 0.05;
      const contribution = (strength * weight * 100).toFixed(1);
      const strengthLabel = strength >= 0.7 ? 'strong' : strength >= 0.4 ? 'moderate' : 'weak';
      
      text += `${i + 1}. [${ind.type}] ${ind.details || ind.description}\n`;
      text += `   Signal: ${strengthLabel} (${(strength * 100).toFixed(0)}%) | Contribution: -${contribution}%\n`;
    });
  }
  
  return text || 'No indicators recorded.\n';
}

// ============================================================
// MATHEMATICAL FUSION ENGINE (Bayesian Backbone)
// Computes probability mathematically before LLM reasoning
// ============================================================

/**
 * Calculate liquidity factor - how much to trust the market price
 * Deep liquidity = high trust (factor ~1.0)
 * Thin liquidity = lower trust (factor ~0.7-0.9)
 */
function calculateLiquidityFactor(market) {
  const volume24h = market.volume24h || market.volume || 0;
  const liquidity = market.liquidity || 0;
  
  // Volume tiers (in USD)
  // > $100k = very liquid
  // $10k-$100k = moderate
  // < $10k = thin
  
  if (volume24h > 100000 || liquidity > 500000) {
    return 1.0;  // Very liquid - trust market fully
  } else if (volume24h > 10000 || liquidity > 50000) {
    return 0.95;  // Moderate liquidity
  } else if (volume24h > 1000 || liquidity > 5000) {
    return 0.90;  // Light liquidity
  } else {
    return 0.85;  // Thin liquidity - reduce trust in market
  }
}

/**
 * Calculate momentum - recent price movement direction and strength
 * Returns value between -0.10 and +0.10
 */
function calculateMomentum(market) {
  const currentPrice = market.outcomes?.[0]?.price ?? 0.5;
  const price24hAgo = market.price24hAgo ?? currentPrice;
  const price7dAgo = market.price7dAgo ?? currentPrice;
  
  // 24h momentum (weighted more)
  const momentum24h = currentPrice - price24hAgo;
  
  // 7d momentum (for trend confirmation)
  const momentum7d = currentPrice - price7dAgo;
  
  // Combine with 24h weighted more heavily
  const combinedMomentum = (momentum24h * 0.7) + (momentum7d * 0.3);
  
  // Cap at ±10%
  return Math.max(-0.10, Math.min(0.10, combinedMomentum));
}

/**
 * Classify OSINT signals as bullish/bearish for the market
 * Returns adjustment value between -0.15 and +0.15
 */
function calculateOsintSignal(relevantIntel) {
  if (!relevantIntel || relevantIntel.length === 0) {
    return 0;
  }
  
  let signalSum = 0;
  let weightSum = 0;
  
  for (const intel of relevantIntel) {
    // Use similarity as confidence weight
    const weight = intel.similarity || 0.5;
    
    // Check if intel has sentiment/signal classification
    const signal = intel.signal || intel.sentiment || 0;
    
    // If no explicit signal, estimate from source reliability
    const reliability = intel.reliability || 0.5;
    
    signalSum += signal * weight * reliability;
    weightSum += weight;
  }
  
  if (weightSum === 0) return 0;
  
  const avgSignal = signalSum / weightSum;
  
  // Cap at ±15%
  return Math.max(-0.15, Math.min(0.15, avgSignal));
}

/**
 * CORE: Compute mathematical probability using Bayesian fusion
 * 
 * Formula:
 *   p = baseline + indicators + osintSignal
 *   p = p * liquidityFactor
 *   p = p + momentum
 *   p = clamp(p, 0.01, 0.99)
 */
function computeMathProbability(params) {
  const {
    polymarketBaseline,  // 0.0 - 1.0
    indicatorWeights,    // { netSignal, netDelta, breakdown, avgStrength, dominantDirection }
    market,              // Full market object for liquidity/momentum
    relevantIntel = []   // OSINT for signal analysis
  } = params;
  
  // Start with Polymarket baseline
  let p = polymarketBaseline;
  
  // Step 1: Apply indicator adjustment (using granular netSignal)
  // netSignal is already clamped to ±0.5
  // Scale by average strength to weight confident indicators more
  const avgStrength = indicatorWeights?.avgStrength || 0.5;
  const rawIndicatorAdjustment = indicatorWeights?.netSignal || 0;
  const indicatorAdjustment = rawIndicatorAdjustment * (0.5 + avgStrength * 0.5);  // Scale by confidence
  p += indicatorAdjustment;
  
  // Step 2: Calculate and apply liquidity factor
  const liquidityFactor = calculateLiquidityFactor(market);
  
  // If market is illiquid, blend toward 50% (less certain)
  // This implements ChatGPT's suggestion: p = liquidityTrust * p + (1 - liquidityTrust) * 0.5
  const liquidityTrust = liquidityFactor;
  p = liquidityTrust * p + (1 - liquidityTrust) * 0.5;
  
  // Step 3: Apply momentum
  const momentum = calculateMomentum(market);
  p += momentum;
  
  // Step 4: Apply OSINT signal (if available)
  const osintSignal = calculateOsintSignal(relevantIntel);
  p += osintSignal;
  
  // Step 5: Clamp to valid probability range
  p = Math.max(0.01, Math.min(0.99, p));
  
  // Return detailed breakdown
  return {
    probability: p,
    probabilityPct: Math.round(p * 100),
    breakdown: {
      // Polymarket baseline
      baseline: polymarketBaseline,
      baselinePct: Math.round(polymarketBaseline * 100),
      
      // Indicator adjustment (granular)
      indicatorAdjustment,
      indicatorAdjustmentPct: Math.round(indicatorAdjustment * 100),
      indicatorNetDelta: indicatorWeights?.netDelta || 0,
      indicatorAvgStrength: avgStrength,
      indicatorDirection: indicatorWeights?.dominantDirection || 'neutral',
      indicatorCount: indicatorWeights?.indicatorCount || 0,
      
      // Liquidity
      liquidityFactor,
      liquidityTrust,
      
      // Momentum
      momentum,
      momentumPct: Math.round(momentum * 100),
      
      // OSINT signal
      osintSignal,
      osintSignalPct: Math.round(osintSignal * 100)
    },
    
    // Include full indicator breakdown for transparency
    indicatorBreakdown: indicatorWeights?.breakdown || []
  };
}

/**
 * Check if market divergence exceeds threshold
 * Returns divergence info and whether review is triggered
 */
function checkDivergence(aieProbability, polymarketBaseline, threshold = 0.15) {
  const divergence = Math.abs(aieProbability - polymarketBaseline);
  const direction = aieProbability > polymarketBaseline ? 'bullish' : 'bearish';
  
  return {
    divergence,
    divergencePct: Math.round(divergence * 100),
    direction,
    triggerReview: divergence >= threshold,
    severity: divergence >= 0.25 ? 'high' : divergence >= 0.15 ? 'medium' : 'low'
  };
}

// ============================================================
// DIVERGENCE MONITOR - Scan markets for AIE vs Polymarket gaps
// ============================================================

exports.getDivergenceAlerts = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    // Require admin for divergence alerts
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized - admin only" });
    }
    
    const { threshold = 15, region = null } = req.query;
    const thresholdPct = parseInt(threshold);
    
    const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];
    const alerts = [];
    const stats = { total: 0, assessed: 0, divergent: 0, byRegion: {} };
    
    for (const r of regions) {
      stats.byRegion[r] = { total: 0, assessed: 0, divergent: 0 };
      
      try {
        const marketsSnap = await getDb().ref(`polymarketMarkets/${r}`).once('value');
        const markets = marketsSnap.val() || {};
        
        for (const [id, market] of Object.entries(markets)) {
          stats.total++;
          stats.byRegion[r].total++;
          
          if (!market.assessment) continue;
          
          stats.assessed++;
          stats.byRegion[r].assessed++;
          
          // Support both field names for backwards compatibility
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
    
    // Sort by divergence (highest first)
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
// AUTO DEEP REVIEW - Generate deep assessment for high-divergence markets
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
    
    const { threshold = 20, maxReviews = 5 } = req.body || req.query;
    const thresholdPct = parseInt(threshold);
    const maxReviewCount = Math.min(parseInt(maxReviews), 10);
    
    const openai = getOpenAI();
    const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];
    
    // First, find high-divergence markets
    const candidates = [];
    
    for (const r of regions) {
      try {
        const marketsSnap = await getDb().ref(`polymarketMarkets/${r}`).once('value');
        const markets = marketsSnap.val() || {};
        
        for (const [id, market] of Object.entries(markets)) {
          if (!market.assessment || market.resolution) continue;
          
          // Support both field names for backwards compatibility
          const aieProbability = market.assessment.probability ?? market.assessment.assessedProbability;
          const polyProbability = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
          const divergence = Math.abs(aieProbability - polyProbability);
          
          // Check if already has fresh deep assessment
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
    
    // Sort by divergence and take top N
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
        
        const deepAssessment = await generateDeepAssessment(market, region, openai);
        await getDb().ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
        
        results.reviewed++;
        results.generated.push({
          region,
          slug: market.slug,
          originalDivergence: divergence,
          newProbability: deepAssessment.probability,
          newDivergence: Math.abs(deepAssessment.probability - Math.round((market.outcomes?.[0]?.price || 0.5) * 100))
        });
        
        // Rate limit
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
// END MATHEMATICAL FUSION ENGINE
// ============================================================

// ============================================================
// CALIBRATION LOOP - Self-Improving System
// Tracks prediction accuracy and adjusts indicator weights
// ============================================================

/**
 * Save a prediction snapshot for later calibration
 * Called every time an assessment is generated
 */
/**
 * Save a complete prediction snapshot for backtesting and calibration
 * This captures EVERYTHING the model "saw" at assessment time
 * 
 * @param {string} region - Region code
 * @param {string} marketSlug - Market identifier
 * @param {Object} assessment - The assessment result
 * @param {Object} context - Additional context (market, OSINT, indicators used)
 */
async function savePredictionSnapshot(region, marketSlug, assessment, context = {}) {
  try {
    const timestamp = Date.now();
    
    // Build comprehensive snapshot for backtesting
    const snapshot = {
      // ============ CORE PREDICTION ============
      finalProbability: assessment.probability ?? assessment.assessedProbability,
      confidence: assessment.confidence || 'medium',
      
      // Math components (if using hybrid model)
      mathProbability: assessment.mathProbability || null,
      llmAdjustment: assessment.llmAdjustment || 0,
      polymarketBaseline: assessment.polymarketBaseline || context.market?.outcomes?.[0]?.price * 100 || null,
      
      // ============ MARKET STATE AT ASSESSMENT ============
      marketState: {
        question: context.market?.question || null,
        slug: marketSlug,
        polymarketPrice: context.market?.outcomes?.[0]?.price || null,
        volume: context.market?.volume || null,
        endDate: context.market?.endDate || null,
        category: context.market?.category || null
      },
      
      // ============ OSINT USED (for time-pure backtesting) ============
      osintUsed: (context.osintPackets || []).slice(0, 20).map(p => ({
        id: p.id || null,
        source: p.source,
        headline: p.headline || p.snippet?.substring(0, 100),
        timestamp: p.timestamp || p.createdAt,
        reliability: p.reliability,
        direction: p.direction
      })),
      osintCount: context.osintPackets?.length || 0,
      osintCutoffTime: context.osintCutoffTime || timestamp,
      
      // ============ INDICATORS ACTIVE AT ASSESSMENT ============
      indicatorsUsed: (context.indicators || []).slice(0, 30).map(ind => ({
        type: ind.type,
        direction: ind.direction,
        confidence: ind.confidence,
        weight: ind.weight || ind.baseWeight,
        details: ind.details?.substring(0, 150),
        extractedAt: ind.extractedAt || ind.createdAt,
        source: ind.source
      })),
      indicatorCount: context.indicators?.length || 0,
      indicatorBreakdown: assessment.indicatorBreakdown || [],
      indicatorSummary: assessment.indicatorSummary || {},
      
      // ============ LLM REASONING (for analysis) ============
      reasoning: assessment.reasoning || assessment.narrative?.substring(0, 500) || null,
      keyFactors: assessment.keyFactors || assessment.drivers || [],
      scenarioAnalysis: assessment.scenarios || null,
      
      // ============ MATH BREAKDOWN ============
      mathBreakdown: assessment.mathBreakdown || {},
      
      // ============ METADATA ============
      timestamp,
      assessedAt: new Date(timestamp).toISOString(),
      model: assessment.model || 'gpt-4o',
      version: '2.0', // Version with full snapshot
      assessmentMode: assessment.assessmentMode || context.assessmentMode || 'auto',
      region,
      
      // ============ DATA QUALITY METRICS ============
      dataQuality: {
        osintFreshness: calculateFreshness(context.osintPackets, timestamp),
        indicatorCoverage: context.indicators?.length > 10 ? 'good' : context.indicators?.length > 3 ? 'moderate' : 'limited',
        hasRecentOsint: (context.osintPackets || []).some(p => (timestamp - (p.timestamp || 0)) < 24 * 60 * 60 * 1000),
        dataScore: calculateDataScore(context)
      },
      
      // ============ FOR CALIBRATION LATER ============
      // These get filled in when market resolves
      resolution: null,
      resolvedAt: null,
      brierScore: null,
      wasCorrect: null
    };
    
    // Save timestamped snapshot (for history)
    await getDb().ref(`predictionSnapshots/${region}/${marketSlug}/${timestamp}`).set(snapshot);
    
    // Update "latest" pointer for quick access
    await getDb().ref(`predictionSnapshots/${region}/${marketSlug}/latest`).set(snapshot);
    
    // Also index by date for efficient querying
    const dateKey = new Date(timestamp).toISOString().split('T')[0];
    await getDb().ref(`snapshotIndex/${region}/${dateKey}/${marketSlug}`).set({
      timestamp,
      probability: snapshot.finalProbability,
      confidence: snapshot.confidence
    });
    
    logger.info(`📸 Saved prediction snapshot for ${region}/${marketSlug}: ${snapshot.finalProbability}% (${snapshot.osintCount} OSINT, ${snapshot.indicatorCount} indicators)`);
    return snapshot;
    
  } catch (error) {
    logger.warn(`Failed to save prediction snapshot: ${error.message}`);
    return null;
  }
}

/**
 * Calculate average freshness of OSINT packets (hours)
 */
function calculateFreshness(osintPackets, now) {
  if (!osintPackets || osintPackets.length === 0) return null;
  
  const ages = osintPackets.map(p => {
    const ts = p.timestamp || p.createdAt || 0;
    return (now - ts) / (1000 * 60 * 60); // hours
  }).filter(a => a > 0 && a < 10000); // Filter invalid
  
  if (ages.length === 0) return null;
  return Math.round(ages.reduce((a, b) => a + b, 0) / ages.length);
}

/**
 * Calculate overall data quality score (0-100)
 */
function calculateDataScore(context) {
  let score = 50; // Base score
  
  const osintCount = context.osintPackets?.length || 0;
  const indicatorCount = context.indicators?.length || 0;
  
  // OSINT contribution (up to +25)
  if (osintCount >= 20) score += 25;
  else if (osintCount >= 10) score += 20;
  else if (osintCount >= 5) score += 15;
  else if (osintCount >= 1) score += 5;
  
  // Indicator contribution (up to +25)
  if (indicatorCount >= 15) score += 25;
  else if (indicatorCount >= 10) score += 20;
  else if (indicatorCount >= 5) score += 15;
  else if (indicatorCount >= 1) score += 5;
  
  return Math.min(100, score);
}

// ============================================================
// META-CALIBRATOR SYSTEM
// Learns from resolved predictions to calibrate future probabilities
// ============================================================

/**
 * Calibration bucket definitions
 * Each bucket tracks: predicted count, actual YES count, calibration adjustment
 */
const CALIBRATION_BUCKETS = [
  { name: 'bucket_0_10', min: 0, max: 10, midpoint: 5 },
  { name: 'bucket_10_20', min: 10, max: 20, midpoint: 15 },
  { name: 'bucket_20_30', min: 20, max: 30, midpoint: 25 },
  { name: 'bucket_30_40', min: 30, max: 40, midpoint: 35 },
  { name: 'bucket_40_50', min: 40, max: 50, midpoint: 45 },
  { name: 'bucket_50_60', min: 50, max: 60, midpoint: 55 },
  { name: 'bucket_60_70', min: 60, max: 70, midpoint: 65 },
  { name: 'bucket_70_80', min: 70, max: 80, midpoint: 75 },
  { name: 'bucket_80_90', min: 80, max: 90, midpoint: 85 },
  { name: 'bucket_90_100', min: 90, max: 100, midpoint: 95 }
];

/**
 * Get the calibration bucket for a probability
 */
function getCalibrationBucket(probability) {
  for (const bucket of CALIBRATION_BUCKETS) {
    if (probability >= bucket.min && probability < bucket.max) {
      return bucket;
    }
  }
  // Handle edge case of exactly 100%
  return CALIBRATION_BUCKETS[CALIBRATION_BUCKETS.length - 1];
}

/**
 * Build/update calibration model from resolved prediction snapshots
 * Uses histogram binning method for interpretability
 * 
 * @param {string} region - Region to build calibration for (or 'global' for all)
 * @returns {Object} Calibration model with per-bucket adjustments
 */
async function buildCalibrationModel(region = 'global') {
  const db = getDb();
  
  // Initialize empty calibration model
  const model = {
    region,
    buckets: {},
    totalSamples: 0,
    lastUpdated: Date.now(),
    method: 'histogram_binning',
    plattParams: null // Will add Platt scaling if enough data
  };
  
  // Initialize buckets
  for (const bucket of CALIBRATION_BUCKETS) {
    model.buckets[bucket.name] = {
      min: bucket.min,
      max: bucket.max,
      midpoint: bucket.midpoint,
      predictedCount: 0,
      actualYesCount: 0,
      actualRate: null,
      adjustment: 0,
      confidence: 'low'
    };
  }
  
  // Collect resolved snapshots
  const regions = region === 'global' 
    ? ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 'yemen']
    : [region];
  
  const allSnapshots = [];
  
  for (const r of regions) {
    try {
      const snap = await db.ref(`predictionSnapshots/${r}`).once('value');
      const markets = snap.val() || {};
      
      for (const [slug, marketData] of Object.entries(markets)) {
        // Get all timestamped snapshots (not just 'latest')
        for (const [key, snapshot] of Object.entries(marketData)) {
          if (key === 'latest') continue;
          
          // Only use resolved snapshots with valid data
          if (snapshot.resolution && snapshot.finalProbability !== null && snapshot.finalProbability !== undefined) {
            allSnapshots.push({
              region: r,
              marketSlug: slug,
              probability: snapshot.finalProbability,
              outcome: snapshot.actualOutcome || (snapshot.resolution === 'YES'),
              brierScore: snapshot.brierScore,
              timestamp: snapshot.timestamp
            });
          }
        }
      }
    } catch (e) {
      logger.warn(`Error loading snapshots for ${r}:`, e.message);
    }
  }
  
  logger.info(`Building calibration model from ${allSnapshots.length} resolved snapshots`);
  model.totalSamples = allSnapshots.length;
  
  if (allSnapshots.length < 10) {
    logger.warn('Insufficient data for calibration (<10 resolved snapshots)');
    model.status = 'insufficient_data';
    return model;
  }
  
  // Populate buckets
  for (const snapshot of allSnapshots) {
    const bucket = getCalibrationBucket(snapshot.probability);
    const bucketData = model.buckets[bucket.name];
    
    bucketData.predictedCount++;
    if (snapshot.outcome) {
      bucketData.actualYesCount++;
    }
  }
  
  // Calculate actual rates and adjustments
  for (const bucket of CALIBRATION_BUCKETS) {
    const b = model.buckets[bucket.name];
    
    if (b.predictedCount > 0) {
      b.actualRate = Math.round((b.actualYesCount / b.predictedCount) * 100);
      b.adjustment = b.actualRate - bucket.midpoint;
      
      // Confidence based on sample size
      if (b.predictedCount >= 20) {
        b.confidence = 'high';
      } else if (b.predictedCount >= 10) {
        b.confidence = 'medium';
      } else if (b.predictedCount >= 5) {
        b.confidence = 'low';
      } else {
        b.confidence = 'very_low';
      }
    }
  }
  
  // Try Platt scaling if we have enough data
  if (allSnapshots.length >= 30) {
    model.plattParams = fitPlattScaling(allSnapshots);
  }
  
  model.status = 'ready';
  
  // Save to database
  await db.ref(`calibration/${region}/model`).set(model);
  logger.info(`Calibration model saved for ${region}: ${model.totalSamples} samples`);
  
  return model;
}

/**
 * Fit Platt scaling parameters using logistic regression
 * p_calibrated = 1 / (1 + exp(A * p_raw + B))
 * 
 * Uses simple gradient descent to find A, B
 */
function fitPlattScaling(snapshots) {
  // Convert to arrays
  const predictions = snapshots.map(s => s.probability / 100); // 0-1
  const outcomes = snapshots.map(s => s.outcome ? 1 : 0);
  
  // Initialize parameters
  let A = 0;
  let B = 0;
  const learningRate = 0.1;
  const iterations = 1000;
  
  // Gradient descent
  for (let iter = 0; iter < iterations; iter++) {
    let gradA = 0;
    let gradB = 0;
    
    for (let i = 0; i < predictions.length; i++) {
      const p = predictions[i];
      const y = outcomes[i];
      const sigmoid = 1 / (1 + Math.exp(-(A * p + B)));
      const error = sigmoid - y;
      
      gradA += error * p;
      gradB += error;
    }
    
    gradA /= predictions.length;
    gradB /= predictions.length;
    
    A -= learningRate * gradA;
    B -= learningRate * gradB;
  }
  
  // Calculate calibration error with fitted params
  let totalError = 0;
  for (let i = 0; i < predictions.length; i++) {
    const calibrated = 1 / (1 + Math.exp(-(A * predictions[i] + B)));
    totalError += Math.pow(calibrated - outcomes[i], 2);
  }
  const mse = totalError / predictions.length;
  
  return {
    A: A,
    B: B,
    mse: mse,
    samples: predictions.length
  };
}

/**
 * Apply calibration to a raw probability
 * 
 * @param {number} rawProbability - Raw probability (0-100)
 * @param {Object} calibrationModel - Calibration model from buildCalibrationModel
 * @param {string} method - 'histogram' or 'platt'
 * @returns {Object} { calibrated, adjustment, confidence, method }
 */
function applyCalibration(rawProbability, calibrationModel, method = 'histogram') {
  if (!calibrationModel || calibrationModel.status !== 'ready') {
    return {
      calibrated: rawProbability,
      adjustment: 0,
      confidence: 'none',
      method: 'uncalibrated',
      reason: 'No calibration model available'
    };
  }
  
  // Platt scaling method
  if (method === 'platt' && calibrationModel.plattParams) {
    const { A, B } = calibrationModel.plattParams;
    const p = rawProbability / 100;
    const calibratedRaw = 1 / (1 + Math.exp(-(A * p + B)));
    const calibrated = Math.round(calibratedRaw * 100);
    
    return {
      calibrated: Math.max(1, Math.min(99, calibrated)),
      adjustment: calibrated - rawProbability,
      confidence: calibrationModel.plattParams.samples >= 50 ? 'high' : 'medium',
      method: 'platt_scaling',
      plattParams: { A, B }
    };
  }
  
  // Histogram binning method (default)
  const bucket = getCalibrationBucket(rawProbability);
  const bucketData = calibrationModel.buckets[bucket.name];
  
  if (!bucketData || bucketData.predictedCount === 0) {
    return {
      calibrated: rawProbability,
      adjustment: 0,
      confidence: 'none',
      method: 'histogram_no_data',
      reason: `No data for ${bucket.name} bucket`
    };
  }
  
  // Apply adjustment (but dampen it based on confidence)
  let adjustmentFactor = 1.0;
  if (bucketData.confidence === 'low') adjustmentFactor = 0.5;
  else if (bucketData.confidence === 'very_low') adjustmentFactor = 0.25;
  else if (bucketData.confidence === 'medium') adjustmentFactor = 0.75;
  
  const dampedAdjustment = Math.round(bucketData.adjustment * adjustmentFactor);
  const calibrated = Math.max(1, Math.min(99, rawProbability + dampedAdjustment));
  
  return {
    calibrated,
    adjustment: dampedAdjustment,
    rawAdjustment: bucketData.adjustment,
    confidence: bucketData.confidence,
    method: 'histogram_binning',
    bucket: bucket.name,
    bucketStats: {
      predicted: bucketData.predictedCount,
      actualYes: bucketData.actualYesCount,
      actualRate: bucketData.actualRate
    }
  };
}

/**
 * Get the current calibration model for a region
 */
async function getCalibrationModel(region = 'global') {
  const db = getDb();
  const snap = await db.ref(`calibration/${region}/model`).once('value');
  return snap.val();
}

/**
 * HTTP Endpoint: Build/rebuild calibration model
 */
exports.buildCalibration = onRequest({
  timeoutSeconds: 120
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region || 'global';
  
  try {
    logger.info(`Building calibration model for ${region}...`);
    const model = await buildCalibrationModel(region);
    
    res.json({
      ok: true,
      region,
      model: {
        status: model.status,
        totalSamples: model.totalSamples,
        method: model.method,
        buckets: model.buckets,
        plattParams: model.plattParams,
        lastUpdated: model.lastUpdated
      }
    });
  } catch (error) {
    logger.error('Error building calibration:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * HTTP Endpoint: Get calibration model and stats
 */
exports.getCalibration = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || 'global';
  
  try {
    const model = await getCalibrationModel(region);
    
    if (!model) {
      return res.json({
        ok: true,
        region,
        status: 'no_model',
        message: 'No calibration model found. Run buildCalibration first.'
      });
    }
    
    // Calculate summary stats
    const bucketStats = Object.values(model.buckets || {});
    const withData = bucketStats.filter(b => b.predictedCount > 0);
    
    const summary = {
      totalBuckets: bucketStats.length,
      bucketsWithData: withData.length,
      avgAdjustment: withData.length > 0 
        ? Math.round(withData.reduce((sum, b) => sum + Math.abs(b.adjustment), 0) / withData.length)
        : 0,
      overconfidentBuckets: withData.filter(b => b.adjustment < -5).length,
      underconfidentBuckets: withData.filter(b => b.adjustment > 5).length,
      wellCalibratedBuckets: withData.filter(b => Math.abs(b.adjustment) <= 5).length
    };
    
    res.json({
      ok: true,
      region,
      model,
      summary
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * HTTP Endpoint: Apply calibration to a probability
 */
exports.calibrateProbability = onRequest({
  timeoutSeconds: 10
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const probability = parseFloat(req.query.probability || req.body?.probability);
  const region = req.query.region || req.body?.region || 'global';
  const method = req.query.method || req.body?.method || 'histogram';
  
  if (isNaN(probability) || probability < 0 || probability > 100) {
    return res.status(400).json({ error: 'Invalid probability (must be 0-100)' });
  }
  
  try {
    const model = await getCalibrationModel(region);
    const result = applyCalibration(probability, model, method);
    
    res.json({
      ok: true,
      raw: probability,
      ...result
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * SCHEDULED: Weekly calibration model rebuild
 * Runs every Sunday at 8 AM UTC
 */
exports.scheduledCalibrationRebuild = onSchedule({
  schedule: "0 8 * * 0", // Sunday at 8 AM UTC
  timeZone: "UTC",
  timeoutSeconds: 300
}, async (event) => {
  logger.info("🔄 Starting scheduled calibration model rebuild...");
  
  const regions = ['global', 'ukraine', 'gaza', 'israel', 'iran', 'china'];
  const results = {};
  
  for (const region of regions) {
    try {
      const model = await buildCalibrationModel(region);
      results[region] = {
        status: model.status,
        samples: model.totalSamples
      };
      logger.info(`✅ ${region}: ${model.totalSamples} samples, status: ${model.status}`);
    } catch (error) {
      results[region] = { status: 'error', error: error.message };
      logger.error(`❌ ${region}: ${error.message}`);
    }
  }
  
  // Log results
  await getDb().ref(`calibration_rebuild_logs/${new Date().toISOString().split('T')[0]}`).set({
    timestamp: Date.now(),
    results
  });
  
  logger.info("✅ Scheduled calibration rebuild complete");
});

// ============================================================
// UNCERTAINTY QUANTIFICATION SYSTEM
// Estimates epistemic (model) and aleatoric (inherent) uncertainty
// ============================================================

/**
 * Run multiple LLM samples to estimate uncertainty
 * 
 * @param {Object} market - Market object
 * @param {string} region - Region code
 * @param {Object} context - Assessment context (intel, indicators, etc.)
 * @param {Object} openai - OpenAI client
 * @param {number} numSamples - Number of samples to run (default 5)
 * @returns {Object} Uncertainty metrics
 */
async function quantifyUncertainty(market, region, context, openai, numSamples = 5) {
  const temperatures = [0.2, 0.4, 0.6, 0.8, 1.0].slice(0, numSamples);
  const samples = [];
  
  // Build a simplified prompt for sampling
  const prompt = buildUncertaintySamplingPrompt(market, context);
  
  // Run parallel samples at different temperatures
  const samplePromises = temperatures.map(async (temp, idx) => {
    try {
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini", // Use mini for speed/cost on samples
        messages: [{ role: "user", content: prompt }],
        temperature: temp,
        max_tokens: 300
      });
      
      const text = response.choices[0]?.message?.content || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          temperature: temp,
          probability: parsed.probability,
          confidence: parsed.confidence,
          success: true
        };
      }
      return { temperature: temp, success: false };
    } catch (e) {
      return { temperature: temp, success: false, error: e.message };
    }
  });
  
  const results = await Promise.all(samplePromises);
  const validSamples = results.filter(r => r.success && r.probability >= 0 && r.probability <= 100);
  
  if (validSamples.length < 2) {
    return {
      available: false,
      reason: 'Insufficient valid samples',
      samplesAttempted: numSamples,
      samplesValid: validSamples.length
    };
  }
  
  // Calculate statistics
  const probs = validSamples.map(s => s.probability);
  const mean = probs.reduce((a, b) => a + b, 0) / probs.length;
  const variance = probs.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / probs.length;
  const stdDev = Math.sqrt(variance);
  const min = Math.min(...probs);
  const max = Math.max(...probs);
  const range = max - min;
  
  // Calculate entropy (measure of spread/uncertainty)
  // Higher entropy = more uncertain
  const normalizedProbs = probs.map(p => p / 100);
  const entropy = -normalizedProbs.reduce((sum, p) => {
    if (p > 0 && p < 1) {
      return sum + (p * Math.log2(p) + (1-p) * Math.log2(1-p));
    }
    return sum;
  }, 0) / probs.length;
  
  // Classify uncertainty level
  let uncertaintyLevel;
  if (stdDev < 3) {
    uncertaintyLevel = 'low';
  } else if (stdDev < 7) {
    uncertaintyLevel = 'moderate';
  } else if (stdDev < 12) {
    uncertaintyLevel = 'high';
  } else {
    uncertaintyLevel = 'very_high';
  }
  
  // Calculate confidence interval (95%)
  const ci95 = {
    lower: Math.max(0, Math.round(mean - 1.96 * stdDev)),
    upper: Math.min(100, Math.round(mean + 1.96 * stdDev))
  };
  
  // Epistemic uncertainty (from model disagreement across temperatures)
  // High variance across temperatures = high epistemic uncertainty
  const epistemicUncertainty = stdDev;
  
  // Aleatoric uncertainty (from confidence ratings and data quality)
  const confidenceScores = validSamples.map(s => {
    if (s.confidence === 'high') return 1;
    if (s.confidence === 'medium') return 0.5;
    return 0.25;
  });
  const avgConfidence = confidenceScores.reduce((a, b) => a + b, 0) / confidenceScores.length;
  const aleatoricUncertainty = (1 - avgConfidence) * 20; // Scale to roughly match epistemic
  
  // Combined uncertainty score (0-100, higher = more uncertain)
  const combinedUncertainty = Math.min(100, Math.round(
    (epistemicUncertainty * 2) + (aleatoricUncertainty * 1.5) + (range * 0.5)
  ));
  
  return {
    available: true,
    
    // Core statistics
    mean: Math.round(mean * 10) / 10,
    stdDev: Math.round(stdDev * 10) / 10,
    variance: Math.round(variance * 10) / 10,
    min,
    max,
    range,
    
    // Confidence interval
    ci95,
    
    // Uncertainty breakdown
    epistemicUncertainty: Math.round(epistemicUncertainty * 10) / 10,
    aleatoricUncertainty: Math.round(aleatoricUncertainty * 10) / 10,
    combinedUncertainty,
    uncertaintyLevel,
    
    // Entropy
    entropy: Math.round(entropy * 100) / 100,
    
    // Sample details
    samples: validSamples,
    samplesValid: validSamples.length,
    samplesAttempted: numSamples,
    
    // Recommendations
    recommendation: getUncertaintyRecommendation(uncertaintyLevel, epistemicUncertainty, aleatoricUncertainty)
  };
}

/**
 * Build a simplified prompt for uncertainty sampling
 */
function buildUncertaintySamplingPrompt(market, context) {
  const indicatorSummary = (context.indicators || []).slice(0, 5).map(ind => 
    `- ${ind.type}: ${ind.direction}`
  ).join('\n');
  
  const osintSummary = (context.osintPackets || []).slice(0, 3).map(p =>
    `- ${p.source}: ${p.headline?.substring(0, 80) || 'No headline'}`
  ).join('\n');
  
  return `Quick probability assessment for prediction market.

QUESTION: ${market.question}

KEY INDICATORS:
${indicatorSummary || 'None available'}

RECENT INTEL:
${osintSummary || 'None available'}

POLYMARKET PRICE: ${market.outcomes?.[0]?.price ? Math.round(market.outcomes[0].price * 100) + '%' : 'Unknown'}

Respond with JSON only:
{
  "probability": <0-100>,
  "confidence": "<low|medium|high>",
  "brief": "<one sentence reasoning>"
}`;
}

/**
 * Get recommendation based on uncertainty analysis
 */
function getUncertaintyRecommendation(level, epistemic, aleatoric) {
  if (level === 'very_high') {
    if (epistemic > aleatoric) {
      return 'Very high model uncertainty. Consider gathering more data or waiting for clearer signals.';
    }
    return 'Very high inherent uncertainty. This market may be fundamentally unpredictable.';
  }
  
  if (level === 'high') {
    if (epistemic > aleatoric) {
      return 'High epistemic uncertainty. More intelligence data could reduce uncertainty.';
    }
    return 'High aleatoric uncertainty. Event outcome is inherently uncertain.';
  }
  
  if (level === 'moderate') {
    return 'Moderate uncertainty. Prediction is reasonably reliable but monitor for changes.';
  }
  
  return 'Low uncertainty. Model is confident in this prediction.';
}

/**
 * Calculate indicator agreement/disagreement
 * Higher disagreement = higher uncertainty
 */
function calculateIndicatorDisagreement(indicators, counterIndicators) {
  const escCount = indicators?.length || 0;
  const deescCount = counterIndicators?.length || 0;
  const total = escCount + deescCount;
  
  if (total === 0) {
    return { disagreement: 0.5, reason: 'No indicators available' };
  }
  
  // Perfect agreement = all pointing same direction
  // Perfect disagreement = 50/50 split
  const balance = Math.min(escCount, deescCount) / Math.max(escCount, deescCount, 1);
  
  return {
    disagreement: balance, // 0 = full agreement, 1 = full disagreement
    escalation: escCount,
    deescalation: deescCount,
    dominant: escCount > deescCount ? 'escalation' : (deescCount > escCount ? 'deescalation' : 'neutral')
  };
}

/**
 * HTTP Endpoint: Run uncertainty quantification for a market
 */
exports.quantifyMarketUncertainty = onRequest({
  timeoutSeconds: 60,
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region;
  const marketSlug = req.query.marketSlug || req.body?.marketSlug;
  const numSamples = parseInt(req.query.samples || req.body?.samples || '5');
  
  if (!region || !marketSlug) {
    return res.status(400).json({ error: 'Missing region or marketSlug' });
  }
  
  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const db = getDb();
    
    // Get market data
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketSlug}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }
    
    // Get context data
    const osintSnap = await db.ref(`osint_packets/${region}/packets`).orderByChild('timestamp').limitToLast(10).once('value');
    const osintPackets = Object.values(osintSnap.val() || {});
    
    const indSnap = await db.ref(`indicators/${region}/_auto`).once('value');
    const indicators = Object.values(indSnap.val() || {});
    
    const counterIndSnap = await db.ref(`indicators/${region}/_global`).once('value');
    const counterIndicators = Object.values(counterIndSnap.val() || {}).filter(i => i.direction === 'deescalation');
    
    const context = {
      osintPackets,
      indicators,
      counterIndicators
    };
    
    // Run uncertainty quantification
    const uncertainty = await quantifyUncertainty(market, region, context, openai, numSamples);
    
    // Also calculate indicator disagreement
    const indicatorDisagreement = calculateIndicatorDisagreement(indicators, counterIndicators);
    
    // Save uncertainty analysis
    await db.ref(`uncertaintyAnalysis/${region}/${marketSlug}`).set({
      timestamp: Date.now(),
      marketQuestion: market.question,
      ...uncertainty,
      indicatorDisagreement
    });
    
    res.json({
      ok: true,
      region,
      marketSlug,
      marketQuestion: market.question,
      uncertainty,
      indicatorDisagreement
    });
    
  } catch (error) {
    logger.error('Uncertainty quantification error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Quick uncertainty check (without full sampling)
 * Uses heuristics based on available data
 */
function quickUncertaintyEstimate(context, assessment) {
  let uncertaintyScore = 30; // Base uncertainty
  const factors = [];
  
  // Factor 1: Data availability
  const osintCount = context.osintPackets?.length || 0;
  const indicatorCount = (context.indicators?.length || 0) + (context.counterIndicators?.length || 0);
  
  if (osintCount < 3) {
    uncertaintyScore += 15;
    factors.push('Limited OSINT data');
  }
  if (indicatorCount < 3) {
    uncertaintyScore += 10;
    factors.push('Few indicators available');
  }
  
  // Factor 2: Data freshness
  const freshOsint = (context.osintPackets || []).filter(p => 
    (Date.now() - (p.timestamp || 0)) < 48 * 60 * 60 * 1000
  ).length;
  
  if (freshOsint < 2) {
    uncertaintyScore += 10;
    factors.push('No recent intelligence');
  }
  
  // Factor 3: Indicator disagreement
  const escCount = context.indicators?.length || 0;
  const deescCount = context.counterIndicators?.length || 0;
  
  if (escCount > 0 && deescCount > 0) {
    const balance = Math.min(escCount, deescCount) / Math.max(escCount, deescCount);
    if (balance > 0.5) {
      uncertaintyScore += 15;
      factors.push('Conflicting indicators');
    }
  }
  
  // Factor 4: Divergence from market
  if (assessment?.divergence && Math.abs(assessment.divergence) > 15) {
    uncertaintyScore += 10;
    factors.push('Large divergence from market');
  }
  
  // Factor 5: Probability near 50%
  const prob = assessment?.probability || 50;
  if (prob > 40 && prob < 60) {
    uncertaintyScore += 10;
    factors.push('Probability near 50% (high inherent uncertainty)');
  }
  
  // Cap at 100
  uncertaintyScore = Math.min(100, uncertaintyScore);
  
  // Classify level
  let level;
  if (uncertaintyScore < 35) level = 'low';
  else if (uncertaintyScore < 50) level = 'moderate';
  else if (uncertaintyScore < 70) level = 'high';
  else level = 'very_high';
  
  return {
    score: uncertaintyScore,
    level,
    factors,
    method: 'heuristic'
  };
}

/**
 * HTTP Endpoint: List markets for a region (for UI autocomplete)
 */
exports.listMarketsForRegion = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || 'ukraine';
  const limit = parseInt(req.query.limit || '50');
  
  try {
    const db = getDb();
    const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = snap.val() || {};
    
    const marketList = Object.entries(markets).map(([slug, market]) => ({
      slug,
      question: market.question,
      probability: market.outcomes?.[0]?.price ? Math.round(market.outcomes[0].price * 100) : null,
      hasAssessment: !!market.assessment,
      endDate: market.endDate
    })).slice(0, limit);
    
    res.json({
      ok: true,
      region,
      count: marketList.length,
      markets: marketList
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// REGIME DETECTION SYSTEM
// Classifies conflict phase to adjust model behavior
// ============================================================

/**
 * Regime definitions with characteristics and model adjustments
 */
const REGIME_DEFINITIONS = {
  active_conflict: {
    name: 'Active Conflict',
    description: 'Ongoing military operations, frequent changes',
    indicators: ['military_advance', 'offensive', 'casualties', 'shelling', 'airstrikes', 'frontline'],
    characteristics: {
      volatility: 'high',
      predictability: 'low',
      timeHorizon: 'short'
    },
    adjustments: {
      freshnessHalfLife: 24, // Hours - intel decays faster
      indicatorWeight: 1.2,  // Boost indicator importance
      marketTrust: 0.8,      // Slightly discount market (can be slow)
      uncertaintyBoost: 10   // Add uncertainty points
    }
  },
  
  ceasefire_negotiation: {
    name: 'Ceasefire Negotiation',
    description: 'Active peace talks, potential for sudden resolution',
    indicators: ['ceasefire', 'negotiation', 'talks', 'diplomatic', 'peace', 'mediation', 'agreement'],
    characteristics: {
      volatility: 'very_high',
      predictability: 'very_low',
      timeHorizon: 'immediate'
    },
    adjustments: {
      freshnessHalfLife: 12, // Very fast decay - things change quickly
      indicatorWeight: 0.8,  // Reduce indicator weight (political > military)
      marketTrust: 1.1,      // Markets often faster on political news
      uncertaintyBoost: 20   // High uncertainty during negotiations
    }
  },
  
  frozen_conflict: {
    name: 'Frozen Conflict',
    description: 'Stalemate, low activity, status quo',
    indicators: ['stalemate', 'frozen', 'static', 'no_change', 'entrenched', 'defensive'],
    characteristics: {
      volatility: 'low',
      predictability: 'moderate',
      timeHorizon: 'long'
    },
    adjustments: {
      freshnessHalfLife: 96, // Slower decay - less urgency
      indicatorWeight: 0.9,
      marketTrust: 1.0,
      uncertaintyBoost: 0
    }
  },
  
  escalation: {
    name: 'Escalation',
    description: 'Conflict intensifying, new actors or weapons',
    indicators: ['escalation', 'expansion', 'new_front', 'mobilization', 'nuclear', 'nato_involvement'],
    characteristics: {
      volatility: 'extreme',
      predictability: 'very_low',
      timeHorizon: 'immediate'
    },
    adjustments: {
      freshnessHalfLife: 12,
      indicatorWeight: 1.5,  // Heavy indicator weighting
      marketTrust: 0.7,      // Markets may not price tail risk
      uncertaintyBoost: 25
    }
  },
  
  de_escalation: {
    name: 'De-escalation',
    description: 'Conflict winding down, withdrawal signals',
    indicators: ['withdrawal', 'de-escalation', 'pullback', 'retreat', 'reduction', 'drawdown'],
    characteristics: {
      volatility: 'moderate',
      predictability: 'moderate',
      timeHorizon: 'medium'
    },
    adjustments: {
      freshnessHalfLife: 48,
      indicatorWeight: 1.0,
      marketTrust: 1.0,
      uncertaintyBoost: 5
    }
  },
  
  humanitarian_crisis: {
    name: 'Humanitarian Crisis',
    description: 'Focus on civilian impact, international response',
    indicators: ['humanitarian', 'refugees', 'civilian', 'aid', 'crisis', 'evacuation', 'famine'],
    characteristics: {
      volatility: 'moderate',
      predictability: 'low',
      timeHorizon: 'medium'
    },
    adjustments: {
      freshnessHalfLife: 36,
      indicatorWeight: 0.9,
      marketTrust: 0.9,
      uncertaintyBoost: 10
    }
  },
  
  election_political: {
    name: 'Election/Political',
    description: 'Political events driving conflict dynamics',
    indicators: ['election', 'vote', 'political', 'government', 'leadership', 'parliament'],
    characteristics: {
      volatility: 'high',
      predictability: 'low',
      timeHorizon: 'event_driven'
    },
    adjustments: {
      freshnessHalfLife: 24,
      indicatorWeight: 0.7,  // Political > military indicators
      marketTrust: 1.2,      // Markets good at political pricing
      uncertaintyBoost: 15
    }
  },
  
  unknown: {
    name: 'Unknown/Mixed',
    description: 'Unable to classify or mixed signals',
    indicators: [],
    characteristics: {
      volatility: 'unknown',
      predictability: 'unknown',
      timeHorizon: 'unknown'
    },
    adjustments: {
      freshnessHalfLife: 48,
      indicatorWeight: 1.0,
      marketTrust: 1.0,
      uncertaintyBoost: 5
    }
  }
};

/**
 * Detect current regime based on recent OSINT and indicators
 * 
 * @param {string} region - Region code
 * @param {Array} osintPackets - Recent OSINT items
 * @param {Array} indicators - Current indicators
 * @returns {Object} Detected regime with confidence
 */
function detectRegime(region, osintPackets = [], indicators = []) {
  const regimeScores = {};
  
  // Initialize scores
  for (const regime of Object.keys(REGIME_DEFINITIONS)) {
    regimeScores[regime] = 0;
  }
  
  // Combine text from OSINT and indicators for analysis
  const allText = [
    ...osintPackets.map(p => `${p.headline || ''} ${p.summary || ''}`),
    ...indicators.map(i => `${i.type || ''} ${i.details || ''}`)
  ].join(' ').toLowerCase();
  
  // Score each regime based on keyword matches
  for (const [regimeKey, regime] of Object.entries(REGIME_DEFINITIONS)) {
    for (const indicator of regime.indicators) {
      const regex = new RegExp(indicator.replace('_', '[\\s_-]?'), 'gi');
      const matches = (allText.match(regex) || []).length;
      regimeScores[regimeKey] += matches * 2;
    }
  }
  
  // Boost based on indicator directions
  const escalationIndicators = indicators.filter(i => i.direction === 'escalation').length;
  const deescalationIndicators = indicators.filter(i => i.direction === 'deescalation').length;
  
  if (escalationIndicators > deescalationIndicators * 2) {
    regimeScores.escalation += 10;
    regimeScores.active_conflict += 5;
  } else if (deescalationIndicators > escalationIndicators * 2) {
    regimeScores.de_escalation += 10;
    regimeScores.ceasefire_negotiation += 5;
  }
  
  // Check for specific high-signal keywords in recent OSINT
  const recentText = osintPackets.slice(0, 5).map(p => 
    `${p.headline || ''} ${p.summary || ''}`
  ).join(' ').toLowerCase();
  
  if (recentText.includes('ceasefire') || recentText.includes('peace talk')) {
    regimeScores.ceasefire_negotiation += 15;
  }
  if (recentText.includes('offensive') || recentText.includes('advance')) {
    regimeScores.active_conflict += 10;
  }
  if (recentText.includes('nuclear') || recentText.includes('nato')) {
    regimeScores.escalation += 15;
  }
  if (recentText.includes('election') || recentText.includes('vote')) {
    regimeScores.election_political += 15;
  }
  
  // Find winning regime
  let maxScore = 0;
  let detectedRegime = 'unknown';
  
  for (const [regime, score] of Object.entries(regimeScores)) {
    if (score > maxScore) {
      maxScore = score;
      detectedRegime = regime;
    }
  }
  
  // Calculate confidence
  const totalScore = Object.values(regimeScores).reduce((a, b) => a + b, 0);
  const confidence = totalScore > 0 ? Math.min(100, Math.round((maxScore / totalScore) * 100)) : 0;
  
  // Need minimum evidence to classify
  if (maxScore < 5) {
    detectedRegime = 'unknown';
  }
  
  const regimeDefinition = REGIME_DEFINITIONS[detectedRegime];
  
  return {
    regime: detectedRegime,
    name: regimeDefinition.name,
    description: regimeDefinition.description,
    confidence,
    characteristics: regimeDefinition.characteristics,
    adjustments: regimeDefinition.adjustments,
    scores: regimeScores,
    evidenceCount: osintPackets.length + indicators.length,
    detectedAt: Date.now()
  };
}

/**
 * Apply regime adjustments to assessment parameters
 */
function applyRegimeAdjustments(baseParams, regime) {
  if (!regime || !regime.adjustments) {
    return baseParams;
  }
  
  const adj = regime.adjustments;
  
  return {
    ...baseParams,
    freshnessHalfLife: adj.freshnessHalfLife || baseParams.freshnessHalfLife || 48,
    indicatorWeight: (baseParams.indicatorWeight || 1.0) * adj.indicatorWeight,
    marketTrust: (baseParams.marketTrust || 1.0) * adj.marketTrust,
    uncertaintyBoost: (baseParams.uncertaintyBoost || 0) + adj.uncertaintyBoost,
    regime: regime.regime,
    regimeName: regime.name
  };
}

/**
 * Get regime history for a region
 */
async function getRegimeHistory(region, days = 30) {
  const db = getDb();
  const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
  
  try {
    const snap = await db.ref(`regimeHistory/${region}`)
      .orderByChild('detectedAt')
      .startAt(cutoff)
      .once('value');
    
    const history = [];
    snap.forEach(child => {
      history.push({ id: child.key, ...child.val() });
    });
    
    return history.sort((a, b) => b.detectedAt - a.detectedAt);
  } catch (e) {
    logger.warn(`Error fetching regime history: ${e.message}`);
    return [];
  }
}

/**
 * Save regime detection to history
 */
async function saveRegimeDetection(region, regime) {
  const db = getDb();
  
  // Save to history
  await db.ref(`regimeHistory/${region}`).push({
    ...regime,
    detectedAt: Date.now()
  });
  
  // Update current regime
  await db.ref(`currentRegime/${region}`).set({
    ...regime,
    updatedAt: Date.now()
  });
}

/**
 * HTTP Endpoint: Detect regime for a region
 */
exports.detectRegime = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region || 'ukraine';
  const save = req.query.save === 'true' || req.body?.save === true;
  
  try {
    const db = getDb();
    
    // Get recent OSINT
    const osintSnap = await db.ref(`osint_packets/${region}/packets`)
      .orderByChild('timestamp')
      .limitToLast(20)
      .once('value');
    const osintPackets = Object.values(osintSnap.val() || {});
    
    // Get indicators
    const indSnap = await db.ref(`indicators/${region}/_auto`).once('value');
    const indicators = Object.values(indSnap.val() || {});
    
    const globalIndSnap = await db.ref(`indicators/${region}/_global`).once('value');
    const globalIndicators = Object.values(globalIndSnap.val() || {});
    
    // Detect regime
    const regime = detectRegime(region, osintPackets, [...indicators, ...globalIndicators]);
    
    // Optionally save
    if (save) {
      await saveRegimeDetection(region, regime);
    }
    
    res.json({
      ok: true,
      region,
      ...regime,
      saved: save
    });
    
  } catch (error) {
    logger.error('Regime detection error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * HTTP Endpoint: Get current regime and history
 */
exports.getRegimeStatus = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || 'ukraine';
  const historyDays = parseInt(req.query.days || '30');
  
  try {
    const db = getDb();
    
    // Get current regime
    const currentSnap = await db.ref(`currentRegime/${region}`).once('value');
    const current = currentSnap.val();
    
    // Get history
    const history = await getRegimeHistory(region, historyDays);
    
    // Calculate regime distribution
    const distribution = {};
    for (const entry of history) {
      distribution[entry.regime] = (distribution[entry.regime] || 0) + 1;
    }
    
    res.json({
      ok: true,
      region,
      current,
      history: history.slice(0, 20), // Last 20 entries
      distribution,
      totalEntries: history.length
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HUMAN OVERRIDE SYSTEM
// Allows manual correction of predictions with learning feedback
// ============================================================

/**
 * Save a human override for a market prediction
 * 
 * @param {string} region - Region code
 * @param {string} marketSlug - Market slug
 * @param {Object} override - Override details
 */
async function saveHumanOverride(region, marketSlug, override) {
  const db = getDb();
  
  const overrideRecord = {
    ...override,
    timestamp: Date.now(),
    region,
    marketSlug
  };
  
  // Save to overrides collection
  await db.ref(`humanOverrides/${region}/${marketSlug}`).push(overrideRecord);
  
  // Update market with override
  await db.ref(`polymarketMarkets/${region}/${marketSlug}/humanOverride`).set({
    overrideProbability: override.overrideProbability,
    reason: override.reason,
    confidence: override.confidence,
    overriddenAt: Date.now(),
    overriddenBy: override.userId || 'admin',
    originalProbability: override.originalProbability
  });
  
  return overrideRecord;
}

/**
 * Get override history for learning
 */
async function getOverrideHistory(region = null, limit = 100) {
  const db = getDb();
  const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria'];
  
  const allOverrides = [];
  
  for (const r of regions) {
    try {
      const snap = await db.ref(`humanOverrides/${r}`).once('value');
      const markets = snap.val() || {};
      
      for (const [slug, overrides] of Object.entries(markets)) {
        for (const override of Object.values(overrides)) {
          allOverrides.push({
            ...override,
            region: r,
            marketSlug: slug
          });
        }
      }
    } catch (e) {
      logger.warn(`Error loading overrides for ${r}:`, e.message);
    }
  }
  
  // Sort by timestamp descending
  allOverrides.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  
  return allOverrides.slice(0, limit);
}

/**
 * Analyze override patterns to improve model
 */
async function analyzeOverridePatterns() {
  const overrides = await getOverrideHistory(null, 500);
  
  if (overrides.length < 10) {
    return {
      available: false,
      reason: 'Insufficient override data (<10 records)'
    };
  }
  
  // Calculate average adjustment by direction
  const adjustments = overrides.map(o => ({
    delta: (o.overrideProbability || 50) - (o.originalProbability || 50),
    direction: (o.overrideProbability || 50) > (o.originalProbability || 50) ? 'up' : 'down',
    region: o.region,
    reason: o.reason
  }));
  
  const avgDelta = adjustments.reduce((sum, a) => sum + a.delta, 0) / adjustments.length;
  const upAdjustments = adjustments.filter(a => a.direction === 'up');
  const downAdjustments = adjustments.filter(a => a.direction === 'down');
  
  // Extract common reasons
  const reasonCounts = {};
  for (const o of overrides) {
    if (o.reason) {
      const words = o.reason.toLowerCase().split(/\s+/);
      for (const word of words) {
        if (word.length > 4) {
          reasonCounts[word] = (reasonCounts[word] || 0) + 1;
        }
      }
    }
  }
  
  const topReasons = Object.entries(reasonCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({ word, count }));
  
  // Calculate by region
  const byRegion = {};
  for (const r of ['ukraine', 'gaza', 'israel', 'iran', 'china']) {
    const regionOverrides = adjustments.filter(a => a.region === r);
    if (regionOverrides.length > 0) {
      byRegion[r] = {
        count: regionOverrides.length,
        avgDelta: Math.round(regionOverrides.reduce((sum, a) => sum + a.delta, 0) / regionOverrides.length * 10) / 10
      };
    }
  }
  
  return {
    available: true,
    totalOverrides: overrides.length,
    avgAdjustment: Math.round(avgDelta * 10) / 10,
    upCount: upAdjustments.length,
    downCount: downAdjustments.length,
    avgUpAdjustment: upAdjustments.length > 0 
      ? Math.round(upAdjustments.reduce((sum, a) => sum + a.delta, 0) / upAdjustments.length * 10) / 10 
      : 0,
    avgDownAdjustment: downAdjustments.length > 0
      ? Math.round(downAdjustments.reduce((sum, a) => sum + a.delta, 0) / downAdjustments.length * 10) / 10
      : 0,
    byRegion,
    topReasons,
    insight: avgDelta > 3 
      ? 'Model tends to be too pessimistic (humans adjust UP)'
      : avgDelta < -3
        ? 'Model tends to be too optimistic (humans adjust DOWN)'
        : 'Model is reasonably calibrated with human judgment'
  };
}

/**
 * HTTP Endpoint: Submit human override
 */
exports.submitOverride = onRequest({
  timeoutSeconds: 30,
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const { region, marketSlug, overrideProbability, originalProbability, reason, confidence } = req.body || {};
  
  if (!region || !marketSlug || overrideProbability === undefined) {
    return res.status(400).json({ error: 'Missing required fields: region, marketSlug, overrideProbability' });
  }
  
  if (overrideProbability < 0 || overrideProbability > 100) {
    return res.status(400).json({ error: 'overrideProbability must be 0-100' });
  }
  
  try {
    // Verify admin
    const user = await requireAdminUser(req);
    
    const override = await saveHumanOverride(region, marketSlug, {
      overrideProbability: parseFloat(overrideProbability),
      originalProbability: parseFloat(originalProbability) || null,
      reason: reason || '',
      confidence: confidence || 'medium',
      userId: user?.uid || 'admin'
    });
    
    logger.info(`Human override: ${region}/${marketSlug}: ${originalProbability}% → ${overrideProbability}%`);
    
    res.json({
      ok: true,
      override,
      message: `Override saved: ${originalProbability || '?'}% → ${overrideProbability}%`
    });
    
  } catch (error) {
    logger.error('Override error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * HTTP Endpoint: Get override history and patterns
 */
exports.getOverrideAnalysis = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || null;
  const limit = parseInt(req.query.limit || '50');
  
  try {
    const history = await getOverrideHistory(region, limit);
    const patterns = await analyzeOverridePatterns();
    
    res.json({
      ok: true,
      history,
      patterns
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * HTTP Endpoint: Clear override for a market
 */
exports.clearOverride = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const { region, marketSlug } = req.body || req.query;
  
  if (!region || !marketSlug) {
    return res.status(400).json({ error: 'Missing region or marketSlug' });
  }
  
  try {
    const db = getDb();
    await db.ref(`polymarketMarkets/${region}/${marketSlug}/humanOverride`).remove();
    
    res.json({
      ok: true,
      message: `Override cleared for ${region}/${marketSlug}`
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// CROSS-MARKET CORRELATION ENGINE
// Detects relationships between markets that should move together
// ============================================================

/**
 * Predefined market correlation groups
 * Markets in the same group are expected to correlate
 */
const CORRELATION_GROUPS = {
  ukraine_peace: {
    name: 'Ukraine Peace/Ceasefire',
    keywords: ['ceasefire', 'peace', 'negotiation', 'war end', 'truce'],
    correlationType: 'positive', // All should move same direction
    regions: ['ukraine']
  },
  ukraine_territory: {
    name: 'Ukraine Territory',
    keywords: ['territory', 'crimea', 'donbas', 'kherson', 'control'],
    correlationType: 'mixed',
    regions: ['ukraine']
  },
  russia_sanctions: {
    name: 'Russia Sanctions',
    keywords: ['sanctions', 'swift', 'embargo', 'restriction'],
    correlationType: 'linked', // Linked to peace talks
    linkedTo: 'ukraine_peace',
    regions: ['ukraine', 'russia']
  },
  gaza_conflict: {
    name: 'Gaza Conflict',
    keywords: ['ceasefire', 'hamas', 'hostage', 'invasion', 'rafah'],
    correlationType: 'positive',
    regions: ['gaza', 'israel']
  },
  iran_nuclear: {
    name: 'Iran Nuclear',
    keywords: ['nuclear', 'enrichment', 'iaea', 'deal', 'jcpoa'],
    correlationType: 'positive',
    regions: ['iran']
  },
  china_taiwan: {
    name: 'China-Taiwan',
    keywords: ['taiwan', 'invasion', 'blockade', 'military', 'strait'],
    correlationType: 'positive',
    regions: ['china']
  }
};

/**
 * Calculate semantic similarity between two market questions
 */
function calculateQuestionSimilarity(q1, q2) {
  const words1 = new Set(q1.toLowerCase().replace(/[?.,!]/g, '').split(/\s+/).filter(w => w.length > 3));
  const words2 = new Set(q2.toLowerCase().replace(/[?.,!]/g, '').split(/\s+/).filter(w => w.length > 3));
  
  const intersection = new Set([...words1].filter(x => words2.has(x)));
  const union = new Set([...words1, ...words2]);
  
  return union.size > 0 ? intersection.size / union.size : 0;
}

/**
 * Classify a market into correlation groups
 */
function classifyMarketGroup(market) {
  const question = (market.question || '').toLowerCase();
  const matches = [];
  
  for (const [groupId, group] of Object.entries(CORRELATION_GROUPS)) {
    let score = 0;
    for (const keyword of group.keywords) {
      if (question.includes(keyword)) {
        score += 10;
      }
    }
    if (score > 0) {
      matches.push({ groupId, group, score });
    }
  }
  
  matches.sort((a, b) => b.score - a.score);
  return matches.length > 0 ? matches[0] : null;
}

/**
 * Find correlated markets for a given market
 */
async function findCorrelatedMarkets(region, marketSlug, market) {
  const db = getDb();
  const correlations = [];
  
  // Get the market's group
  const marketGroup = classifyMarketGroup(market);
  
  // Get all markets in same and related regions
  const regions = marketGroup?.group?.regions || [region];
  
  for (const r of regions) {
    const snap = await db.ref(`polymarketMarkets/${r}`).once('value');
    const markets = snap.val() || {};
    
    for (const [slug, otherMarket] of Object.entries(markets)) {
      if (slug === marketSlug && r === region) continue; // Skip self
      
      // Calculate similarity
      const similarity = calculateQuestionSimilarity(market.question, otherMarket.question);
      
      // Check if same group
      const otherGroup = classifyMarketGroup(otherMarket);
      const sameGroup = marketGroup && otherGroup && marketGroup.groupId === otherGroup.groupId;
      
      // Calculate correlation score
      let correlationScore = similarity * 50;
      if (sameGroup) correlationScore += 30;
      
      // Check for linked groups
      if (marketGroup?.group?.linkedTo === otherGroup?.groupId || 
          otherGroup?.group?.linkedTo === marketGroup?.groupId) {
        correlationScore += 20;
      }
      
      if (correlationScore > 20) {
        correlations.push({
          region: r,
          slug,
          question: otherMarket.question,
          probability: otherMarket.outcomes?.[0]?.price ? Math.round(otherMarket.outcomes[0].price * 100) : null,
          aieProbability: otherMarket.assessment?.probability,
          similarity: Math.round(similarity * 100),
          correlationScore: Math.round(correlationScore),
          sameGroup,
          groupId: otherGroup?.groupId
        });
      }
    }
  }
  
  // Sort by correlation score
  correlations.sort((a, b) => b.correlationScore - a.correlationScore);
  
  return correlations.slice(0, 10);
}

/**
 * Detect correlation anomalies (markets that should move together but diverged)
 */
async function detectCorrelationAnomalies(region) {
  const db = getDb();
  const anomalies = [];
  
  const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
  const markets = Object.entries(snap.val() || {});
  
  // Group markets by correlation group
  const grouped = {};
  for (const [slug, market] of markets) {
    const group = classifyMarketGroup(market);
    if (group) {
      if (!grouped[group.groupId]) {
        grouped[group.groupId] = [];
      }
      grouped[group.groupId].push({
        slug,
        question: market.question,
        probability: market.outcomes?.[0]?.price ? Math.round(market.outcomes[0].price * 100) : null,
        aieProbability: market.assessment?.probability
      });
    }
  }
  
  // Check for anomalies within groups
  for (const [groupId, groupMarkets] of Object.entries(grouped)) {
    if (groupMarkets.length < 2) continue;
    
    const group = CORRELATION_GROUPS[groupId];
    
    // For positive correlation groups, check for large divergences
    if (group.correlationType === 'positive') {
      const probs = groupMarkets.map(m => m.probability).filter(p => p !== null);
      if (probs.length < 2) continue;
      
      const avg = probs.reduce((a, b) => a + b, 0) / probs.length;
      const maxDivergence = Math.max(...probs.map(p => Math.abs(p - avg)));
      
      if (maxDivergence > 20) {
        // Find the outlier
        for (const market of groupMarkets) {
          if (market.probability !== null && Math.abs(market.probability - avg) > 20) {
            anomalies.push({
              type: 'divergence',
              groupId,
              groupName: group.name,
              market: market,
              expectedRange: [Math.round(avg - 10), Math.round(avg + 10)],
              divergence: Math.round(market.probability - avg),
              severity: maxDivergence > 30 ? 'high' : 'medium'
            });
          }
        }
      }
    }
  }
  
  return anomalies;
}

/**
 * HTTP Endpoint: Find correlated markets
 */
exports.findCorrelatedMarkets = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || 'ukraine';
  const marketSlug = req.query.marketSlug;
  
  if (!marketSlug) {
    return res.status(400).json({ error: 'Missing marketSlug' });
  }
  
  try {
    const db = getDb();
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketSlug}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }
    
    const correlations = await findCorrelatedMarkets(region, marketSlug, market);
    const marketGroup = classifyMarketGroup(market);
    
    res.json({
      ok: true,
      market: {
        slug: marketSlug,
        question: market.question,
        probability: market.outcomes?.[0]?.price ? Math.round(market.outcomes[0].price * 100) : null
      },
      group: marketGroup ? {
        id: marketGroup.groupId,
        name: marketGroup.group.name,
        correlationType: marketGroup.group.correlationType
      } : null,
      correlations
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * HTTP Endpoint: Detect correlation anomalies
 */
exports.detectCorrelationAnomalies = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region;
  const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'iran', 'china'];
  
  try {
    const allAnomalies = [];
    
    for (const r of regions) {
      const anomalies = await detectCorrelationAnomalies(r);
      allAnomalies.push(...anomalies.map(a => ({ ...a, region: r })));
    }
    
    // Sort by severity
    allAnomalies.sort((a, b) => {
      const severityOrder = { high: 0, medium: 1, low: 2 };
      return (severityOrder[a.severity] || 2) - (severityOrder[b.severity] || 2);
    });
    
    res.json({
      ok: true,
      anomalies: allAnomalies,
      totalAnomalies: allAnomalies.length,
      highSeverity: allAnomalies.filter(a => a.severity === 'high').length
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Link all prediction snapshots for a market to its resolution outcome
 * This enables the calibration loop by filling in ground truth
 * 
 * @param {string} region - Region code
 * @param {string} marketSlug - Market identifier  
 * @param {Object} resolution - Resolution data (outcome, resolvedAt, etc.)
 */
async function linkSnapshotsToResolution(region, marketSlug, resolution) {
  try {
    const outcomeYes = resolution.outcome === 'YES' || resolution.outcomeBoolean === true;
    const resolvedAt = resolution.resolvedAt || Date.now();
    
    // Get all snapshots for this market
    const snapshotsRef = getDb().ref(`predictionSnapshots/${region}/${marketSlug}`);
    const snap = await snapshotsRef.once('value');
    const snapshots = snap.val() || {};
    
    let linkedCount = 0;
    const updates = {};
    
    for (const [timestamp, snapshot] of Object.entries(snapshots)) {
      // Skip 'latest' pointer and already-resolved snapshots
      if (timestamp === 'latest' || snapshot.resolution) continue;
      
      const prob = snapshot.finalProbability;
      if (prob === null || prob === undefined) continue;
      
      // Calculate Brier score: (prediction - outcome)^2
      const prediction = prob / 100;
      const outcome = outcomeYes ? 1 : 0;
      const brierScore = Math.pow(prediction - outcome, 2);
      
      // Determine if prediction was "correct" (predicted direction matches outcome)
      const predictedYes = prob > 50;
      const wasCorrect = predictedYes === outcomeYes;
      
      // Prepare update
      updates[`${timestamp}/resolution`] = resolution.outcome;
      updates[`${timestamp}/resolvedAt`] = resolvedAt;
      updates[`${timestamp}/brierScore`] = parseFloat(brierScore.toFixed(4));
      updates[`${timestamp}/wasCorrect`] = wasCorrect;
      updates[`${timestamp}/actualOutcome`] = outcomeYes;
      
      linkedCount++;
    }
    
    // Apply all updates
    if (Object.keys(updates).length > 0) {
      await snapshotsRef.update(updates);
    }
    
    logger.info(`🔗 Linked ${linkedCount} snapshots to resolution for ${region}/${marketSlug} (${resolution.outcome})`);
    return linkedCount;
    
  } catch (error) {
    logger.warn(`Failed to link snapshots to resolution: ${error.message}`);
    return 0;
  }
}

/**
 * HTTP Endpoint: Manually link snapshots to a resolution
 * Useful for backfilling or correcting resolution linkages
 */
exports.linkSnapshotsToResolution = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const { region, marketSlug, outcome } = req.body || req.query;
  
  if (!region || !marketSlug || !outcome) {
    return res.status(400).json({ error: 'Missing region, marketSlug, or outcome' });
  }
  
  const resolution = {
    outcome: outcome.toUpperCase(),
    outcomeBoolean: outcome.toUpperCase() === 'YES',
    resolvedAt: Date.now()
  };
  
  const linkedCount = await linkSnapshotsToResolution(region, marketSlug, resolution);
  
  res.json({ 
    ok: true, 
    linkedCount,
    region,
    marketSlug,
    resolution 
  });
});

/**
 * HTTP Endpoint: Get prediction snapshots for a market or region
 */
exports.getPredictionSnapshots = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region;
  const marketSlug = req.query.marketSlug || req.body?.marketSlug;
  const limit = parseInt(req.query.limit || '20');
  const resolvedOnly = req.query.resolvedOnly === 'true';
  
  if (!region) {
    return res.status(400).json({ error: 'Missing region parameter' });
  }
  
  try {
    let snapshots = [];
    
    if (marketSlug) {
      // Get snapshots for a specific market
      const snap = await getDb().ref(`predictionSnapshots/${region}/${marketSlug}`)
        .orderByKey()
        .limitToLast(limit)
        .once('value');
      
      const data = snap.val() || {};
      snapshots = Object.entries(data)
        .filter(([key]) => key !== 'latest')
        .map(([timestamp, snapshot]) => ({
          timestamp: parseInt(timestamp),
          marketSlug,
          ...snapshot
        }))
        .sort((a, b) => b.timestamp - a.timestamp);
    } else {
      // Get recent snapshots across all markets in region
      const snap = await getDb().ref(`predictionSnapshots/${region}`).once('value');
      const markets = snap.val() || {};
      
      for (const [slug, marketSnapshots] of Object.entries(markets)) {
        if (marketSnapshots.latest) {
          snapshots.push({
            marketSlug: slug,
            ...marketSnapshots.latest
          });
        }
      }
      
      snapshots = snapshots
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
        .slice(0, limit);
    }
    
    // Filter to resolved only if requested
    if (resolvedOnly) {
      snapshots = snapshots.filter(s => s.resolution);
    }
    
    // Calculate aggregate stats
    const resolved = snapshots.filter(s => s.resolution);
    const stats = {
      total: snapshots.length,
      resolved: resolved.length,
      avgBrier: resolved.length > 0 
        ? (resolved.reduce((sum, s) => sum + (s.brierScore || 0), 0) / resolved.length).toFixed(4)
        : null,
      accuracyPct: resolved.length > 0
        ? Math.round((resolved.filter(s => s.wasCorrect).length / resolved.length) * 100)
        : null
    };
    
    res.json({
      ok: true,
      region,
      marketSlug: marketSlug || 'all',
      stats,
      snapshots
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get indicator performance stats
 */
async function getIndicatorPerformance(indicatorType) {
  try {
    const snap = await getDb().ref(`indicatorPerformance/${indicatorType}`).once('value');
    return snap.val() || {
      indicatorType,
      timesFired: 0,
      correctDirection: 0,
      incorrectDirection: 0,
      accuracyRate: 0.5,
      baseWeight: 0.05,
      calibratedWeight: 0.05,
      weightHistory: [],
      lastUpdated: Date.now()
    };
  } catch (error) {
    logger.warn(`Error getting indicator performance: ${error.message}`);
    return null;
  }
}

/**
 * Save indicator performance stats
 */
async function saveIndicatorPerformance(indicatorType, perf) {
  try {
    perf.lastUpdated = Date.now();
    await getDb().ref(`indicatorPerformance/${indicatorType}`).set(perf);
    return true;
  } catch (error) {
    logger.warn(`Error saving indicator performance: ${error.message}`);
    return false;
  }
}

/**
 * Get LLM calibration stats
 */
async function getLLMCalibration() {
  try {
    const snap = await getDb().ref('llmCalibration').once('value');
    return snap.val() || {
      totalAssessments: 0,
      llmAdjustedUp: 0,
      llmAdjustedDown: 0,
      llmAligned: 0,
      adjustUpCorrect: 0,
      adjustUpIncorrect: 0,
      adjustDownCorrect: 0,
      adjustDownIncorrect: 0,
      recommendedBand: 0.15,
      lastUpdated: Date.now()
    };
  } catch (error) {
    return null;
  }
}

/**
 * Save LLM calibration stats
 */
async function saveLLMCalibration(calibration) {
  try {
    calibration.lastUpdated = Date.now();
    await getDb().ref('llmCalibration').set(calibration);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Get calibration curve buckets
 */
async function getCalibrationCurve() {
  try {
    const snap = await getDb().ref('calibrationCurve').once('value');
    return snap.val() || {
      buckets: {
        "0-10": { predictions: 0, outcomes: 0 },
        "10-20": { predictions: 0, outcomes: 0 },
        "20-30": { predictions: 0, outcomes: 0 },
        "30-40": { predictions: 0, outcomes: 0 },
        "40-50": { predictions: 0, outcomes: 0 },
        "50-60": { predictions: 0, outcomes: 0 },
        "60-70": { predictions: 0, outcomes: 0 },
        "70-80": { predictions: 0, outcomes: 0 },
        "80-90": { predictions: 0, outcomes: 0 },
        "90-100": { predictions: 0, outcomes: 0 }
      },
      calibrationError: 0,
      lastUpdated: Date.now()
    };
  } catch (error) {
    return null;
  }
}

/**
 * Update calibration curve with a resolved prediction
 */
async function updateCalibrationCurve(predictedProbability, actualOutcome) {
  try {
    const curve = await getCalibrationCurve();
    if (!curve) return;
    
    // Determine bucket
    const bucket = Math.min(90, Math.floor(predictedProbability / 10) * 10);
    const bucketKey = `${bucket}-${bucket + 10}`;
    
    if (!curve.buckets[bucketKey]) {
      curve.buckets[bucketKey] = { predictions: 0, outcomes: 0 };
    }
    
    curve.buckets[bucketKey].predictions++;
    if (actualOutcome) {
      curve.buckets[bucketKey].outcomes++;
    }
    
    // Calculate calibration error (mean squared error across buckets)
    let totalError = 0;
    let bucketCount = 0;
    
    for (const [key, data] of Object.entries(curve.buckets)) {
      if (data.predictions > 0) {
        const expectedRate = (parseInt(key.split('-')[0]) + 5) / 100; // Midpoint of bucket
        const actualRate = data.outcomes / data.predictions;
        totalError += Math.pow(expectedRate - actualRate, 2);
        bucketCount++;
      }
    }
    
    curve.calibrationError = bucketCount > 0 ? totalError / bucketCount : 0;
    curve.lastUpdated = Date.now();
    
    await getDb().ref('calibrationCurve').set(curve);
    return curve;
    
  } catch (error) {
    logger.warn(`Error updating calibration curve: ${error.message}`);
    return null;
  }
}

/**
 * Bayesian weight update for an indicator
 */
function calculateNewWeight(perf) {
  const baselineAccuracy = 0.5;  // Random chance
  const learningRate = 0.1;      // How fast to adjust (conservative)
  const minMultiplier = 0.5;     // Don't go below 50% of base
  const maxMultiplier = 2.0;     // Don't go above 200% of base
  
  // Need minimum samples for reliable update
  if (perf.timesFired < 5) {
    return perf.baseWeight;
  }
  
  // Calculate accuracy ratio vs baseline
  const accuracyRatio = perf.accuracyRate / baselineAccuracy;
  
  // Calculate adjustment (scaled by learning rate)
  const adjustment = (accuracyRatio - 1) * learningRate;
  
  // Apply adjustment to base weight
  const newWeight = perf.baseWeight * (1 + adjustment);
  
  // Clamp to reasonable range
  return Math.max(
    perf.baseWeight * minMultiplier,
    Math.min(perf.baseWeight * maxMultiplier, newWeight)
  );
}

/**
 * Process a prediction snapshot when market resolves
 * Updates indicator accuracy and weights
 */
async function processSnapshotForCalibration(snapshot, outcomeYes, region, marketSlug) {
  const stats = {
    indicatorsProcessed: 0,
    indicatorsUpdated: 0,
    llmUpdated: false
  };
  
  try {
    const outcome = outcomeYes ? 1 : 0;
    const predictedProb = snapshot.finalProbability;
    const mathProb = snapshot.mathProbability;
    const llmAdjustment = snapshot.llmAdjustment || 0;
    
    // 1. Process each indicator that fired
    const indicators = snapshot.indicators || [];
    
    for (const ind of indicators) {
      stats.indicatorsProcessed++;
      
      const indicatorType = ind.type;
      if (!indicatorType) continue;
      
      // Get current performance
      const perf = await getIndicatorPerformance(indicatorType);
      if (!perf) continue;
      
      // Determine if indicator pointed correct direction
      // Escalation (+) indicator is correct if outcome was YES
      // De-escalation (-) indicator is correct if outcome was NO
      const predictedDirection = ind.direction > 0 ? 1 : 0;
      const wasCorrect = predictedDirection === outcome;
      
      // Update counts
      perf.timesFired++;
      if (wasCorrect) {
        perf.correctDirection++;
      } else {
        perf.incorrectDirection++;
      }
      
      // Update accuracy rate
      perf.accuracyRate = perf.correctDirection / perf.timesFired;
      
      // Calculate new calibrated weight
      const oldWeight = perf.calibratedWeight;
      perf.calibratedWeight = calculateNewWeight(perf);
      
      // Track weight history (keep last 20 entries)
      if (!perf.weightHistory) perf.weightHistory = [];
      perf.weightHistory.push({
        date: new Date().toISOString().split('T')[0],
        weight: perf.calibratedWeight,
        accuracy: perf.accuracyRate,
        samples: perf.timesFired
      });
      if (perf.weightHistory.length > 20) {
        perf.weightHistory = perf.weightHistory.slice(-20);
      }
      
      // Save updated performance
      await saveIndicatorPerformance(indicatorType, perf);
      stats.indicatorsUpdated++;
      
      logger.info(`Indicator ${indicatorType}: ${wasCorrect ? '✓' : '✗'} | Accuracy: ${(perf.accuracyRate * 100).toFixed(1)}% | Weight: ${oldWeight.toFixed(3)} → ${perf.calibratedWeight.toFixed(3)}`);
    }
    
    // 2. Update LLM calibration
    if (mathProb !== null && mathProb !== undefined) {
      const llmCalib = await getLLMCalibration();
      if (llmCalib) {
        llmCalib.totalAssessments++;
        
        // Categorize LLM adjustment
        if (llmAdjustment > 5) {
          llmCalib.llmAdjustedUp++;
          // Was adjusting up helpful? (outcome YES means higher was better)
          if (outcome) {
            llmCalib.adjustUpCorrect++;
          } else {
            llmCalib.adjustUpIncorrect++;
          }
        } else if (llmAdjustment < -5) {
          llmCalib.llmAdjustedDown++;
          // Was adjusting down helpful? (outcome NO means lower was better)
          if (!outcome) {
            llmCalib.adjustDownCorrect++;
          } else {
            llmCalib.adjustDownIncorrect++;
          }
        } else {
          llmCalib.llmAligned++;
        }
        
        // Calculate if LLM adds value overall
        const llmCorrect = llmCalib.adjustUpCorrect + llmCalib.adjustDownCorrect;
        const llmIncorrect = llmCalib.adjustUpIncorrect + llmCalib.adjustDownIncorrect;
        const llmTotal = llmCorrect + llmIncorrect;
        
        if (llmTotal > 10) {
          const llmAccuracy = llmCorrect / llmTotal;
          
          // Adjust recommended band based on LLM accuracy
          // If LLM is good (>60% helpful), widen band
          // If LLM is bad (<40% helpful), narrow band
          if (llmAccuracy > 0.6) {
            llmCalib.recommendedBand = Math.min(0.20, llmCalib.recommendedBand + 0.01);
          } else if (llmAccuracy < 0.4) {
            llmCalib.recommendedBand = Math.max(0.10, llmCalib.recommendedBand - 0.01);
          }
        }
        
        await saveLLMCalibration(llmCalib);
        stats.llmUpdated = true;
      }
    }
    
    // 3. Update calibration curve
    await updateCalibrationCurve(predictedProb, outcomeYes);
    
    return stats;
    
  } catch (error) {
    logger.error(`Error processing snapshot for calibration: ${error.message}`);
    return stats;
  }
}

/**
 * Get calibrated weight for an indicator type
 * Falls back to base weight if no calibration data
 */
async function getCalibratedWeight(indicatorType, baseWeight) {
  try {
    const perf = await getIndicatorPerformance(indicatorType);
    if (perf && perf.calibratedWeight && perf.timesFired >= 5) {
      return perf.calibratedWeight;
    }
    return baseWeight;
  } catch (error) {
    return baseWeight;
  }
}

/**
 * Get all calibration stats for admin dashboard
 */
async function getAllCalibrationStats() {
  try {
    // Get all indicator performances
    const perfSnap = await getDb().ref('indicatorPerformance').once('value');
    const indicators = perfSnap.val() || {};
    
    // Get LLM calibration
    const llmCalib = await getLLMCalibration();
    
    // Get calibration curve
    const curve = await getCalibrationCurve();
    
    // Calculate aggregate stats
    const indicatorList = Object.entries(indicators).map(([type, perf]) => ({
      type,
      timesFired: perf.timesFired,
      accuracy: perf.accuracyRate,
      baseWeight: perf.baseWeight,
      calibratedWeight: perf.calibratedWeight,
      weightChange: perf.calibratedWeight - perf.baseWeight,
      lastUpdated: perf.lastUpdated
    }));
    
    // Sort by accuracy (best first)
    indicatorList.sort((a, b) => b.accuracy - a.accuracy);
    
    // Calculate LLM value-add
    let llmValueAdd = null;
    if (llmCalib && llmCalib.totalAssessments > 10) {
      const llmCorrect = llmCalib.adjustUpCorrect + llmCalib.adjustDownCorrect;
      const llmTotal = llmCorrect + llmCalib.adjustUpIncorrect + llmCalib.adjustDownIncorrect;
      if (llmTotal > 0) {
        llmValueAdd = llmCorrect / llmTotal;
      }
    }
    
    return {
      indicators: indicatorList,
      topPerformers: indicatorList.filter(i => i.accuracy >= 0.6).slice(0, 5),
      underperformers: indicatorList.filter(i => i.accuracy < 0.5 && i.timesFired >= 5).slice(0, 5),
      llm: {
        totalAssessments: llmCalib?.totalAssessments || 0,
        adjustedUp: llmCalib?.llmAdjustedUp || 0,
        adjustedDown: llmCalib?.llmAdjustedDown || 0,
        aligned: llmCalib?.llmAligned || 0,
        valueAddRate: llmValueAdd,
        recommendedBand: llmCalib?.recommendedBand || 0.15
      },
      calibrationCurve: curve?.buckets || {},
      calibrationError: curve?.calibrationError || 0,
      lastUpdated: Date.now()
    };
    
  } catch (error) {
    logger.error(`Error getting calibration stats: ${error.message}`);
    return null;
  }
}

// ============================================================
// CALIBRATION API ENDPOINTS
// ============================================================

exports.getCalibrationStats = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    // Require admin for calibration data
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized - admin only" });
    }
    
    const stats = await getAllCalibrationStats();
    
    if (!stats) {
      return res.status(500).json({ error: "Failed to get calibration stats" });
    }
    
    return res.json({
      ok: true,
      stats
    });
    
  } catch (error) {
    logger.error("Calibration stats error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Backfill prediction snapshots from existing assessments
 * This seeds the calibration loop with historical data
 */
async function backfillCalibrationSnapshots(region = null) {
  const results = {
    checked: 0,
    snapshotsCreated: 0,
    skipped: 0,
    errors: 0,
    byRegion: {}
  };
  
  const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];
  
  for (const r of regions) {
    results.byRegion[r] = { checked: 0, created: 0, skipped: 0 };
    
    try {
      // Get markets with assessments
      const marketsSnap = await getDb().ref(`polymarketMarkets/${r}`).once('value');
      const markets = marketsSnap.val() || {};
      
      for (const [marketId, market] of Object.entries(markets)) {
        results.checked++;
        results.byRegion[r].checked++;
        
        // Skip if no assessment
        if (!market.assessment) {
          results.skipped++;
          results.byRegion[r].skipped++;
          continue;
        }
        
        const assessment = market.assessment;
        const marketSlug = market.slug || marketId;
        
        // Check if snapshot already exists
        const existingSnap = await getDb().ref(`predictionSnapshots/${r}/${marketSlug}/latest`).once('value');
        if (existingSnap.exists()) {
          results.skipped++;
          results.byRegion[r].skipped++;
          continue;
        }
        
        // Create snapshot from existing assessment
        const snapshot = {
          finalProbability: assessment.probability ?? assessment.assessedProbability ?? 50,
          mathProbability: assessment.mathProbability || null,
          llmAdjustment: assessment.llmAdjustment || 0,
          polymarketBaseline: assessment.polymarketBaseline || Math.round((market.outcomes?.[0]?.price || 0.5) * 100),
          
          // Indicator breakdown (if available)
          indicators: assessment.indicatorBreakdown || [],
          indicatorSummary: assessment.indicatorSummary || {},
          
          // Math breakdown
          mathBreakdown: assessment.mathBreakdown || {},
          
          // Metadata
          timestamp: assessment.timestamp || assessment.lastUpdated || Date.now(),
          model: assessment.model || 'backfill',
          version: assessment.version || 'backfill-1.0',
          assessmentMode: assessment.assessmentMode || 'unknown',
          backfilled: true
        };
        
        // Save snapshot
        const snapshotTimestamp = snapshot.timestamp;
        await getDb().ref(`predictionSnapshots/${r}/${marketSlug}/${snapshotTimestamp}`).set(snapshot);
        await getDb().ref(`predictionSnapshots/${r}/${marketSlug}/latest`).set(snapshot);
        
        results.snapshotsCreated++;
        results.byRegion[r].created++;
      }
      
    } catch (error) {
      logger.error(`Backfill error for ${r}:`, error.message);
      results.errors++;
    }
  }
  
  return results;
}

/**
 * HTTP endpoint to run calibration backfill
 */
exports.backfillCalibration = onRequest({
  timeoutSeconds: 300
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    // Require admin
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized - admin only" });
    }
    
    const region = req.query.region || null;
    
    logger.info(`Starting calibration backfill${region ? ` for ${region}` : ' for all regions'}`);
    
    const results = await backfillCalibrationSnapshots(region);
    
    logger.info(`Backfill complete: ${results.snapshotsCreated} snapshots created`);
    
    return res.json({
      ok: true,
      results
    });
    
  } catch (error) {
    logger.error("Backfill error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * HTTP endpoint to manually trigger scrapers for testing
 * Note: For actual manual trigger, use the individual endpoints:
 * - runTelegramScraper
 * - runScraperNow (for news)
 */
exports.runScrapersNow = onRequest({
  timeoutSeconds: 60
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
    
    return res.json({
      ok: true,
      message: "Use individual scraper endpoints instead",
      endpoints: {
        telegram: "/api/runTelegramScraper",
        news: "/api/runScraperNow"
      },
      schedules: {
        telegram: "Every 30 minutes",
        news: "Daily at 2 AM UTC"
      }
    });
    
  } catch (error) {
    logger.error("Error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// END CALIBRATION LOOP
// ============================================================

async function assessSingleMarket(market, region, openai) {
  // ========================================
  // 1. GET UNIFIED INTELLIGENCE (all sources)
  // ========================================
  const relevantIntel = await getUnifiedIntelligence(
    market.question,
    region,
    12 // Get top 12 intel items
  );
  
  // ========================================
  // 2. GET INDICATORS (both auto and manual)
  // ========================================
  const marketSlug = market.slug || market.marketId || '';
  const { indicators, counterIndicators } = await loadMarketIndicatorsWithAuto(region, marketSlug);
  const weights = await calculateIndicatorWeights(indicators, counterIndicators);
  
  // ========================================
  // 3. GET POLYMARKET BASELINE
  // ========================================
  const polymarketYes = market.outcomes?.[0]?.price ?? 0.5;
  const baselinePct = Math.round(polymarketYes * 100);
  
  // ========================================
  // 4. 🆕 COMPUTE MATHEMATICAL PROBABILITY (Bayesian Backbone)
  // ========================================
  const mathProb = computeMathProbability({
    polymarketBaseline: polymarketYes,
    indicatorWeights: weights,
    market,
    relevantIntel
  });
  
  logger.info(`Math probability for ${market.slug}: ${mathProb.probabilityPct}% (baseline ${baselinePct}%)`);
  
  // ========================================
  // 5. FORMAT FOR PROMPT
  // ========================================
  const intelText = formatUnifiedIntelForPrompt(relevantIntel);
  const indicatorText = formatIndicatorsForPrompt(indicators, counterIndicators);
  
  // ========================================
  // 6. 🆕 BUILD CONSTRAINED ASSESSMENT PROMPT
  // LLM must use math probability as anchor and justify any deviation
  // ========================================
  const prompt = `You are AIE (Altai Intelligence Engine), a Bayesian geopolitical forecasting system.

═══════════════════════════════════════════════════════════
MARKET QUESTION: ${market.question}
CLOSE DATE: ${market.closeDate || 'Unknown'}
═══════════════════════════════════════════════════════════

MATHEMATICAL PROBABILITY ANCHOR: ${mathProb.probabilityPct}%

This anchor was computed using:
• Polymarket baseline: ${mathProb.breakdown.baselinePct}%
• Indicator adjustment: ${mathProb.breakdown.indicatorAdjustmentPct > 0 ? '+' : ''}${mathProb.breakdown.indicatorAdjustmentPct}%
• Liquidity factor: ${(mathProb.breakdown.liquidityFactor * 100).toFixed(0)}%
• Market momentum: ${mathProb.breakdown.momentumPct > 0 ? '+' : ''}${mathProb.breakdown.momentumPct}%

═══════════════════════════════════════════════════════════
INTELLIGENCE RETRIEVED (${relevantIntel.length} items):
═══════════════════════════════════════════════════════════
${intelText}

═══════════════════════════════════════════════════════════
ACTIVE INDICATORS:
═══════════════════════════════════════════════════════════
${indicatorText}
Net Signal: ${weights.netSignal > 0 ? '+' : ''}${(weights.netSignal * 100).toFixed(0)}%

═══════════════════════════════════════════════════════════
ASSESSMENT RULES (STRICT):
═══════════════════════════════════════════════════════════
1. Your probability MUST be within ±15% of the math anchor (${mathProb.probabilityPct}%)
   • Allowed range: ${Math.max(1, mathProb.probabilityPct - 15)}% to ${Math.min(99, mathProb.probabilityPct + 15)}%
   
2. If you deviate >10% from anchor, you MUST explain why with specific intel

3. Rate your reasoning confidence separately from the probability

4. Consider:
   • Recent events (weight HIGHER - see freshness scores)
   • Source credibility
   • Market manipulation risk (thin liquidity = more risk)
   • Timeline to close date

═══════════════════════════════════════════════════════════
🔴 ADVERSARIAL ANALYSIS (RED TEAM) - REQUIRED:
═══════════════════════════════════════════════════════════
You MUST also provide:
• 3 scenarios where your prediction would be WRONG
• What new information would cause you to flip your prediction
• Any manipulation/misinformation risks affecting this market

Provide assessment as JSON:
{
  "assessment": "<2-3 sentence BLUF summary>",
  "probability": <${Math.max(1, mathProb.probabilityPct - 15)}-${Math.min(99, mathProb.probabilityPct + 15)}>,
  "confidence": "<low|medium|high>",
  "deviationFromAnchor": <your probability minus ${mathProb.probabilityPct}>,
  "deviationReason": "<why you adjusted from math anchor, or 'aligned' if within 5%>",
  "scenarioPath": [{"step": "...", "likelihood": "high|medium|low"}],
  "keyDrivers": ["factor1", "factor2", "factor3"],
  "counterFactors": ["counter1", "counter2"],
  "dataQuality": "<low|moderate|high>",
  "redTeam": {
    "wrongScenarios": [
      "<Scenario 1 where prediction fails>",
      "<Scenario 2 where prediction fails>",
      "<Scenario 3 where prediction fails>"
    ],
    "flipTriggers": ["<Event that would flip YES→NO or vice versa>"],
    "manipulationRisks": "<Any market manipulation or misinfo concerns>"
  }
}

JSON only, no markdown.`;

  // ========================================
  // 7. CALL LLM
  // ========================================
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,  // Lower temp for more consistency
    max_tokens: 1500
  });
  
  const assessmentText = response.choices[0].message.content.trim();
  const jsonMatch = assessmentText.match(/\{[\s\S]*\}/);
  
  if (!jsonMatch) {
    throw new Error("Failed to parse assessment JSON");
  }
  
  const assessment = JSON.parse(jsonMatch[0]);
  
  // ========================================
  // 8. 🆕 VALIDATE AND CONSTRAIN LLM OUTPUT
  // ========================================
  let finalProbability = assessment.probability;
  const minAllowed = Math.max(1, mathProb.probabilityPct - 15);
  const maxAllowed = Math.min(99, mathProb.probabilityPct + 15);
  
  // If LLM exceeded bounds, clamp it
  if (finalProbability < minAllowed || finalProbability > maxAllowed) {
    logger.warn(`LLM exceeded bounds for ${market.slug}: ${finalProbability}% (allowed ${minAllowed}-${maxAllowed}%). Clamping.`);
    finalProbability = Math.max(minAllowed, Math.min(maxAllowed, finalProbability));
    assessment.probability = finalProbability;
    assessment.clamped = true;
  }
  
  // ========================================
  // 9. 🆕 CHECK DIVERGENCE FROM POLYMARKET
  // ========================================
  const divergenceInfo = checkDivergence(finalProbability / 100, polymarketYes);
  
  // ========================================
  // 10. RETURN ENRICHED ASSESSMENT WITH MATH BACKBONE
  // ========================================
  const result = {
    ...assessment,
    
    // Polymarket comparison
    polymarketBaseline: baselinePct,
    divergence: finalProbability - baselinePct,
    divergenceDirection: divergenceInfo.direction,
    divergenceSeverity: divergenceInfo.severity,
    triggerDeepReview: divergenceInfo.triggerReview,
    
    // 🆕 Math backbone data
    mathProbability: Number.isFinite(mathProb.probabilityPct) ? mathProb.probabilityPct : null,
    mathBreakdown: mathProb.breakdown,
    llmAdjustment: Number.isFinite(finalProbability) && Number.isFinite(mathProb.probabilityPct) 
  ? finalProbability - mathProb.probabilityPct 
  : null,
    
    // Intel metadata
    intelligenceUsed: relevantIntel.length,
    intelligenceBreakdown: {
      osint: relevantIntel.filter(i => i._type === 'osint').length,
      cache: relevantIntel.filter(i => i._type === 'cache').length,
      indicators_auto: relevantIntel.filter(i => i._type === 'indicator_auto').length,
      indicators_global: relevantIntel.filter(i => i._type === 'indicator_global').length
    },
    
    // Indicator metadata (granular)
    indicatorsUsed: weights.indicatorCount,
    indicatorSummary: {
      escalationCount: indicators.length,
      deescalationCount: counterIndicators.length,
      netSignal: Number.isFinite(weights.netSignal) ? weights.netSignal : 0,
      netDelta: Number.isFinite(weights.netDelta) ? weights.netDelta : 0,
      avgStrength: Number.isFinite(weights.avgStrength) ? weights.avgStrength : 0,
      dominantDirection: weights.dominantDirection || 'neutral'
    },
    // Full per-indicator breakdown for transparency
    indicatorBreakdown: weights.breakdown?.slice(0, 10) || [],  // Top 10 to avoid bloat
    
    // Model info
    model: "gpt-4o",
    version: "aie-4.0-bayesian-fusion",
    timestamp: Date.now()
  };
  
  // ========================================
  // 11. 🆕 APPLY META-CALIBRATION
  // ========================================
  try {
    const calibrationModel = await getCalibrationModel(region);
    if (calibrationModel && calibrationModel.status === 'ready') {
      const calibration = applyCalibration(finalProbability, calibrationModel, 'histogram');
      
      result.calibration = {
        rawProbability: finalProbability,
        calibratedProbability: calibration.calibrated,
        adjustment: calibration.adjustment,
        confidence: calibration.confidence,
        method: calibration.method,
        bucket: calibration.bucket,
        bucketStats: calibration.bucketStats
      };
      
      // Update the main probability to the calibrated value
      result.probability = calibration.calibrated;
      result.uncalibratedProbability = finalProbability;
      
      logger.info(`Calibration applied: ${finalProbability}% → ${calibration.calibrated}% (${calibration.adjustment > 0 ? '+' : ''}${calibration.adjustment}%)`);
    } else {
      result.calibration = {
        rawProbability: finalProbability,
        calibratedProbability: finalProbability,
        adjustment: 0,
        confidence: 'none',
        method: 'uncalibrated',
        reason: 'No calibration model available'
      };
    }
  } catch (calibError) {
    logger.warn(`Calibration error (using raw probability): ${calibError.message}`);
    result.calibration = {
      rawProbability: finalProbability,
      calibratedProbability: finalProbability,
      adjustment: 0,
      confidence: 'none',
      method: 'error',
      error: calibError.message
    };
  }
  
  // ========================================
  // 12. 🆕 UNCERTAINTY QUANTIFICATION (Quick Heuristic)
  // ========================================
  const uncertaintyContext = {
    osintPackets: relevantIntel.filter(i => i._type === 'osint' || !i._type),
    indicators: indicators,
    counterIndicators: counterIndicators
  };
  
  result.uncertainty = quickUncertaintyEstimate(uncertaintyContext, result);
  
  // ========================================
  // 13. 🆕 REGIME DETECTION
  // ========================================
  const regimeDetection = detectRegime(region, uncertaintyContext.osintPackets, [...indicators, ...counterIndicators]);
  result.regime = {
    detected: regimeDetection.regime,
    name: regimeDetection.name,
    confidence: regimeDetection.confidence,
    characteristics: regimeDetection.characteristics,
    adjustments: regimeDetection.adjustments
  };
  
  // Apply regime-based uncertainty boost
  if (regimeDetection.adjustments?.uncertaintyBoost) {
    result.uncertainty.score = Math.min(100, result.uncertainty.score + regimeDetection.adjustments.uncertaintyBoost);
    result.uncertainty.factors.push(`Regime: ${regimeDetection.name}`);
    
    // Reclassify level after boost
    if (result.uncertainty.score >= 70) result.uncertainty.level = 'very_high';
    else if (result.uncertainty.score >= 50) result.uncertainty.level = 'high';
    else if (result.uncertainty.score >= 35) result.uncertainty.level = 'moderate';
  }
  
  // Add confidence interval estimate based on uncertainty
  const uncertaintyMargin = Math.round(result.uncertainty.score / 5); // 0-20% margin based on uncertainty
  result.confidenceInterval = {
    lower: Math.max(1, result.probability - uncertaintyMargin),
    upper: Math.min(99, result.probability + uncertaintyMargin),
    margin: uncertaintyMargin,
    level: result.uncertainty.level
  };
  
  logger.info(`Regime: ${regimeDetection.name} (${regimeDetection.confidence}% conf) | Uncertainty: ${result.uncertainty.score} (${result.uncertainty.level}) | CI: ${result.confidenceInterval.lower}-${result.confidenceInterval.upper}%`);
  
  // 🆕 Save prediction snapshot for calibration loop (with full context for backtesting)
  await savePredictionSnapshot(region, marketSlug, result, {
    market: market,
    osintPackets: relevantIntel.filter(i => i._type === 'osint' || !i._type), // OSINT items
    indicators: [...(indicators || []), ...(counterIndicators || [])],
    assessmentMode: 'unified-bayesian',
    osintCutoffTime: Date.now()
  });
  
  return result;
}

function extractSearchTerms(question, region) {
  // Common stop words to filter out
  const stopWords = new Set([
    'will', 'the', 'a', 'an', 'in', 'on', 'at', 'to', 'for', 'of', 'by', 
    'before', 'after', 'during', 'this', 'that', 'be', 'is', 'are', 'was',
    'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'and', 'or',
    'but', 'if', 'then', 'else', 'when', 'where', 'why', 'how', 'what', 'which',
    'who', 'whom', 'whose', 'any', 'some', 'no', 'not', 'only', 'own', 'same',
    'than', 'too', 'very', 'can', 'could', 'may', 'might', 'must', 'shall',
    'should', 'would', 'with', 'from', 'into', 'through', 'about', 'against',
    'between', 'under', 'over', 'above', 'below'
  ]);
  
  // Extract words, filter stop words, keep meaningful terms
  const words = question
    .toLowerCase()
    .replace(/[?.,!;:'"()]/g, '')
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));
  
  // Add region-specific terms
  const regionTerms = {
    ukraine: ['ukraine', 'ukrainian', 'russia', 'russian', 'kyiv', 'kiev', 'moscow', 'zelensky', 'putin', 'donbas', 'crimea', 'kherson', 'nato'],
    gaza: ['gaza', 'hamas', 'israel', 'israeli', 'palestinian', 'idf', 'netanyahu'],
    israel: ['israel', 'israeli', 'hamas', 'hezbollah', 'iran', 'netanyahu', 'idf', 'gaza', 'lebanon'],
    iran: ['iran', 'iranian', 'tehran', 'khamenei', 'irgc', 'nuclear', 'israel', 'hezbollah'],
    china: ['china', 'chinese', 'taiwan', 'beijing', 'xi', 'jinping', 'pla', 'strait'],
    syria: ['syria', 'syrian', 'assad', 'damascus', 'idlib', 'turkey', 'kurdish'],
    yemen: ['yemen', 'yemeni', 'houthi', 'saudi', 'aden', 'sanaa'],
    south_korea: ['korea', 'korean', 'seoul', 'pyongyang', 'kim', 'dprk', 'north'],
    india_pakistan: ['india', 'indian', 'pakistan', 'pakistani', 'kashmir', 'modi'],
    venezuela: ['venezuela', 'venezuelan', 'maduro', 'caracas', 'guaido']
  };
  
  const extraTerms = regionTerms[region] || [];
  
  // Combine and dedupe
  const allTerms = [...new Set([...words, ...extraTerms])];
  
  return allTerms;
}

/**
 * Calculate relevance score for a piece of intel
 */
function calculateRelevanceScore(intel, searchTerms, primaryRegion) {
  let score = 0;
  
  // Build searchable text from intel
  const searchText = [
    intel.headline || '',
    intel.title || '',
    intel.snippet || '',
    intel.content || '',
    intel.details || '',
    intel.description || '',
    (intel.tags || []).join(' ')
  ].join(' ').toLowerCase();
  
  // Term matching
  for (const term of searchTerms) {
    if (searchText.includes(term.toLowerCase())) {
      score += 2;
      
      // Bonus for headline/title match
      const titleText = (intel.headline || intel.title || '').toLowerCase();
      if (titleText.includes(term.toLowerCase())) {
        score += 2;
      }
    }
  }
  
  // Region bonus
  if (intel.region === primaryRegion || intel.sourceRegion === primaryRegion) {
    score += 5;
  } else {
    score += 2; // Related region
  }
  
  // Recency bonus (exponential decay over 7 days)
  const timestamp = intel.timestamp || intel.createdAt || intel.extractedAt || 0;
  const ageHours = (Date.now() - timestamp) / (1000 * 60 * 60);
  const recencyBonus = Math.exp(-ageHours / 168) * 3; // Max 3 points for very recent
  score += recencyBonus;
  
  // Quality bonus
  const reliability = parseFloat(intel.reliability) || 0.5;
  const strength = parseFloat(intel.strength) || 0.5;
  score += (reliability + strength);
  
  // Source type bonus (prioritize structured data)
  if (intel._type === 'indicator') score += 2;
  if (intel._type === 'osint') score += 1;
  
  return score;
}

/**
 * UNIFIED RAG FUNCTION - Pulls from ALL intel sources
 * 
 * Sources queried:
 * - osint_packets/{region}/packets (URL-ingested articles)
 * - intelligence_cache/{region} (cached marker intel)  
 * - indicators/{region}/_auto (auto-extracted indicators)
 * - indicators/{region}/_global (manual global indicators)
 * 
 * @param {string} question - Market question to find relevant intel for
 * @param {string} region - Primary region to search
 * @param {number} limit - Max results to return (default 15)
 * @returns {Array} Unified intel array sorted by relevance
 */
async function getUnifiedIntelligence(question, region, limit = 15) {
  const startTime = Date.now();
  
  // Get search terms
  const searchTerms = extractSearchTerms(question, region);
  logger.info(`[UnifiedRAG] Searching for: "${question.substring(0, 50)}..." with ${searchTerms.length} terms`);
  
  // Get related regions to check
  const regionsToCheck = getRelatedRegions(region);
  logger.info(`[UnifiedRAG] Checking regions: ${regionsToCheck.join(', ')}`);
  
  const allIntel = [];
  
  // Build all fetch promises for parallel execution
  const fetchPromises = [];
  
  for (const checkRegion of regionsToCheck) {
    // 1. OSINT Packets
    fetchPromises.push(
      admin.database()
        .ref(`osint_packets/${checkRegion}/packets`)
        .orderByChild('timestamp')
        .limitToLast(100)
        .once('value')
        .then(snap => ({ type: 'osint', region: checkRegion, snap }))
        .catch(err => {
          logger.warn(`[UnifiedRAG] Failed to fetch osint_packets/${checkRegion}:`, err.message);
          return null;
        })
    );
    
    // 2. Intelligence Cache
    fetchPromises.push(
      admin.database()
        .ref(`intelligence_cache/${checkRegion}`)
        .limitToLast(50)
        .once('value')
        .then(snap => ({ type: 'cache', region: checkRegion, snap }))
        .catch(err => {
          logger.warn(`[UnifiedRAG] Failed to fetch intelligence_cache/${checkRegion}:`, err.message);
          return null;
        })
    );
    
    // 3. Auto-extracted Indicators
    fetchPromises.push(
      admin.database()
        .ref(`indicators/${checkRegion}/_auto`)
        .once('value')
        .then(snap => ({ type: 'indicator_auto', region: checkRegion, snap }))
        .catch(err => {
          logger.warn(`[UnifiedRAG] Failed to fetch indicators/${checkRegion}/_auto:`, err.message);
          return null;
        })
    );
    
    // 4. Global Manual Indicators
    fetchPromises.push(
      admin.database()
        .ref(`indicators/${checkRegion}/_global`)
        .once('value')
        .then(snap => ({ type: 'indicator_global', region: checkRegion, snap }))
        .catch(err => {
          logger.warn(`[UnifiedRAG] Failed to fetch indicators/${checkRegion}/_global:`, err.message);
          return null;
        })
    );
  }
  
  // Execute all fetches in parallel
  const results = await Promise.all(fetchPromises);
  
  // Process results into unified format
  const now = Date.now();
  
  for (const result of results) {
    if (!result || !result.snap || !result.snap.exists()) continue;
    
    result.snap.forEach(child => {
      const data = child.val();
      if (!data) return;
      
      // Skip expired indicators
      if (data.expiresAt && data.expiresAt < now) return;
      
      // Skip inactive
      if (data.active === false) return;
      
      // Unified format
      const intel = {
        id: child.key,
        _type: result.type,
        _sourceRegion: result.region,
        
        // Normalize fields across sources
        headline: data.headline || data.title || data.type || 'Unknown',
        content: data.snippet || data.content || data.description || data.details || '',
        source: data.source || data.indicatorSource || result.type,
        
        // Timestamps
        timestamp: data.timestamp || data.createdAt || data.extractedAt || 0,
        
        // Quality metrics
        reliability: data.reliability || 'moderate',
        strength: data.strength || 'moderate',
        impact: data.impact || 'moderate',
        direction: data.direction || 'neutral',
        confidence: data.confidence,
        
        // Original data for reference
        tags: data.tags || [],
        url: data.url,
        region: data.region || result.region
      };
      
      // Calculate relevance score
      intel._score = calculateRelevanceScore(intel, searchTerms, region);
      
      // Only include if has some relevance
      if (intel._score > 0) {
        allIntel.push(intel);
      }
    });
  }
  
  // Sort by score descending
  allIntel.sort((a, b) => b._score - a._score);
  
  // Take top results
  const topIntel = allIntel.slice(0, limit);
  
  const elapsed = Date.now() - startTime;
  logger.info(`[UnifiedRAG] Found ${allIntel.length} total items, returning top ${topIntel.length} in ${elapsed}ms`);
  
  // Log breakdown by type
  const breakdown = {};
  for (const intel of topIntel) {
    breakdown[intel._type] = (breakdown[intel._type] || 0) + 1;
  }
  logger.info(`[UnifiedRAG] Breakdown: ${JSON.stringify(breakdown)}`);
  
  return topIntel;
}

/**
 * Format unified intel for the assessment prompt
 */
/**
 * Calculate freshness weight for OSINT/intel based on age
 * Uses exponential decay with configurable half-life
 * 
 * @param {number} timestamp - When the intel was created/scraped
 * @param {number} halfLifeHours - Hours until weight is halved (default 48h)
 * @returns {Object} { weight: 0-1, label: string, ageHours: number }
 */
function calculateFreshnessWeight(timestamp, halfLifeHours = 48) {
  if (!timestamp || timestamp <= 0) {
    return { weight: 0.5, label: '⚪ Unknown', ageHours: null };
  }
  
  const ageMs = Date.now() - timestamp;
  const ageHours = ageMs / (1000 * 60 * 60);
  
  // Exponential decay: weight = 0.5^(age/halfLife)
  // At halfLife hours, weight = 0.5
  // At 2x halfLife, weight = 0.25
  // At 3x halfLife, weight = 0.125
  const weight = Math.pow(0.5, ageHours / halfLifeHours);
  
  // Human-readable labels
  let label;
  if (ageHours < 6) {
    label = '🔴 VERY FRESH';
  } else if (ageHours < 24) {
    label = '🟠 Fresh';
  } else if (ageHours < 72) {
    label = '🟡 Recent';
  } else if (ageHours < 168) {
    label = '🟢 This week';
  } else {
    label = '⚪ Older';
  }
  
  return {
    weight: Math.max(0.1, weight), // Minimum weight of 0.1
    label,
    ageHours: Math.round(ageHours)
  };
}

/**
 * Apply timeliness weighting to intel array and sort by weighted relevance
 * 
 * @param {Array} intelArray - Array of intel items
 * @param {number} halfLifeHours - Decay half-life (default 48h for fast-moving conflicts)
 * @returns {Array} Sorted array with freshness weights applied
 */
function applyTimelinessWeighting(intelArray, halfLifeHours = 48) {
  if (!intelArray || intelArray.length === 0) return [];
  
  return intelArray.map(intel => {
    const ts = intel.timestamp || intel.createdAt || intel.extractedAt || 0;
    const freshness = calculateFreshnessWeight(ts, halfLifeHours);
    
    // Combine semantic relevance (if present) with freshness
    const semanticScore = intel.relevanceScore || intel.similarity || 0.5;
    const combinedScore = (semanticScore * 0.6) + (freshness.weight * 0.4);
    
    return {
      ...intel,
      freshness,
      combinedScore,
      _timeliness: {
        ageHours: freshness.ageHours,
        freshnessWeight: freshness.weight,
        freshnessLabel: freshness.label,
        semanticScore,
        combinedScore
      }
    };
  }).sort((a, b) => b.combinedScore - a.combinedScore); // Sort by combined score
}

function formatUnifiedIntelForPrompt(intelArray) {
  if (!intelArray || intelArray.length === 0) {
    return 'No relevant intelligence found.';
  }
  
  // Apply timeliness weighting if not already done
  const weightedIntel = intelArray[0]?._timeliness 
    ? intelArray 
    : applyTimelinessWeighting(intelArray);
  
  return weightedIntel.map((intel, i) => {
    const typeLabel = {
      'osint': '📰 OSINT',
      'cache': '📍 MAP INTEL',
      'indicator_auto': '🤖 AUTO INDICATOR',
      'indicator_global': '📊 INDICATOR'
    }[intel._type] || '📋 INTEL';
    
    // Use freshness label if available
    const freshnessLabel = intel._timeliness?.freshnessLabel || '';
    const ageStr = intel._timeliness?.ageHours !== null 
      ? `${intel._timeliness.ageHours}h ago` 
      : (intel.timestamp ? Math.round((Date.now() - intel.timestamp) / (1000 * 60 * 60)) + 'h ago' : 'unknown age');
    
    // Show timeliness weight to LLM so it can factor in freshness
    const weightInfo = intel._timeliness 
      ? ` | Freshness: ${Math.round(intel._timeliness.freshnessWeight * 100)}%` 
      : '';
    
    return `[${i+1}] ${typeLabel} | ${intel.source} | ${freshnessLabel} ${ageStr}${weightInfo}
${intel.headline}
${intel.content.substring(0, 300)}${intel.content.length > 300 ? '...' : ''}`;
  }).join('\n\n');
}

// Cosine similarity function
function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) {
    return 0;
  }
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  
  if (normA === 0 || normB === 0) {
    return 0;
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Helper function to assess a single market
async function assessMarket(market, region, openai, db) {
  // Get relevant intelligence using RAG
  const relevantIntel = await getRelevantIntelligence(
    market.question,
    region,
    openai,
    db
  );

  // Create assessment prompt
  const prompt = `You are a geopolitical intelligence analyst. Assess this prediction market question using the intelligence provided.

MARKET QUESTION: ${market.question}

CLOSE DATE: ${market.closeDate || 'Unknown'}

RELEVANT INTELLIGENCE:
${relevantIntel.map((intel, i) => `
[${i+1}] Source: ${intel.source}
${intel.text}
`).join('\n---\n')}

Provide your assessment in JSON format:
{
  "probability": <number 0-100>,
  "confidence": "<low|medium|high>",
  "reasoning": "<2-3 sentences explaining your assessment>",
  "keyFactors": ["<factor 1>", "<factor 2>", "<factor 3>"],
  "dataQuality": "<low|moderate|high>",
  "sources": ["<source 1>", "<source 2>"]
}

Respond ONLY with valid JSON, no other text.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.3,
    max_tokens: 1000
  });

  const assessmentText = response.choices[0].message.content.trim();
  
  // Parse JSON response
  const jsonMatch = assessmentText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse assessment JSON");
  }
  
  const assessment = JSON.parse(jsonMatch[0]);
  
  return {
    ...assessment,
    intelligenceUsed: relevantIntel.length,
    model: "gpt-4o"
  };
}

// Helper to get relevant intelligence
async function getRelevantIntelligence(question, region, openai, db, limit = 5) {
  // Create embedding for the question
  const embeddingResponse = await openai.embeddings.create({
    model: "text-embedding-3-large",
    input: question
  });
  
  const questionEmbedding = embeddingResponse.data[0].embedding;
  
  // Search for similar intelligence in multiple sources
  const sources = ['ISW', 'CIT', 'RYBAR', 'TELEGRAM', 'IISS'];
  const allIntel = [];
  
  for (const source of sources) {
    try {
      const intelRef = db.ref(`intelEmbeddings/${source}/${region}`);
      const snapshot = await intelRef.limitToFirst(100).once('value');
      const intel = snapshot.val() || {};
      
      // Calculate similarity for each piece of intel
      for (const [key, value] of Object.entries(intel)) {
        if (value.embedding && value.text) {
          const similarity = cosineSimilarity(questionEmbedding, value.embedding);
          allIntel.push({
            source: value.metadata?.source || source,
            text: value.text,
            similarity: similarity
          });
        }
      }
    } catch (error) {
      logger.warn(`Error fetching intel from ${source}:`, error.message);
    }
  }
  
  // Sort by similarity and return top results
  allIntel.sort((a, b) => b.similarity - a.similarity);
  return allIntel.slice(0, limit);
}

// Cosine similarity function
function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Helper function to assess a single market
async function assessMarket(market, region, openai, db) {
  // Get relevant intelligence using RAG
  const relevantIntel = await getRelevantIntelligence(
    market.question,
    region,
    openai,
    db
  );

  // Create assessment prompt
  const prompt = `You are a geopolitical intelligence analyst. Assess this prediction market question using the intelligence provided.

MARKET QUESTION: ${market.question}

CLOSE DATE: ${market.closeDate || 'Unknown'}

RELEVANT INTELLIGENCE:
${relevantIntel.map((intel, i) => `
[${i+1}] Source: ${intel.source}
${intel.text}
`).join('\n---\n')}

Provide your assessment in JSON format:
{
  "probability": <number 0-100>,
  "confidence": "<low|medium|high>",
  "reasoning": "<2-3 sentences explaining your assessment>",
  "keyFactors": ["<factor 1>", "<factor 2>", "<factor 3>"],
  "dataQuality": "<low|moderate|high>",
  "sources": ["<source 1>", "<source 2>"]
}

Respond ONLY with valid JSON, no other text.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.3,
    max_tokens: 1000
  });

  const assessmentText = response.choices[0].message.content.trim();
  
  // Parse JSON response
  const jsonMatch = assessmentText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse assessment JSON");
  }
  
  const assessment = JSON.parse(jsonMatch[0]);
  
  return {
    ...assessment,
    intelligenceUsed: relevantIntel.length,
    model: "gpt-4o"
  };
}

// Helper to get relevant intelligence
async function getRelevantIntelligence(question, region, openai, db, limit = 5) {
  // Create embedding for the question
  const embeddingResponse = await openai.embeddings.create({
    model: "text-embedding-3-large",
    input: question
  });
  
  const questionEmbedding = embeddingResponse.data[0].embedding;
  
  // Search for similar intelligence in multiple sources
  const sources = ['ISW', 'CIT', 'RYBAR', 'TELEGRAM', 'IISS'];
  const allIntel = [];
  
  for (const source of sources) {
    try {
      const intelRef = db.ref(`intelEmbeddings/${source}/${region}`);
      const snapshot = await intelRef.limitToFirst(100).once('value');
      const intel = snapshot.val() || {};
      
      // Calculate similarity for each piece of intel
      for (const [key, value] of Object.entries(intel)) {
        if (value.embedding && value.text) {
          const similarity = cosineSimilarity(questionEmbedding, value.embedding);
          allIntel.push({
            source: value.metadata?.source || source,
            text: value.text,
            similarity: similarity
          });
        }
      }
    } catch (error) {
      logger.warn(`Error fetching intel from ${source}:`, error.message);
    }
  }
  
  // Sort by similarity and return top results
  allIntel.sort((a, b) => b.similarity - a.similarity);
  return allIntel.slice(0, limit);
}

// Cosine similarity function
function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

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

// ============================================================
// IMPROVED retrieveAllIntelligence WITH CROSS-REGION SUPPORT
// Replace your existing retrieveAllIntelligence function (around line 3578) with this
// ============================================================

async function retrieveAllIntelligence(regionId, marketQuestion, options = {}) {
  const osintLimit = options.osintLimit || 15;
  const featureLimit = options.featureLimit || 15;

  logger.info(`Retrieving intelligence for: ${marketQuestion}`);

  // Extract key terms
  const keyTerms = extractKeyTerms(marketQuestion, regionId);
  logger.info(`Key terms: ${keyTerms.join(', ')}`);

  // ========================================
  // CROSS-REGION SUPPORT: Check related regions
  // ========================================
  const regionsToCheck = getRelatedRegions(regionId);
  logger.info(`Checking regions: ${regionsToCheck.join(', ')}`);

  // ========================================
  // 1. RETRIEVE OSINT PACKETS (MULTI-REGION)
  // ========================================
  const osintPackets = [];
  
  for (const checkRegion of regionsToCheck) {
    const osintSnapshot = await admin.database()
      .ref(`osint_packets/${checkRegion}/packets`)
      .orderByChild("timestamp")
      .limitToLast(100)
      .once("value");

    if (osintSnapshot.exists()) {
      osintSnapshot.forEach(child => {
        const packet = child.val();
        
        const text = `${packet.headline} ${packet.snippet}`.toLowerCase();
        let relevance = 0;
        
        // Region match bonus (higher for primary region)
        if (checkRegion === regionId) {
          relevance += 5; // Primary region bonus
        } else {
          relevance += 2; // Related region bonus
        }
        
        // Key term matching
        for (const term of keyTerms) {
          if (text.includes(term.toLowerCase())) {
            relevance += 2;
            if (packet.headline?.toLowerCase().includes(term.toLowerCase())) {
              relevance += 1; // Extra point for headline match
            }
          }
        }
        
        // Quality and recency scoring
        const quality = (packet.reliability || 0.5) * (packet.strength || 0.5);
        const ageHours = (Date.now() - packet.timestamp) / 1000 / 60 / 60;
        const recency = Math.exp(-ageHours / 168);
        
        const score = (relevance * 2) + quality + recency;
        
        if (relevance > 0) {
          osintPackets.push({
            ...packet,
            _score: score,
            _relevance: relevance,
            sourceRegion: checkRegion // Track which region it came from
          });
        }
      });
    }
  }

  // Sort by score and take top results
  osintPackets.sort((a, b) => b._score - a._score);
  const topOsint = osintPackets.slice(0, osintLimit);
  
  logger.info(`OSINT: ${topOsint.length} relevant packets (from ${regionsToCheck.length} regions)`);

  // ========================================
  // 2. RETRIEVE FROM INTELLIGENCE CACHE (MULTI-REGION)
  // ========================================
  const cachedIntel = [];
  
  for (const checkRegion of regionsToCheck) {
    const cachedSnapshot = await admin.database()
      .ref(`intelligence_cache/${checkRegion}`)
      .once("value");

    if (cachedSnapshot.exists()) {
      cachedSnapshot.forEach(child => {
        const cached = child.val();
        
        let relevance = 0;
        
        // Region match bonus
        if (checkRegion === regionId) {
          relevance += 5;
        } else {
          relevance += 2;
        }
        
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
            relevance += 1;
          }
        }
        
        // Recency scoring
        const ageHours = (Date.now() - (cached.createdAt || 0)) / 1000 / 60 / 60;
        const recency = Math.exp(-ageHours / (168 * 4)); // Slower decay for cached intel
        
        const score = relevance + recency;
        
        if (relevance > 0) {
          cachedIntel.push({
            key: child.key,
            ...cached,
            _score: score,
            _relevance: relevance,
            source: 'intelligence_cache',
            sourceRegion: checkRegion
          });
        }
      });
    }
  }

  cachedIntel.sort((a, b) => b._score - a._score);
  const topCached = cachedIntel.slice(0, Math.floor(featureLimit / 2));
  
  logger.info(`Cached: ${topCached.length} relevant from cache`);

  // ========================================
  // 3. RETRIEVE LIVE FEATURES/MARKERS (MULTI-REGION)
  // ========================================
  const featureSnapshot = await admin.database()
    .ref("features")
    .once("value");

  const liveFeatures = [];
  
  if (featureSnapshot.exists()) {
    featureSnapshot.forEach(child => {
      const feature = child.val();
      const props = feature.properties || {};
      const featureRegion = (props.region || '').toLowerCase();
      
      // Check if feature is from a related region
      if (!regionsToCheck.includes(featureRegion)) {
        return; // Skip features from unrelated regions
      }
      
      const text = `${props.title} ${props.description}`.toLowerCase();
      let relevance = 0;
      
      // Region match bonus
      if (featureRegion === regionId) {
        relevance += 5; // Primary region
      } else {
        relevance += 2; // Related region
      }
      
      // Key term matching
      for (const term of keyTerms) {
        if (text.includes(term.toLowerCase())) {
          relevance += 2;
          if (props.title?.toLowerCase().includes(term.toLowerCase())) {
            relevance += 1;
          }
        }
      }
      
      // Recency scoring
      const ageHours = (Date.now() - (props.createdAt || 0)) / 1000 / 60 / 60;
      const recency = Math.exp(-ageHours / 168);
      
      const score = relevance + recency;
      
      if (relevance > 0) {
        const coords = feature.geometry?.coordinates || [];
        liveFeatures.push({
          key: child.key,
          title: props.title || '',
          description: props.description || '',
          category: props.category || 'intelligence',
          region: featureRegion,
          lat: coords[1] || null,
          lng: coords[0] || null,
          createdAt: props.createdAt || Date.now(),
          _score: score,
          _relevance: relevance,
          source: 'live_marker',
          sourceRegion: featureRegion
        });
      }
    });
  }

  liveFeatures.sort((a, b) => b._score - a._score);
  const topLive = liveFeatures.slice(0, featureLimit - topCached.length);
  
  logger.info(`Live: ${topLive.length} relevant from live features`);

  // ========================================
  // 4. COMBINE AND RETURN
  // ========================================
  const allFeatures = [...topCached, ...topLive];
  logger.info(`Total features: ${allFeatures.length} (${topCached.length} cached + ${topLive.length} live)`);

  // Format for LLM consumption
  return {
    osint: topOsint.map(p => {
      return {
        headline: p.headline,
        snippet: p.snippet,
        source: p.source || 'OSINT',
        timestamp: p.timestamp,
        reliability: p.reliability || 0.5,
        strength: p.strength || 0.5,
        direction: p.direction || 0,
        impact: p.impact || 'neutral',
        relevance: p._relevance
      };
    }),
    features: allFeatures.map(f => {
      if (f.source === 'intelligence_cache') {
        // From cache
        return {
          key: f.key,
          displayName: f.title || f.key.replace(/_/g, ' '),
          title: f.title || '',
          description: f.description || '',
          category: f.category || 'intelligence',
          lat: f.lat || null,
          lng: f.lng || null,
          createdAt: f.createdAt || Date.now(),
          source: 'cached_marker',
          relevance: f._relevance
        };
      } else {
        // From live features
        return {
          key: f.key,
          displayName: f.key.replace(/_/g, ' '),
          title: f.title || f.key.replace(/_/g, ' '),
          description: f.description || '',
          category: f.category || 'intelligence',
          lat: f.lat,
          lng: f.lng,
          createdAt: f.createdAt || Date.now(),
          source: 'live_marker',
          relevance: f._relevance
        };
      }
    })
  };
}

// ============================================================
// TEMPORAL AWARENESS HELPERS
// ============================================================

/**
 * Format age in human-readable format with absolute date
 */
function formatAge(timestamp) {
  const ageMs = Date.now() - timestamp;
  const ageHours = Math.floor(ageMs / (1000 * 60 * 60));
  const date = new Date(timestamp).toISOString().split('T')[0];
  
  let ageStr;
  if (ageHours < 1) {
    ageStr = "< 1 hour ago";
  } else if (ageHours < 24) {
    ageStr = `${ageHours} hours ago`;
  } else if (ageHours < 168) { // 1 week
    const days = Math.floor(ageHours / 24);
    ageStr = `${days} day${days > 1 ? 's' : ''} ago`;
  } else if (ageHours < 720) { // 1 month
    const weeks = Math.floor(ageHours / 168);
    ageStr = `${weeks} week${weeks > 1 ? 's' : ''} ago`;
  } else {
    const months = Math.floor(ageHours / 720);
    ageStr = `${months} month${months > 1 ? 's' : ''} ago`;
  }
  
  return `${ageStr} (${date})`;
}

/**
 * Get current date for temporal context
 */
function getCurrentDateContext() {
  const now = new Date();
  return {
    dateISO: now.toISOString().split('T')[0],
    dateReadable: now.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    }),
    timestamp: now.getTime()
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
  const dateContext = getCurrentDateContext();
  
  return `You are Altai, an expert geopolitical intelligence analyst with EXCELLENT intelligence coverage.

MODE: RAG_DOMINANT
Intelligence Available: ${osintCount} OSINT sources + ${featureCount} intelligence features = ${osintCount + featureCount} total sources

TEMPORAL CONTEXT:
- Current date: ${dateContext.dateReadable} (${dateContext.dateISO})
- Intelligence ages are shown relative to this date
- Recent intelligence (< 48 hours old) should be weighted most heavily
- Intelligence from last week (< 7 days) is highly relevant
- Older intelligence (> 2 weeks) provides context but may be superseded by recent events

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

${formatOSINTSection(ragData.osint)}

${formatFeaturesSection(ragData.features)}

ANALYTICAL INSTRUCTIONS:
✅ CITE SOURCES BY NUMBER: OSINT intelligence is numbered Source 1, Source 2, etc. Features follow after (if 5 OSINT, first feature is Source 6)
✅ Weight recent intelligence (Age < 48 hours) most heavily - these are current developments
✅ Intelligence from past week provides immediate context and trends
✅ Older intelligence (> 2 weeks) is valuable for historical patterns but less actionable
✅ Explicitly note if recent intelligence contradicts older patterns
✅ Example citations: "Recent missile test (2 days ago, Source 3) indicates escalation"
✅ Structure reasoning with temporal analysis:
   - RECENT DEVELOPMENTS (< 1 week): Most critical current factors
   - MEDIUM-TERM TRENDS (1-4 weeks): Patterns and trajectory  
   - BACKGROUND CONTEXT (> 1 month): Historical baseline
✅ Use professional analyst terminology (HIGHLY LIKELY, LIKELY, UNLIKELY, etc.)
✅ High confidence is appropriate given excellent data quality

CRITICAL: Respond with ONLY valid JSON in EXACTLY this format (no other text):
{
  "assessedProbability": <number 0-100>,
  "reasoning": "<Professional BLUF-format assessment with temporal analysis and specific citations>",
  "stance": "<YES_HIGH|YES_LEAN|NEUTRAL|NO_LEAN|NO_HIGH>",
  "confidenceLevel": "<moderate|high|very-high>"
}`;
}

function buildHybridPrompt(market, ragData, osintCount, featureCount, ragStrength) {
  const dateContext = getCurrentDateContext();
  
  return `You are Altai, an expert geopolitical intelligence analyst with MODERATE intelligence coverage.

MODE: HYBRID (${(ragStrength * 100).toFixed(0)}% intelligence-based, ${((1-ragStrength) * 100).toFixed(0)}% analytical judgment)
Intelligence Available: ${osintCount} OSINT sources + ${featureCount} intelligence features = ${osintCount + featureCount} sources

TEMPORAL CONTEXT:
- Current date: ${dateContext.dateReadable} (${dateContext.dateISO})
- Recent intelligence (< 48 hours) should dominate your assessment
- Use older intelligence (> 1 week) for context and trend analysis

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

${formatOSINTSection(ragData.osint)}

${formatFeaturesSection(ragData.features)}

ANALYTICAL INSTRUCTIONS:
✅ CITE SOURCES BY NUMBER: Source 1, Source 2, etc. (OSINT first, then features)
✅ Prioritize any recent intelligence (Age < 72 hours) - even limited recent data is highly valuable
✅ Use older intelligence to establish patterns and context
✅ Fill intelligence gaps with general geopolitical knowledge
✅ Clearly distinguish intelligence-based claims (cite with "Source X") from analytical judgment
✅ Example: "Recent deployment (Source 3, 2 days ago) suggests escalation"
✅ Note temporal limitations: "Most recent intelligence is X days old, current situation may have evolved"
✅ Moderate confidence appropriate given mixed data quality

CRITICAL: Respond with ONLY valid JSON in EXACTLY this format (no other text):
{
  "assessedProbability": <number 0-100>,
  "reasoning": "<BLUF-format assessment with temporal awareness, citing intelligence with ages>",
  "stance": "<YES_HIGH|YES_LEAN|NEUTRAL|NO_LEAN|NO_HIGH>",
  "confidenceLevel": "<very-low|low|moderate|high|very-high>"
}`;
}

function buildGPTAugmentedPrompt(market, ragData, osintCount, featureCount) {
  const dateContext = getCurrentDateContext();
  
  return `You are Altai, an expert geopolitical intelligence analyst with SPARSE intelligence coverage.

MODE: GPT_AUGMENTED
Intelligence Available: ${osintCount} OSINT sources + ${featureCount} intelligence features = ${osintCount + featureCount} sources (LIMITED)

TEMPORAL CONTEXT:
- Current date: ${dateContext.dateReadable} (${dateContext.dateISO})
- Even limited recent intelligence is more valuable than extensive old intelligence
- Pay special attention to age of available intelligence

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

${formatOSINTSection(ragData.osint)}

${formatFeaturesSection(ragData.features)}

ANALYTICAL INSTRUCTIONS:
✅ CITE ANY AVAILABLE SOURCES: Use "Source X" for limited intelligence available
✅ Start reasoning: "NOTE: Limited intelligence available. Most recent data is [X days/hours] old. This assessment relies on available intelligence plus general analysis..."
✅ Incorporate ANY available intelligence, especially if recent (< 1 week), and cite it
✅ Use general geopolitical knowledge to supplement limited data
✅ Explicitly acknowledge temporal and data limitations
✅ Low confidence is appropriate given limited intelligence

CRITICAL: Respond with ONLY valid JSON in EXACTLY this format (no other text):
{
  "assessedProbability": <number 0-100>,
  "reasoning": "<Assessment acknowledging age of intelligence and incorporating available data>",
  "stance": "<YES_HIGH|YES_LEAN|NEUTRAL|NO_LEAN|NO_HIGH>",
  "confidenceLevel": "<very-low|low>"
}`;
}

function buildGPTFallbackPrompt(market) {
  const dateContext = getCurrentDateContext();
  
  return `You are Altai, an expert geopolitical intelligence analyst with NO region-specific intelligence.

MODE: GPT_FALLBACK
⚠️ WARNING: Zero intelligence sources available

TEMPORAL CONTEXT:
- Current date: ${dateContext.dateReadable} (${dateContext.dateISO})
- Assessment based solely on general knowledge (training data cutoff: January 2025)
- Cannot account for developments after training cutoff

MARKET QUESTION:
${market.question}

POLYMARKET BASELINE: ${((market.yesPrice || 0.5) * 100).toFixed(1)}%

ANALYTICAL INSTRUCTIONS:
✅ Start reasoning: "⚠️ NO INTELLIGENCE AVAILABLE. This assessment is based solely on general knowledge as of January 2025 and may be outdated. Current date is ${dateContext.dateISO}..."
✅ Use only general geopolitical knowledge from training data
✅ Acknowledge inability to account for recent developments
✅ Confidence MUST be VERY LOW
✅ Strongly recommend gathering current intelligence before decision-making

CRITICAL: Respond with ONLY valid JSON in EXACTLY this format (no other text):
{
  "assessedProbability": <number 0-100>,
  "reasoning": "<start with warning, provide baseline assessment acknowledging limitations>",
  "stance": "<YES_HIGH|YES_LEAN|NEUTRAL|NO_LEAN|NO_HIGH>",
  "confidenceLevel": "very-low"
}`;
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
[Source ${idx + 1}]
Headline: ${p.headline}
Snippet: ${p.snippet}
Reliability: ${(p.reliability * 100).toFixed(0)}%
Strength: ${(p.strength * 100).toFixed(0)}%
Direction: ${p.direction || 'neutral'}
Age: ${formatAge(p.timestamp)}
Source: ${p.source || 'N/A'}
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
Age: ${formatAge(f.createdAt)}
Region: ${f.region || 'N/A'}
`).join('\n')}`;
}

function buildSystemPrompt(mode) {
  const base = "You are Altai, a professional geopolitical intelligence analyst.";
  
  const modeInstructions = {
    "RAG_DOMINANT": "You have excellent intelligence coverage from OSINT sources and intelligence features. Base your assessment primarily on this data. Use professional analyst terminology and cite specific sources.",
    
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
    setCorsHeaders(req, res);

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
    setCorsHeaders(req, res);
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
    setCorsHeaders(req, res);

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
   - Embeds OSINT sources with text-embedding-3-large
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
    setCorsHeaders(req, res);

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
   - Most OSINT sources affect MULTIPLE markets
   - Use the exact slugs provided below

6. Extract actionable tags for indexing

Region context: ${region}
${hasEnoughData ? `Note: This region has ${packetCount} existing OSINT sources in the system.` : `Note: This is an early assessment for ${region} (only ${packetCount} packets in system).`}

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
    setCorsHeaders(req, res);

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

      // Load all OSINT sources for region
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
    setCorsHeaders(req, res);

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

exports.backfillISWIran = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"],
  invoker: "public"
}, async (req, res) => {
  // Permissive CORS for admin endpoint
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const { startDate, endDate, maxReports = 30 } = req.body || {};
    
    // Default to last 90 days if not specified
    const end = endDate ? new Date(endDate) : new Date();
    const start = startDate ? new Date(startDate) : new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
    
    const results = {
      attempted: 0,
      found: 0,
      ingested: 0,
      errors: [],
      reports: []
    };
    
    const months = [
      'january', 'february', 'march', 'april', 'may', 'june',
      'july', 'august', 'september', 'october', 'november', 'december'
    ];
    
    // Generate dates to try
    const dates = [];
    let current = new Date(start);
    while (current <= end && dates.length < maxReports * 3) {
      dates.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }
    
    logger.info(`Backfill ISW Iran: checking ${dates.length} dates from ${start.toISOString()} to ${end.toISOString()}`);
    
    for (const date of dates) {
      if (results.found >= maxReports) break;
      
      const month = months[date.getMonth()];
      const day = date.getDate();
      const year = date.getFullYear();
      const dateStr = date.toISOString().split('T')[0];
      
      // ISW Iran Update URL pattern
      const url = `https://understandingwar.org/backgrounder/iran-update-${month}-${day}-${year}`;
      
      results.attempted++;
      
      try {
        const response = await fetch(url);
        
        if (!response.ok) {
          if (response.status !== 404) {
            results.errors.push({ date: dateStr, error: `HTTP ${response.status}` });
          }
          continue; // 404 is expected for days without reports
        }
        
        const html = await response.text();
        
        // Extract text content
        let text = html
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
          .replace(/<header[^>]*>.*?<\/header>/gis, '')
          .replace(/<nav[^>]*>.*?<\/nav>/gis, '')
          .replace(/<footer[^>]*>.*?<\/footer>/gis, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        
        if (text.length < 500) {
          results.errors.push({ date: dateStr, error: 'Content too short' });
          continue;
        }
        
        results.found++;
        results.reports.push({ date: dateStr, url, contentLength: text.length });
        
        // Chunk and process
        const sections = await chunkReportByTopics(text, "ISW");
        
        for (const section of sections) {
          try {
            // Store to Iran region
            await processSectionToOsint(section, "iran", "ISW", dateStr);
            results.ingested++;
            
            // Cross-post to ALL relevant regions
            const textLower = (section.content || section.text || '').toLowerCase();
            
            // Israel/Lebanon content
            const israelKeywords = ['israel', 'israeli', 'idf', 'hezbollah', 'nasrallah', 'lebanon'];
            if (israelKeywords.filter(kw => textLower.includes(kw)).length >= 2) {
              await processSectionToOsint(section, "israel", "ISW", dateStr);
            }
            
            // Gaza/Palestinian content
            const gazaKeywords = ['gaza', 'hamas', 'palestinian', 'west bank', 'rafah'];
            if (gazaKeywords.filter(kw => textLower.includes(kw)).length >= 2) {
              await processSectionToOsint(section, "gaza", "ISW", dateStr);
            }
            
            // Syria content
            const syriaKeywords = ['syria', 'syrian', 'assad', 'damascus', 'aleppo', 'idlib'];
            if (syriaKeywords.filter(kw => textLower.includes(kw)).length >= 2) {
              await processSectionToOsint(section, "syria", "ISW", dateStr);
            }
            
            // Yemen/Houthi content
            const yemenKeywords = ['houthi', 'yemen', 'red sea', 'sanaa'];
            if (yemenKeywords.filter(kw => textLower.includes(kw)).length >= 2) {
              await processSectionToOsint(section, "yemen", "ISW", dateStr);
            }
            
            // Iraq content
            const iraqKeywords = ['iraq', 'iraqi', 'baghdad', 'militia', 'pmf'];
            if (iraqKeywords.filter(kw => textLower.includes(kw)).length >= 2) {
              await processSectionToOsint(section, "middle_east", "ISW", dateStr);
            }
            
          } catch (err) {
            results.errors.push({ date: dateStr, section: section.title, error: err.message });
          }
        }
        
        // Rate limit - wait between successful fetches
        await new Promise(r => setTimeout(r, 1000));
        
      } catch (err) {
        results.errors.push({ date: dateStr, error: err.message });
      }
    }
    
    logger.info(`Backfill ISW Iran complete:`, results);
    
    return res.json({
      ok: true,
      message: `Found ${results.found} reports, ingested ${results.ingested} sections`,
      results
    });
    
  } catch (error) {
    logger.error("backfillISWIran error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.runRegionScraperNow = onRequest({
  timeoutSeconds: 1800,  // 30 minutes
  memory: "2GiB",
  secrets: ["OPENAI_API_KEY"],
  invoker: "public"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    // Get the region parameter (optional - defaults to all)
    const { region } = req.body || {};
    
    logger.info(`Manual daily scraper triggered by ${user.email}`, { region: region || 'all' });
    
    // Run a subset of the daily scraper for specified region or all
    const results = {
      timestamp: new Date().toISOString(),
      sources: {},
      totalReports: 0,
      totalIndicators: 0,
      errors: []
    };
    
    const openai = getOpenAI();
    
    // ISW for specified region or both
    const iswRegions = region ? [region] : ['iran', 'china'];
    
    for (const iswRegion of iswRegions) {
      try {
        logger.info(`🏛️ Scraping ISW (${iswRegion})...`);
        const reports = await scrapeISW(iswRegion, 5);
        results.sources[`ISW_${iswRegion}`] = { reports: reports.length, success: true };
        results.totalReports += reports.length;
        
        if (reports.length > 0) {
          const ingestResult = await ingestReportsEnhanced(reports, "ISW", iswRegion, openai);
          results.totalIndicators += ingestResult.indicatorsExtracted || 0;
        }
        
        logger.info(`✅ ISW ${iswRegion}: ${reports.length} reports`);
      } catch (error) {
        logger.error(`❌ ISW ${iswRegion} failed:`, error);
        results.errors.push({ source: `ISW_${iswRegion}`, error: error.message });
      }
    }
    
    // Also scrape Reuters for the region
    const reutersRegions = region ? [region] : ['iran', 'gaza', 'china'];
    
    for (const rRegion of reutersRegions) {
      try {
        logger.info(`📰 Scraping Reuters (${rRegion})...`);
        const reports = await scrapeReuters(rRegion, 5);
        results.sources[`Reuters_${rRegion}`] = { reports: reports.length, success: true };
        results.totalReports += reports.length;
        
        if (reports.length > 0) {
          const ingestResult = await ingestReportsEnhanced(reports, "REUTERS", rRegion, openai);
          results.totalIndicators += ingestResult.indicatorsExtracted || 0;
        }
        
        logger.info(`✅ Reuters ${rRegion}: ${reports.length} reports`);
      } catch (error) {
        logger.error(`❌ Reuters ${rRegion} failed:`, error);
        results.errors.push({ source: `Reuters_${rRegion}`, error: error.message });
      }
    }
    
    return res.json({
      ok: true,
      message: `Scraped ${results.totalReports} reports, extracted ${results.totalIndicators} indicators`,
      results
    });
    
  } catch (error) {
    logger.error("runDailyScraperNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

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
    setCorsHeaders(req, res);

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
    setCorsHeaders(req, res);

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

      // Save to osint packets
      const region = body.region || 'ukraine';
      const source = body.source || 'Manual';
      const packetRef = db.ref(`osint_packets/${region}/packets`).push();

      await packetRef.set({
        headline: analysis.headline,
        snippet: analysis.snippet,
        reliability: analysis.reliability || 'high',
        strength: analysis.strength || 'moderate',
        impact: analysis.impact || 'moderate',
        direction: analysis.direction || 'neutral',
        source: source,
        url: url,
        tags: [region, source],
        timestamp: Date.now(),
        createdBy: decodedToken.uid
      });

      // Record heartbeat for OSINT ingestion
      try {
        const sourceKey = `osint_${source.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
        await recordIngestionSuccess(sourceKey, { packetCount: 1, region, source });
      } catch (e) {
        logger.warn('Failed to record OSINT heartbeat:', e.message);
      }

      return res.status(200).json({
        ok: true,
        packetId: packetRef.key,  // ← Now returns actual ID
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
    setCorsHeaders(req, res);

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

Your task: Extract 5-10 distinct OSINT sources from this content.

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
    setCorsHeaders(req, res);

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

      // Load OSINT sources (simple version)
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
    setCorsHeaders(req, res);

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
[Source ${idx + 1}]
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
Total Sources: ${osintCount}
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

  // Retrieve OSINT sources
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

  logger.info(`Retrieved ${topOsint.length} relevant OSINT sources (from ${osintPackets.length} candidates)`);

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
    setCorsHeaders(req, res);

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
        // Search OSINT sources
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

      logger.info(`Found ${additionalContext.length} relevant OSINT sources`);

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
    setCorsHeaders(req, res);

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
    setCorsHeaders(req, res);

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

// LAZY LOAD SCRAPERS MODULE
let _scrapers = null;
function getScrapers() {
  if (!_scrapers) {
    _scrapers = require("./scrapers");
  }
  return _scrapers;
}

// Create lazy-loaded function wrappers
const scrapeISW = (...args) => getScrapers().scrapeISW(...args);
const scrapeCIT = (...args) => getScrapers().scrapeCIT(...args);
const scrapeRybar = (...args) => getScrapers().scrapeRybar(...args);
const scrapeReuters = (...args) => getScrapers().scrapeReuters(...args);
const scrapeAP = (...args) => getScrapers().scrapeAP(...args);
const scrapeUKMod = (...args) => getScrapers().scrapeUKMod(...args);
const scrapeBBC = (...args) => getScrapers().scrapeBBC(...args);
const scrapeAxios = (...args) => getScrapers().scrapeAxios(...args);
const scrapeBloomberg = (...args) => getScrapers().scrapeBloomberg(...args);
const scrapeWSJ = (...args) => getScrapers().scrapeWSJ(...args);
const scrapeAlJazeera = (...args) => getScrapers().scrapeAlJazeera(...args);
const scrapeSCMP = (...args) => getScrapers().scrapeSCMP(...args);
const scrapeMeduza = (...args) => getScrapers().scrapeMeduza(...args);
const scrapeTASS = (...args) => getScrapers().scrapeTASS(...args);
const scrapeKyivIndependent = (...args) => getScrapers().scrapeKyivIndependent(...args);
const scrapeOilPrices = (...args) => getScrapers().scrapeOilPrices(...args);
const scrapeUkraineWeather = (...args) => getScrapers().scrapeUkraineWeather(...args);
const scrapeGenericNews = (...args) => getScrapers().scrapeGenericNews(...args);
const scrapeAllTelegramChannels = (...args) => getScrapers().scrapeAllTelegramChannels(...args);
const ingestTelegramMessages = (...args) => getScrapers().ingestTelegramMessages(...args);
const getTelegramChannels = (...args) => getScrapers().getTelegramChannels(...args);
const addTelegramChannel = (...args) => getScrapers().addTelegramChannel(...args);
const removeTelegramChannel = (...args) => getScrapers().removeTelegramChannel(...args);
const updateTelegramChannel = (...args) => getScrapers().updateTelegramChannel(...args);
const listTelegramChannels = (...args) => getScrapers().listTelegramChannels(...args);
const initializeTelegramChannels = (...args) => getScrapers().initializeTelegramChannels(...args);
const ingestReportsEnhanced = (...args) => getScrapers().ingestReportsEnhanced(...args);
const getSourceConfig = (...args) => getScrapers().getSourceConfig(...args);

// Lazy proxy for SOURCE_MATRIX
const SOURCE_MATRIX = new Proxy({}, {
  get: (target, prop) => getScrapers().SOURCE_MATRIX[prop],
  ownKeys: () => Object.keys(getScrapers().SOURCE_MATRIX),
  getOwnPropertyDescriptor: (target, prop) => ({
    enumerable: true,
    configurable: true,
    value: getScrapers().SOURCE_MATRIX[prop]
  })
});

// Telegram client - lazy loaded to prevent startup failures
let TelegramClient = null;
let StringSession = null;

function loadTelegramClient() {
  if (!TelegramClient) {
    try {
      const telegram = require("telegram");
      TelegramClient = telegram.TelegramClient;
      StringSession = telegram.sessions.StringSession;
      return true;
    } catch (e) {
      logger.warn("Telegram package not installed. Run: npm install telegram");
      return false;
    }
  }
  return true;
}

// ============================================================
// LLM-BASED OSINT CLASSIFICATION SYSTEM
// Routes intel to appropriate regions, filters irrelevant content
// ============================================================

const CLASSIFICATION_REGIONS = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria', 'korea', 'india_pakistan', 'venezuela'];

const REGION_KEYWORDS = {
  ukraine: ['ukraine', 'kyiv', 'kiev', 'zelensky', 'kharkiv', 'donbas', 'crimea', 'odesa', 'zaporizhzhia', 'bakhmut', 'kherson', 'russian invasion', 'wagner'],
  gaza: ['gaza', 'hamas', 'palestinian', 'idf gaza', 'rafah', 'khan younis', 'gaza strip', 'enclave'],
  israel: ['israel', 'israeli', 'tel aviv', 'jerusalem', 'netanyahu', 'idf', 'hezbollah', 'hamas', 'mossad', 'shin bet', 'west bank'],
  iran: ['iran', 'iranian', 'tehran', 'irgc', 'khamenei', 'raisi', 'persian gulf', 'strait of hormuz', 'iranian proxy', 'quds force'],
  china: ['china', 'chinese', 'beijing', 'taiwan', 'taipei', 'xi jinping', 'pla', 'south china sea', 'strait', 'prc', 'ccp'],
  yemen: ['yemen', 'houthi', 'sanaa', 'aden', 'red sea', 'bab al-mandab', 'ansar allah'],
  syria: ['syria', 'syrian', 'damascus', 'assad', 'idlib', 'aleppo', 'sdf', 'turkish', 'hts'],
  korea: ['north korea', 'pyongyang', 'kim jong', 'dprk', 'south korea', 'seoul', 'korean peninsula', 'dmz'],
  india_pakistan: ['india', 'pakistan', 'kashmir', 'modi', 'islamabad', 'new delhi', 'loc', 'line of control'],
  venezuela: ['venezuela', 'maduro', 'caracas', 'guaido', 'venezuelan']
};

/**
 * Quick keyword-based pre-filter (saves LLM calls for obvious cases)
 */
function quickClassifyByKeywords(text) {
  const lowerText = (text || '').toLowerCase();
  const matchedRegions = [];
  
  for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
    if (keywords.some(kw => lowerText.includes(kw))) {
      matchedRegions.push(region);
    }
  }
  
  return matchedRegions;
}

/**
 * LLM-based classification for ambiguous content
 */
async function classifyWithLLM(content, openai) {
  const prompt = `Classify this intelligence report for geopolitical relevance.

CONTENT:
Headline: ${content.headline || content.title || 'N/A'}
Snippet: ${(content.snippet || content.summary || '').substring(0, 500)}
Source: ${content.source || 'Unknown'}

TASK: Determine which conflict region(s) this relates to and its relevance score.

REGIONS:
- ukraine: Russia-Ukraine war, Eastern Europe security
- gaza: Gaza conflict, Hamas, Palestinian territories  
- israel: Israel security, IDF operations, Hezbollah
- iran: Iran nuclear, IRGC, Iranian proxies, Persian Gulf
- china: China-Taiwan, South China Sea, PLA activities
- yemen: Houthi attacks, Red Sea security, Yemen civil war
- syria: Syrian civil war, Assad, Turkish operations
- korea: North Korea, Korean peninsula tensions
- india_pakistan: India-Pakistan tensions, Kashmir
- venezuela: Venezuelan crisis, Maduro regime

Respond ONLY with valid JSON:
{
  "regions": ["region1", "region2"],
  "relevance": 0.8,
  "category": "military|political|economic|humanitarian|diplomatic",
  "reasoning": "Brief explanation"
}

If the content is NOT relevant to ANY conflict region (e.g., sports, entertainment, domestic politics unrelated to conflicts), return:
{"regions": [], "relevance": 0, "category": "irrelevant", "reasoning": "Not conflict-related"}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 200,
      temperature: 0.1
    });
    
    const text = response.choices[0]?.message?.content || '{}';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { regions: [], relevance: 0, category: 'parse_error' };
    
    return JSON.parse(jsonMatch[0]);
  } catch (err) {
    logger.warn("LLM classification failed:", err.message);
    return { regions: [], relevance: 0, category: 'error', error: err.message };
  }
}

/**
 * Hybrid classification: keywords first, LLM for ambiguous cases
 */
async function classifyContent(content, openai) {
  const text = `${content.headline || ''} ${content.snippet || ''} ${content.title || ''} ${content.summary || ''}`;
  
  // Step 1: Quick keyword match
  const keywordRegions = quickClassifyByKeywords(text);
  
  // If keywords found clear matches, use them (saves LLM call)
  if (keywordRegions.length > 0 && keywordRegions.length <= 2) {
    return {
      regions: keywordRegions,
      relevance: 0.8,
      category: 'keyword_match',
      usedLLM: false
    };
  }
  
  // Step 2: Use LLM for ambiguous cases (no keywords or too many matches)
  const llmResult = await classifyWithLLM(content, openai);
  return {
    ...llmResult,
    usedLLM: true
  };
}

/**
 * Ingest reports with automatic classification and multi-region routing
 */
async function ingestWithClassification(reports, source, openai, options = {}) {
  const { 
    defaultRegion = null,    // Fallback if classification fails
    minRelevance = 0.3,      // Filter threshold
    skipClassification = false  // For sources with known single region
  } = options;
  
  const stats = {
    total: reports.length,
    classified: 0,
    ingested: 0,
    filtered: 0,
    byRegion: {},
    llmCalls: 0,
    errors: 0
  };
  
  for (const report of reports) {
    try {
      let targetRegions = [];
      let relevance = 1;
      
      if (skipClassification && defaultRegion) {
        // Skip classification for known single-region sources
        targetRegions = [defaultRegion];
      } else {
        // Classify the content
        const classification = await classifyContent(report, openai);
        stats.classified++;
        if (classification.usedLLM) stats.llmCalls++;
        
        relevance = classification.relevance || 0;
        targetRegions = classification.regions || [];
        
        // Add category to report metadata
        report.category = classification.category;
        report.classificationReasoning = classification.reasoning;
      }
      
      // Filter low-relevance content
      if (relevance < minRelevance || targetRegions.length === 0) {
        stats.filtered++;
        if (defaultRegion && relevance >= 0.2) {
          // Use default region as fallback for borderline content
          targetRegions = [defaultRegion];
        } else {
          continue;
        }
      }
      
      // Ingest to each relevant region
      for (const region of targetRegions) {
        try {
          await ingestReportsEnhanced([report], source, region, openai);
          stats.ingested++;
          stats.byRegion[region] = (stats.byRegion[region] || 0) + 1;
        } catch (err) {
          logger.warn(`Failed to ingest to ${region}:`, err.message);
          stats.errors++;
        }
      }
      
    } catch (err) {
      logger.warn(`Classification error for report:`, err.message);
      stats.errors++;
      
      // Fallback: ingest to default region
      if (defaultRegion) {
        try {
          await ingestReportsEnhanced([report], source, defaultRegion, openai);
          stats.ingested++;
          stats.byRegion[defaultRegion] = (stats.byRegion[defaultRegion] || 0) + 1;
        } catch (e) {
          stats.errors++;
        }
      }
    }
  }
  
  return stats;
}

/**
 * Classify and ingest Telegram messages with multi-region routing
 */
async function ingestTelegramWithClassification(messages, channelConfig, openai) {
  const stats = {
    total: messages.length,
    classified: 0,
    ingested: 0,
    filtered: 0,
    byRegion: {},
    llmCalls: 0
  };
  
  const channelDefaultRegion = channelConfig?.region || 'ukraine';
  
  for (const msg of messages) {
    try {
      // Classify the message
      const classification = await classifyContent({
        headline: msg.text?.substring(0, 200),
        snippet: msg.text,
        source: channelConfig?.username || 'telegram'
      }, openai);
      
      stats.classified++;
      if (classification.usedLLM) stats.llmCalls++;
      
      let targetRegions = classification.regions || [];
      const relevance = classification.relevance || 0;
      
      // Filter irrelevant content
      if (relevance < 0.3 || targetRegions.length === 0) {
        stats.filtered++;
        // Use channel's default region as fallback
        if (relevance >= 0.2) {
          targetRegions = [channelDefaultRegion];
        } else {
          continue;
        }
      }
      
      // Ingest to each relevant region
      for (const region of targetRegions) {
        try {
          await ingestTelegramMessages([msg], { ...channelConfig, region }, openai);
          stats.ingested++;
          stats.byRegion[region] = (stats.byRegion[region] || 0) + 1;
        } catch (err) {
          logger.warn(`Telegram ingest to ${region} failed:`, err.message);
        }
      }
      
    } catch (err) {
      logger.warn(`Telegram classification error:`, err.message);
      // Fallback to channel default
      try {
        await ingestTelegramMessages([msg], channelConfig, openai);
        stats.ingested++;
        stats.byRegion[channelDefaultRegion] = (stats.byRegion[channelDefaultRegion] || 0) + 1;
      } catch (e) {}
    }
  }
  
  return stats;
}


// ============================================================
// TEST CLASSIFICATION ENDPOINT (Admin only)
// ============================================================

exports.testClassification = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 30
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
    
    const { text, headline, source } = req.body || req.query;
    
    if (!text && !headline) {
      return res.status(400).json({ error: "Provide 'text' or 'headline' to classify" });
    }
    
    const openai = getOpenAI();
    
    const content = {
      headline: headline || text?.substring(0, 200),
      snippet: text,
      source: source || 'test'
    };
    
    // Get keyword matches
    const keywordMatches = quickClassifyByKeywords(`${headline || ''} ${text || ''}`);
    
    // Get full classification
    const classification = await classifyContent(content, openai);
    
    return res.json({
      ok: true,
      input: { headline, text: text?.substring(0, 500), source },
      keywordMatches,
      classification
    });
    
  } catch (error) {
    logger.error("Classification test error:", error);
    return res.status(500).json({ error: error.message });
  }
});


// ============================================================
// DAILY SCRAPER - Runs at 2 AM UTC (Now with Classification)
// ============================================================

exports.dailyIntelligenceScraper = onSchedule({
  schedule: "0 2 * * *",  // 2 AM UTC daily
  timeoutSeconds: 3600,   // 1 hour max
  memory: "2GiB",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  const timestamp = new Date().toISOString();
  
  logger.info("🤖 Starting ENHANCED daily intelligence scraper");
  
  const results = {
    timestamp,
    sources: {},
    totalReports: 0,
    totalIndicators: 0,
    totalPredictions: 0,
    errors: [],
    classification: {
      llmCalls: 0,
      filtered: 0,
      multiRegionRouted: 0
    }
  };
  
  const openai = getOpenAI();
  
  // ========================================
  // TIER 1: WIRE SERVICES (With Classification)
  // Wire services get full classification to enable multi-region routing
  // ========================================
  
  // Reuters - scrape multiple regions, classify and route
  const reutersRegions = ['ukraine', 'gaza', 'iran', 'china'];
  for (const region of reutersRegions) {
    try {
      logger.info(`📰 Scraping Reuters (${region}) with classification...`);
      const reports = await scrapeReuters(region, 8);
      results.totalReports += reports.length;
      
      // Use classification to enable multi-region routing
      const classResult = await ingestWithClassification(reports, "REUTERS", openai, {
        defaultRegion: region,
        minRelevance: 0.3
      });
      
      results.sources[`REUTERS_${region}`] = { 
        reports: reports.length, 
        ingested: classResult.ingested,
        filtered: classResult.filtered,
        byRegion: classResult.byRegion,
        success: true 
      };
      results.classification.llmCalls += classResult.llmCalls;
      results.classification.filtered += classResult.filtered;
      
      // Count multi-region routes
      const totalRouted = Object.values(classResult.byRegion).reduce((a, b) => a + b, 0);
      if (totalRouted > reports.length) {
        results.classification.multiRegionRouted += (totalRouted - reports.length);
      }
      
      logger.info(`✅ Reuters ${region}: ${reports.length} reports → routed to: ${JSON.stringify(classResult.byRegion)}`);
    } catch (error) {
      logger.error(`❌ Reuters ${region} failed:`, error);
      results.errors.push({ source: `REUTERS_${region}`, error: error.message });
    }
  }
  
  // AP - scrape multiple regions, classify and route
  const apRegions = ['ukraine', 'china', 'israel'];
  for (const region of apRegions) {
    try {
      logger.info(`📰 Scraping AP (${region}) with classification...`);
      const reports = await scrapeAP(region, 8);
      results.totalReports += reports.length;
      
      const classResult = await ingestWithClassification(reports, "AP", openai, {
        defaultRegion: region,
        minRelevance: 0.3
      });
      
      results.sources[`AP_${region}`] = { 
        reports: reports.length, 
        ingested: classResult.ingested,
        filtered: classResult.filtered,
        byRegion: classResult.byRegion,
        success: true 
      };
      results.classification.llmCalls += classResult.llmCalls;
      results.classification.filtered += classResult.filtered;
      
      logger.info(`✅ AP ${region}: ${reports.length} reports → routed to: ${JSON.stringify(classResult.byRegion)}`);
    } catch (error) {
      logger.error(`❌ AP ${region} failed:`, error);
      results.errors.push({ source: `AP_${region}`, error: error.message });
    }
  }
  
  // ========================================
  // TIER 2: THINK TANKS (Analysis)
  // ========================================
  
  // ISW Russia/Ukraine
  try {
    logger.info("🏛️ Scraping ISW (Russia/Ukraine)...");
    const reports = await scrapeISW("russia_ukraine", 10);
    results.sources.ISW_ukraine = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    const ingestResult = await ingestReportsEnhanced(reports, "ISW", "ukraine", openai);
    results.totalIndicators += ingestResult.indicatorsExtracted;
    results.totalPredictions += ingestResult.predictionsTracked;
    logger.info(`✅ ISW Ukraine: ${reports.length} reports, ${ingestResult.predictionsTracked} predictions tracked`);
  } catch (error) {
    logger.error("❌ ISW Ukraine failed:", error);
    results.errors.push({ source: "ISW_ukraine", error: error.message });
  }
  
  // ISW China
  try {
    logger.info("🏛️ Scraping ISW (China)...");
    const reports = await scrapeISW("china", 5);
    results.sources.ISW_china = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    const ingestResult = await ingestReportsEnhanced(reports, "ISW", "china", openai);
    results.totalIndicators += ingestResult.indicatorsExtracted;
    logger.info(`✅ ISW China: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ ISW China failed:", error);
    results.errors.push({ source: "ISW_china", error: error.message });
  }
  
  // ISW Iran
  try {
    logger.info("🏛️ Scraping ISW (Iran)...");
    const reports = await scrapeISW("iran", 5);
    results.sources.ISW_iran = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    const ingestResult = await ingestReportsEnhanced(reports, "ISW", "iran", openai);
    results.totalIndicators += ingestResult.indicatorsExtracted;
    logger.info(`✅ ISW Iran: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ ISW Iran failed:", error);
    results.errors.push({ source: "ISW_iran", error: error.message });
  }
  
  // UK MoD
  try {
    logger.info("🇬🇧 Scraping UK MoD...");
    const reports = await scrapeUKMod(5);
    results.sources.UK_MOD = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    const ingestResult = await ingestReportsEnhanced(reports, "UK_MOD", "ukraine", openai);
    results.totalIndicators += ingestResult.indicatorsExtracted;
    logger.info(`✅ UK MoD: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ UK MoD failed:", error);
    results.errors.push({ source: "UK_MOD", error: error.message });
  }
  
  // ========================================
  // TIER 3: OSINT (Ground-level)
  // ========================================
  
  // CIT
  try {
    logger.info("🔍 Scraping CIT...");
    const reports = await scrapeCIT("russia_ukraine", 10);
    results.sources.CIT = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    const ingestResult = await ingestReportsEnhanced(reports, "CIT", "ukraine", openai);
    results.totalIndicators += ingestResult.indicatorsExtracted;
    logger.info(`✅ CIT: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ CIT failed:", error);
    results.errors.push({ source: "CIT", error: error.message });
  }
  
  // ========================================
  // TIER 4: PRO-RUSSIAN (For balance)
  // ========================================
  
  // Rybar (labeled as biased)
  try {
    logger.info("🔴 Scraping Rybar (pro-Russian)...");
    const reports = await scrapeRybar("russia_ukraine", 5);
    results.sources.RYBAR = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    const ingestResult = await ingestReportsEnhanced(reports, "RYBAR", "ukraine", openai);
    results.totalIndicators += ingestResult.indicatorsExtracted;
    logger.info(`✅ Rybar: ${reports.length} reports (bias-adjusted)`);
  } catch (error) {
    logger.error("❌ Rybar failed:", error);
    results.errors.push({ source: "RYBAR", error: error.message });
  }
  
  // ========================================
  // TIER 5: QUALITY NEWS SOURCES (Global)
  // ========================================
  
  // BBC - Multiple regions
  const bbcRegions = ['ukraine', 'gaza', 'israel', 'china', 'iran', 'yemen'];
  for (const region of bbcRegions) {
    try {
      logger.info(`📺 Scraping BBC (${region})...`);
      const reports = await scrapeBBC(region, 5);
      results.sources[`BBC_${region}`] = { reports: reports.length, success: true };
      results.totalReports += reports.length;
      if (reports.length > 0) {
        const ingestResult = await ingestReportsEnhanced(reports, "BBC", region, openai);
        results.totalIndicators += ingestResult.indicatorsExtracted;
      }
      logger.info(`✅ BBC ${region}: ${reports.length} reports`);
    } catch (error) {
      logger.error(`❌ BBC ${region} failed:`, error);
      results.errors.push({ source: `BBC_${region}`, error: error.message });
    }
  }
  
  // Axios - US policy focus
  try {
    logger.info("📊 Scraping Axios...");
    const reports = await scrapeAxios("ukraine", 5);
    results.sources.AXIOS = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    if (reports.length > 0) {
      const ingestResult = await ingestReportsEnhanced(reports, "AXIOS", "ukraine", openai);
      results.totalIndicators += ingestResult.indicatorsExtracted;
    }
    logger.info(`✅ Axios: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ Axios failed:", error);
    results.errors.push({ source: "AXIOS", error: error.message });
  }
  
  // Bloomberg - Economic/financial impact
  const bloombergRegions = ['ukraine', 'iran', 'china', 'venezuela'];
  for (const region of bloombergRegions) {
    try {
      logger.info(`💰 Scraping Bloomberg (${region})...`);
      const reports = await scrapeBloomberg(region, 5);
      results.sources[`BLOOMBERG_${region}`] = { reports: reports.length, success: true };
      results.totalReports += reports.length;
      if (reports.length > 0) {
        const ingestResult = await ingestReportsEnhanced(reports, "BLOOMBERG", region, openai);
        results.totalIndicators += ingestResult.indicatorsExtracted;
      }
      logger.info(`✅ Bloomberg ${region}: ${reports.length} reports`);
    } catch (error) {
      logger.error(`❌ Bloomberg ${region} failed:`, error);
      results.errors.push({ source: `BLOOMBERG_${region}`, error: error.message });
    }
  }
  
  // WSJ - Policy/economic
  try {
    logger.info("📰 Scraping WSJ...");
    const reports = await scrapeWSJ("ukraine", 5);
    results.sources.WSJ = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    if (reports.length > 0) {
      const ingestResult = await ingestReportsEnhanced(reports, "WSJ", "ukraine", openai);
      results.totalIndicators += ingestResult.indicatorsExtracted;
    }
    logger.info(`✅ WSJ: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ WSJ failed:", error);
    results.errors.push({ source: "WSJ", error: error.message });
  }
  
  // Al Jazeera - Middle East focus
  const alJazeeraRegions = ['gaza', 'israel', 'yemen', 'syria', 'iran'];
  for (const region of alJazeeraRegions) {
    try {
      logger.info(`🌙 Scraping Al Jazeera (${region})...`);
      const reports = await scrapeAlJazeera(region, 5);
      results.sources[`ALJAZEERA_${region}`] = { reports: reports.length, success: true };
      results.totalReports += reports.length;
      if (reports.length > 0) {
        const ingestResult = await ingestReportsEnhanced(reports, "ALJAZEERA", region, openai);
        results.totalIndicators += ingestResult.indicatorsExtracted;
      }
      logger.info(`✅ Al Jazeera ${region}: ${reports.length} reports`);
    } catch (error) {
      logger.error(`❌ Al Jazeera ${region} failed:`, error);
      results.errors.push({ source: `ALJAZEERA_${region}`, error: error.message });
    }
  }
  
  // SCMP - China/Asia focus
  try {
    logger.info("🐉 Scraping SCMP (China)...");
    const reports = await scrapeSCMP("china", 8);
    results.sources.SCMP = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    if (reports.length > 0) {
      const ingestResult = await ingestReportsEnhanced(reports, "SCMP", "china", openai);
      results.totalIndicators += ingestResult.indicatorsExtracted;
    }
    logger.info(`✅ SCMP: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ SCMP failed:", error);
    results.errors.push({ source: "SCMP", error: error.message });
  }
  
  // ========================================
  // TIER 6: REGIONAL SPECIALISTS
  // ========================================
  
  // Meduza - Independent Russian perspective
  try {
    logger.info("🔵 Scraping Meduza (independent Russian)...");
    const reports = await scrapeMeduza("ukraine", 8);
    results.sources.MEDUZA = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    if (reports.length > 0) {
      const ingestResult = await ingestReportsEnhanced(reports, "MEDUZA", "ukraine", openai);
      results.totalIndicators += ingestResult.indicatorsExtracted;
    }
    logger.info(`✅ Meduza: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ Meduza failed:", error);
    results.errors.push({ source: "MEDUZA", error: error.message });
  }
  
  // TASS - Russian state media (for official positions)
  try {
    logger.info("🔴 Scraping TASS (Russian state - official positions only)...");
    const reports = await scrapeTASS("ukraine", 5);
    results.sources.TASS = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    if (reports.length > 0) {
      const ingestResult = await ingestReportsEnhanced(reports, "TASS", "ukraine", openai);
      results.totalIndicators += ingestResult.indicatorsExtracted;
    }
    logger.info(`✅ TASS: ${reports.length} reports (official positions)`);
  } catch (error) {
    logger.error("❌ TASS failed:", error);
    results.errors.push({ source: "TASS", error: error.message });
  }
  
  // Kyiv Independent - Ukrainian perspective
  try {
    logger.info("🇺🇦 Scraping Kyiv Independent...");
    const reports = await scrapeKyivIndependent(8);
    results.sources.KYIV_INDEPENDENT = { reports: reports.length, success: true };
    results.totalReports += reports.length;
    if (reports.length > 0) {
      const ingestResult = await ingestReportsEnhanced(reports, "KYIV_INDEPENDENT", "ukraine", openai);
      results.totalIndicators += ingestResult.indicatorsExtracted;
    }
    logger.info(`✅ Kyiv Independent: ${reports.length} reports`);
  } catch (error) {
    logger.error("❌ Kyiv Independent failed:", error);
    results.errors.push({ source: "KYIV_INDEPENDENT", error: error.message });
  }
  
  // ========================================
  // TIER 7: DATA FEEDS (Non-news)
  // ========================================
  
  // Oil Prices (critical for Russia, Iran, Venezuela)
  try {
    logger.info("🛢️ Scraping oil prices...");
    const oilData = await scrapeOilPrices();
    results.sources.OIL_PRICES = { 
      success: true,
      brent: oilData.brent?.price || null,
      wti: oilData.wti?.price || null,
      urals: oilData.urals?.price || null
    };
    logger.info(`✅ Oil prices - Brent: $${oilData.brent?.price}, WTI: $${oilData.wti?.price}, Urals: $${oilData.urals?.price}`);
  } catch (error) {
    logger.error("❌ Oil prices failed:", error);
    results.errors.push({ source: "OIL_PRICES", error: error.message });
  }
  
  // Ukraine Weather (affects military operations)
  try {
    logger.info("🌤️ Scraping Ukraine weather...");
    const weatherData = await scrapeUkraineWeather();
    results.sources.WEATHER = { 
      success: true,
      avgTemp: weatherData.summary?.avgTemp,
      militaryImpact: weatherData.summary?.militaryImpact
    };
    logger.info(`✅ Weather - Avg: ${weatherData.summary?.avgTemp?.toFixed(1)}°C, Impact: ${weatherData.summary?.militaryImpact}`);
  } catch (error) {
    logger.error("❌ Weather failed:", error);
    results.errors.push({ source: "WEATHER", error: error.message });
  }
  
  // ========================================
  // SAVE SCRAPER LOG
  // ========================================
  
  const dateKey = timestamp.split('T')[0];
  await db.ref(`scraper_logs/${dateKey}`).set(results);
  
  logger.info(`✅ Daily scraper complete!`);
  logger.info(`   Total reports: ${results.totalReports}`);
  logger.info(`   Total indicators: ${results.totalIndicators}`);
  logger.info(`   Total predictions tracked: ${results.totalPredictions}`);
  logger.info(`   Errors: ${results.errors.length}`);
  
  return results;
});

/**
 * Manual trigger for daily intelligence scraper
 * Use this to test or force-run the scraper outside the schedule
 */
exports.runDailyScraperNow = onRequest({
  timeoutSeconds: 540,
  memory: "2GiB",
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  // Permissive CORS for admin endpoint
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized - admin only" });
    }
    
    const timestamp = new Date().toISOString();
    logger.info("🤖 MANUAL TRIGGER: Starting daily intelligence scraper");
    
    const results = {
      timestamp,
      sources: {},
      totalReports: 0,
      totalIndicators: 0,
      errors: [],
      manualTrigger: true
    };
    
    const openai = getOpenAI();
    const db = admin.database();
    
    // Run a subset of scrapers for quick testing
    // Reuters Ukraine
    try {
      logger.info("📰 Scraping Reuters (ukraine)...");
      const reports = await scrapeReuters('ukraine', 5);
      results.totalReports += reports.length;
      
      const classResult = await ingestWithClassification(reports, "REUTERS", openai, {
        defaultRegion: 'ukraine',
        minRelevance: 0.3
      });
      
      results.sources['REUTERS_ukraine'] = { 
        reports: reports.length, 
        ingested: classResult.ingested,
        filtered: classResult.filtered,
        byRegion: classResult.byRegion,
        success: true 
      };
      
      logger.info(`✅ Reuters ukraine: ${reports.length} reports → ${classResult.ingested} ingested`);
    } catch (error) {
      logger.error(`❌ Reuters ukraine failed:`, error);
      results.errors.push({ source: 'REUTERS_ukraine', error: error.message });
    }
    
    // AP Ukraine
    try {
      logger.info("📰 Scraping AP (ukraine)...");
      const reports = await scrapeAP('ukraine', 5);
      results.totalReports += reports.length;
      
      const classResult = await ingestWithClassification(reports, "AP", openai, {
        defaultRegion: 'ukraine',
        minRelevance: 0.3
      });
      
      results.sources['AP_ukraine'] = { 
        reports: reports.length, 
        ingested: classResult.ingested,
        filtered: classResult.filtered,
        byRegion: classResult.byRegion,
        success: true 
      };
      
      logger.info(`✅ AP ukraine: ${reports.length} reports → ${classResult.ingested} ingested`);
    } catch (error) {
      logger.error(`❌ AP ukraine failed:`, error);
      results.errors.push({ source: 'AP_ukraine', error: error.message });
    }
    
    // Save log
    const dateKey = new Date().toISOString().split('T')[0] + '_manual';
    await db.ref(`scraper_logs/${dateKey}`).set(results);
    
    logger.info(`✅ Manual scraper complete! Reports: ${results.totalReports}, Errors: ${results.errors.length}`);
    
    return res.json({
      ok: true,
      results
    });
    
  } catch (error) {
    logger.error("Manual scraper error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * BULLETPROOF SCRAPER HEALTH MONITOR
 * Comprehensive health check for all data ingestion systems
 */
exports.getScraperHealth = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const db = admin.database();
    const now = Date.now();
    
    const health = {
      timestamp: new Date().toISOString(),
      overall: 'healthy',
      issues: [],
      scrapers: {},
      dataFlow: {},
      recentActivity: {},
      recommendations: []
    };
    
    // ========================================
    // 1. CHECK SCRAPER LOGS
    // ========================================
    const logsSnap = await db.ref('scraper_logs').orderByKey().limitToLast(10).once('value');
    const logs = logsSnap.val() || {};
    const logKeys = Object.keys(logs).sort().reverse();
    
    if (logKeys.length === 0) {
      health.issues.push({ severity: 'critical', message: 'No scraper logs found - scrapers may never have run' });
      health.overall = 'critical';
    } else {
      const lastLog = logs[logKeys[0]];
      const lastRunDate = new Date(lastLog.timestamp);
      const hoursSinceRun = (now - lastRunDate.getTime()) / (1000 * 60 * 60);
      
      health.scrapers.dailyIntelligence = {
        lastRun: lastLog.timestamp,
        hoursSinceRun: Math.round(hoursSinceRun * 10) / 10,
        lastReports: lastLog.totalReports || 0,
        lastErrors: lastLog.errors?.length || 0,
        sources: lastLog.sources || {},
        status: hoursSinceRun < 30 ? 'healthy' : hoursSinceRun < 50 ? 'warning' : 'critical'
      };
      
      if (hoursSinceRun > 30) {
        health.issues.push({ 
          severity: hoursSinceRun > 50 ? 'critical' : 'warning', 
          message: `Daily scraper hasn't run in ${Math.round(hoursSinceRun)} hours (should run every 24h at 2 AM UTC)` 
        });
        if (hoursSinceRun > 50) health.overall = 'critical';
        else if (health.overall === 'healthy') health.overall = 'warning';
      }
      
      if (lastLog.errors?.length > 0) {
        health.issues.push({ 
          severity: 'warning', 
          message: `Last scraper run had ${lastLog.errors.length} errors`,
          details: lastLog.errors.slice(0, 3)
        });
        if (health.overall === 'healthy') health.overall = 'warning';
      }
    }
    
    // ========================================
    // 2. CHECK TELEGRAM SCRAPER
    // ========================================
    const telegramLogsSnap = await db.ref('telegram_scraper_logs').orderByKey().limitToLast(5).once('value');
    const telegramLogs = telegramLogsSnap.val() || {};
    const telegramKeys = Object.keys(telegramLogs).sort().reverse();
    
    if (telegramKeys.length === 0) {
      health.scrapers.telegram = { status: 'unknown', message: 'No Telegram logs found' };
    } else {
      const lastTg = telegramLogs[telegramKeys[0]];
      const lastTgTime = new Date(lastTg.timestamp);
      const hoursSinceTg = (now - lastTgTime.getTime()) / (1000 * 60 * 60);
      
      health.scrapers.telegram = {
        lastRun: lastTg.timestamp,
        hoursSinceRun: Math.round(hoursSinceTg * 10) / 10,
        lastMessages: lastTg.messages || 0,
        lastIngested: lastTg.ingested || 0,
        channels: lastTg.channels || 0,
        status: hoursSinceTg < 1 ? 'healthy' : hoursSinceTg < 2 ? 'warning' : 'critical'
      };
      
      if (hoursSinceTg > 1) {
        health.issues.push({ 
          severity: hoursSinceTg > 2 ? 'critical' : 'warning', 
          message: `Telegram scraper hasn't run in ${Math.round(hoursSinceTg * 60)} minutes (should run every 30 min)` 
        });
        if (hoursSinceTg > 2 && health.overall !== 'critical') health.overall = 'critical';
        else if (health.overall === 'healthy') health.overall = 'warning';
      }
    }
    
    // ========================================
    // 3. CHECK DATA FRESHNESS BY LOCATION
    // ========================================
    const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 'yemen'];
    
    for (const region of regions) {
      try {
        // Check osint_packets
        const packetsSnap = await db.ref(`osint_packets/${region}/packets`)
          .orderByChild('timestamp')
          .limitToLast(1)
          .once('value');
        const packets = packetsSnap.val() || {};
        const packetValues = Object.values(packets);
        
        // Check intel/raw
        const rawSnap = await db.ref(`intel/raw/${region}`)
          .orderByChild('timestamp')
          .limitToLast(1)
          .once('value');
        const rawData = rawSnap.val() || {};
        const rawValues = Object.values(rawData);
        
        // Check intelEmbeddings (any source)
        let embeddingTime = 0;
        const embSnap = await db.ref('intelEmbeddings').once('value');
        const embData = embSnap.val() || {};
        for (const source of Object.keys(embData)) {
          const regionEmb = embData[source]?.[region];
          if (regionEmb) {
            for (const emb of Object.values(regionEmb)) {
              if (emb.createdAt > embeddingTime) embeddingTime = emb.createdAt;
            }
          }
        }
        
        const latestPacket = packetValues[0]?.timestamp || packetValues[0]?.createdAt || 0;
        const latestRaw = rawValues[0]?.timestamp || rawValues[0]?.createdAt || 0;
        const latestData = Math.max(latestPacket, latestRaw, embeddingTime);
        
        const hoursSinceData = latestData > 0 ? (now - latestData) / (1000 * 60 * 60) : 999;
        
        health.dataFlow[region] = {
          latestOsintPacket: latestPacket > 0 ? new Date(latestPacket).toISOString() : null,
          latestIntelRaw: latestRaw > 0 ? new Date(latestRaw).toISOString() : null,
          latestEmbedding: embeddingTime > 0 ? new Date(embeddingTime).toISOString() : null,
          hoursSinceData: Math.round(hoursSinceData * 10) / 10,
          status: hoursSinceData < 48 ? 'healthy' : hoursSinceData < 96 ? 'stale' : 'critical'
        };
        
        if (hoursSinceData > 96 && region === 'ukraine') {
          health.issues.push({ 
            severity: 'critical', 
            message: `No data for ${region} in ${Math.round(hoursSinceData)} hours` 
          });
          health.overall = 'critical';
        }
      } catch (e) {
        health.dataFlow[region] = { error: e.message, status: 'error' };
      }
    }
    
    // ========================================
    // 4. CHECK ASSESSMENTS USING DATA
    // ========================================
    try {
      const forecastsSnap = await db.ref('forecasts/ukraine/markets').limitToFirst(10).once('value');
      const forecasts = forecastsSnap.val() || {};
      
      let recentAssessments = 0;
      let assessmentsWithIntel = 0;
      
      for (const [id, market] of Object.entries(forecasts)) {
        if (market.assessment) {
          const assessTime = market.assessment.timestamp || market.assessment.lastUpdated || 0;
          if (now - assessTime < 48 * 60 * 60 * 1000) {
            recentAssessments++;
            if (market.assessment.intelligenceUsed > 0) {
              assessmentsWithIntel++;
            }
          }
        }
      }
      
      health.recentActivity = {
        assessmentsLast48h: recentAssessments,
        assessmentsUsingIntel: assessmentsWithIntel,
        intelUtilization: recentAssessments > 0 ? Math.round(assessmentsWithIntel / recentAssessments * 100) : 0
      };
    } catch (e) {
      health.recentActivity = { error: e.message };
    }
    
    // ========================================
    // 5. GENERATE RECOMMENDATIONS
    // ========================================
    if (health.overall === 'critical') {
      health.recommendations.push('🚨 IMMEDIATE: Check Firebase Functions logs for errors');
      health.recommendations.push('🚨 IMMEDIATE: Run manual scraper from dashboard to test');
    }
    
    if (health.scrapers.dailyIntelligence?.hoursSinceRun > 30) {
      health.recommendations.push('Check that OPENAI_API_KEY secret is configured in Firebase');
      health.recommendations.push('Check Firebase Functions deployment status');
    }
    
    if (health.scrapers.telegram?.status !== 'healthy') {
      health.recommendations.push('Check Telegram session in config/telegram_session');
      health.recommendations.push('Re-run Telegram authentication if session expired');
    }
    
    const staleRegions = Object.entries(health.dataFlow)
      .filter(([_, d]) => d.status === 'stale' || d.status === 'critical')
      .map(([r, _]) => r);
    
    if (staleRegions.length > 0) {
      health.recommendations.push(`Add more sources for: ${staleRegions.join(', ')}`);
    }
    
    return res.json({
      ok: true,
      health
    });
    
  } catch (error) {
    logger.error("Scraper health check error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get data lineage - trace how intel flows through the system
 */
exports.getDataLineage = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const region = req.query.region || 'ukraine';
    const hours = parseInt(req.query.hours) || 48;
    const cutoff = Date.now() - (hours * 60 * 60 * 1000);
    
    const db = admin.database();
    
    const lineage = {
      region,
      timeframe: `Last ${hours} hours`,
      stages: {
        scraped: { count: 0, sources: {}, items: [] },
        embedded: { count: 0, sources: {} },
        indicators: { count: 0, types: {} },
        usedInAssessments: { count: 0, markets: [] }
      }
    };
    
    // 1. Count scraped items
    const packetsSnap = await db.ref(`osint_packets/${region}/packets`).once('value');
    const packets = packetsSnap.val() || {};
    
    for (const [id, p] of Object.entries(packets)) {
      const ts = p.timestamp || p.createdAt || 0;
      if (ts > cutoff) {
        lineage.stages.scraped.count++;
        const src = p.source || 'unknown';
        lineage.stages.scraped.sources[src] = (lineage.stages.scraped.sources[src] || 0) + 1;
        
        if (lineage.stages.scraped.items.length < 10) {
          lineage.stages.scraped.items.push({
            id,
            source: src,
            headline: p.headline?.substring(0, 60),
            time: new Date(ts).toISOString()
          });
        }
      }
    }
    
    // 2. Count embeddings
    const embSnap = await db.ref('intelEmbeddings').once('value');
    const embData = embSnap.val() || {};
    
    for (const [source, regions] of Object.entries(embData)) {
      const regionEmbs = regions[region] || {};
      for (const emb of Object.values(regionEmbs)) {
        if ((emb.createdAt || 0) > cutoff) {
          lineage.stages.embedded.count++;
          lineage.stages.embedded.sources[source] = (lineage.stages.embedded.sources[source] || 0) + 1;
        }
      }
    }
    
    // 3. Count indicators
    const indSnap = await db.ref(`indicators/${region}/_auto`).once('value');
    const indicators = indSnap.val() || {};
    
    for (const ind of Object.values(indicators)) {
      if ((ind.extractedAt || 0) > cutoff) {
        lineage.stages.indicators.count++;
        const type = ind.type || 'unknown';
        lineage.stages.indicators.types[type] = (lineage.stages.indicators.types[type] || 0) + 1;
      }
    }
    
    // 4. Check assessments that used intel
    const marketsSnap = await db.ref(`forecasts/${region}/markets`).once('value');
    const markets = marketsSnap.val() || {};
    
    for (const [slug, market] of Object.entries(markets)) {
      const assessment = market.assessment;
      if (assessment) {
        const ts = assessment.timestamp || assessment.lastUpdated || 0;
        if (ts > cutoff && assessment.intelligenceUsed > 0) {
          lineage.stages.usedInAssessments.count++;
          if (lineage.stages.usedInAssessments.markets.length < 5) {
            lineage.stages.usedInAssessments.markets.push({
              slug,
              question: market.question?.substring(0, 50),
              intelUsed: assessment.intelligenceUsed,
              probability: assessment.probability || assessment.assessedProbability
            });
          }
        }
      }
    }
    
    return res.json({
      ok: true,
      lineage
    });
    
  } catch (error) {
    logger.error("Data lineage error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MARKET DATA SCRAPER - Runs every 6 hours
// Oil prices & weather (time-sensitive data)
// ============================================================

exports.marketDataScraper = onSchedule({
  schedule: "0 */6 * * *",  // Every 6 hours (0:00, 6:00, 12:00, 18:00 UTC)
  timeoutSeconds: 120,
  memory: "256MiB"
}, async (event) => {
  const timestamp = new Date().toISOString();
  logger.info("📊 Starting market data scraper (6-hour cycle)");
  
  const results = {
    timestamp,
    oil: null,
    weather: null,
    errors: []
  };
  
  // Oil Prices (Brent, WTI, Urals)
  try {
    logger.info("🛢️ Fetching oil prices...");
    const oilData = await scrapeOilPrices();
    results.oil = {
      success: true,
      brent: oilData.brent?.price,
      wti: oilData.wti?.price,
      urals: oilData.urals?.price
    };
    logger.info(`✅ Oil - Brent: $${oilData.brent?.price}, WTI: $${oilData.wti?.price}, Urals: $${oilData.urals?.price}`);
  } catch (error) {
    logger.error("❌ Oil prices failed:", error);
    results.errors.push({ source: "OIL", error: error.message });
  }
  
  // Ukraine Weather
  try {
    logger.info("🌤️ Fetching Ukraine weather...");
    const weatherData = await scrapeUkraineWeather();
    results.weather = {
      success: true,
      avgTemp: weatherData.summary?.avgTemp,
      militaryImpact: weatherData.summary?.militaryImpact
    };
    logger.info(`✅ Weather - Avg: ${weatherData.summary?.avgTemp?.toFixed(1)}°C`);
  } catch (error) {
    logger.error("❌ Weather failed:", error);
    results.errors.push({ source: "WEATHER", error: error.message });
  }
  
  // Save log
  const db = admin.database();
  const hourKey = timestamp.replace(/:/g, '-').split('.')[0];
  await db.ref(`market_data_logs/${hourKey}`).set(results);
  
  logger.info(`✅ Market data scraper complete (${results.errors.length} errors)`);
  return results;
});

// ============================================================
// TELEGRAM SCRAPER - Runs every 30 minutes
// Scrapes configured Telegram channels for OSINT
// ============================================================

const TELEGRAM_API_ID = 30518787;
const TELEGRAM_API_HASH = "1aac430e6f8ed38349a54acd1564d4ca";

exports.telegramScraper = onSchedule({
  schedule: "0 */2 * * *",  // Every 2 hours
  timeoutSeconds: 540,       // 9 minutes max
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  const timestamp = new Date().toISOString();
  logger.info("📱 Starting Telegram scraper (with classification)");
  
  const results = {
    timestamp,
    channels: 0,
    messages: 0,
    ingested: 0,
    skipped: 0,
    filtered: 0,
    byRegion: {},
    llmCalls: 0,
    multiRegionRouted: 0,
    errors: []
  };
  
  try {
    // Check if telegram is configured
    const db = admin.database();
    const configSnap = await db.ref('config/telegram_session').once('value');
    const sessionString = configSnap.val();
    
    if (!sessionString) {
      logger.info("⏭️ Telegram scraper skipped - session not configured. Store session in config/telegram_session");
      return results;
    }
    
    // Lazy load telegram client
    if (!loadTelegramClient()) {
      logger.warn("⏭️ Telegram package not installed. Run: npm install telegram");
      results.errors.push({ error: "Telegram package not installed" });
      return results;
    }
    
    // Initialize Telegram client
    const stringSession = new StringSession(sessionString);
    const client = new TelegramClient(stringSession, TELEGRAM_API_ID, TELEGRAM_API_HASH, {
      connectionRetries: 3,
    });
    
    await client.connect();
    logger.info("✅ Connected to Telegram");
    
    // Initialize default channels if needed
    await initializeTelegramChannels();
    
    // Get active channels
    const channels = await getTelegramChannels();
    const activeChannels = Object.entries(channels).filter(([_, c]) => c.active);
    results.channels = activeChannels.length;
    
    logger.info(`📡 Scraping ${activeChannels.length} active channels`);
    
    // Scrape all channels
    const allReports = await scrapeAllTelegramChannels(client, 15);
    results.messages = allReports.length;
    
    // Ingest messages WITH CLASSIFICATION
    if (allReports.length > 0) {
      const openai = getOpenAI();
      
      // Group messages by channel for classification context
      const messagesByChannel = {};
      for (const msg of allReports) {
        const channelName = msg.channel || 'unknown';
        if (!messagesByChannel[channelName]) {
          messagesByChannel[channelName] = [];
        }
        messagesByChannel[channelName].push(msg);
      }
      
      // Process each channel's messages with classification
      for (const [channelName, messages] of Object.entries(messagesByChannel)) {
        const channelConfig = channels[channelName] || { region: 'ukraine', username: channelName };
        
        const classResult = await ingestTelegramWithClassification(messages, channelConfig, openai);
        
        results.ingested += classResult.ingested;
        results.filtered += classResult.filtered;
        results.llmCalls += classResult.llmCalls;
        
        // Merge byRegion counts
        for (const [region, count] of Object.entries(classResult.byRegion)) {
          results.byRegion[region] = (results.byRegion[region] || 0) + count;
        }
        
        // Track multi-region routing
        const totalRouted = Object.values(classResult.byRegion).reduce((a, b) => a + b, 0);
        if (totalRouted > messages.length) {
          results.multiRegionRouted += (totalRouted - messages.length);
        }
        
        logger.info(`📨 ${channelName}: ${messages.length} msgs → ${JSON.stringify(classResult.byRegion)}`);
      }
      
      results.skipped = results.messages - results.ingested;
    }
    
    await client.disconnect();
    logger.info("📴 Disconnected from Telegram");
    
  } catch (error) {
    logger.error("❌ Telegram scraper failed:", error);
    results.errors.push({ error: error.message });
  }
  
  // Save log
  const db = admin.database();
  const logKey = timestamp.replace(/:/g, '-').split('.')[0];
  await db.ref(`telegram_scraper_logs/${logKey}`).set(results);
  
  logger.info(`✅ Telegram scraper complete: ${results.ingested} ingested, ${results.filtered} filtered, ${results.multiRegionRouted} multi-region routes`);
  logger.info(`📊 By region: ${JSON.stringify(results.byRegion)}`);
  return results;
});

// ============================================================
// MANUAL TELEGRAM SCRAPER TRIGGER
// ============================================================

exports.runTelegramScraper = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  invoker: "public",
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
    
    const timestamp = new Date().toISOString();
    logger.info("📱 Manual Telegram scraper triggered");
    
    const results = {
      timestamp,
      channels: 0,
      messages: 0,
      ingested: 0,
      skipped: 0,
      errors: []
    };
    
    // Lazy load telegram client
    if (!loadTelegramClient()) {
      return res.status(500).json({ 
        error: "Telegram package not installed",
        instructions: "Run: cd functions && npm install telegram"
      });
    }
    
    // Get session from database
    const db = admin.database();
    const configSnap = await db.ref('config/telegram_session').once('value');
    const sessionString = configSnap.val();
    
    if (!sessionString) {
      return res.status(500).json({ 
        error: "Telegram session not configured",
        instructions: "Run telegram-auth.js locally, then save the session string to Firebase Database at config/telegram_session"
      });
    }
    
    // Initialize Telegram client
    const stringSession = new StringSession(sessionString);
    const client = new TelegramClient(stringSession, TELEGRAM_API_ID, TELEGRAM_API_HASH, {
      connectionRetries: 3,
    });
    
    await client.connect();
    logger.info("✅ Connected to Telegram");
    
    // Initialize default channels if needed
    await initializeTelegramChannels();
    
    // Get active channels
    const channels = await getTelegramChannels();
    const activeChannels = Object.entries(channels).filter(([_, c]) => c.active);
    results.channels = activeChannels.length;
    
    // Scrape all channels
    const allReports = await scrapeAllTelegramChannels(client, 15);
    results.messages = allReports.length;
    
    // Ingest messages
    if (allReports.length > 0) {
      const openai = getOpenAI();
      const ingestResult = await ingestTelegramMessages(allReports, openai);
      results.ingested = ingestResult.ingested;
      results.skipped = ingestResult.skipped;
      results.errors = ingestResult.errors;
    }
    
    await client.disconnect();
    
    // Save log
    const logKey = timestamp.replace(/:/g, '-').split('.')[0];
    await db.ref(`telegram_scraper_logs/${logKey}`).set(results);
    
    return res.json({
      ok: true,
      ...results
    });
    
  } catch (error) {
    logger.error("runTelegramScraper error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// TELEGRAM CHANNEL MANAGEMENT API
// ============================================================

exports.manageTelegramChannels = onRequest({
  timeoutSeconds: 30,
  invoker: "public"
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
    
    const action = req.body?.action || req.query?.action;
    const username = req.body?.username || req.query?.username;
    const db = admin.database();
    
    switch (action) {
      case 'list':
        const channels = await listTelegramChannels();
        return res.json({ ok: true, channels });
        
      case 'add':
        if (!username) {
          return res.status(400).json({ error: "Username required" });
        }
        const newChannel = await addTelegramChannel(username, req.body?.config || {});
        return res.json({ ok: true, channel: newChannel, message: `Added @${username}` });
        
      case 'remove':
        if (!username) {
          return res.status(400).json({ error: "Username required" });
        }
        await removeTelegramChannel(username);
        return res.json({ ok: true, message: `Removed @${username}` });
        
      case 'update':
        if (!username) {
          return res.status(400).json({ error: "Username required" });
        }
        await updateTelegramChannel(username, req.body?.updates || {});
        return res.json({ ok: true, message: `Updated @${username}` });
        
      case 'toggle':
        if (!username) {
          return res.status(400).json({ error: "Username required" });
        }
        const currentChannels = await listTelegramChannels();
        const current = currentChannels[username.replace('@', '')];
        if (!current) {
          return res.status(404).json({ error: `Channel @${username} not found` });
        }
        await updateTelegramChannel(username, { active: !current.active });
        return res.json({ ok: true, active: !current.active, message: `Toggled @${username} to ${!current.active ? 'active' : 'inactive'}` });
        
      case 'initialize':
        await initializeTelegramChannels();
        return res.json({ ok: true, message: "Initialized default channels" });
        
      case 'saveSession':
        const session = req.body?.session;
        if (!session) {
          return res.status(400).json({ error: "Session string required" });
        }
        await db.ref('config/telegram_session').set(session);
        return res.json({ ok: true, message: "Session saved successfully" });
        
      case 'checkSession':
        const existingSession = await db.ref('config/telegram_session').once('value');
        return res.json({ 
          ok: true, 
          configured: !!existingSession.val(),
          length: existingSession.val()?.length || 0
        });
        
      default:
        return res.status(400).json({ 
          error: "Invalid action",
          validActions: ['list', 'add', 'remove', 'update', 'toggle', 'initialize', 'saveSession', 'checkSession']
        });
    }
    
  } catch (error) {
    logger.error("manageTelegramChannels error:", error);
    return res.status(500).json({ error: error.message });
  }
});


// ============================================================
// PREDICTION RESOLUTION CHECKER - Runs weekly
// Checks if past predictions came true
// ============================================================

exports.resolvePredictions = onSchedule({
  schedule: "0 6 * * 0",  // 6 AM UTC every Sunday
  timeoutSeconds: 300,
  memory: "512MiB",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  const db = admin.database();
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
  
  // Check all regions
  for (const region of REGIONS) {
    try {
      const predictionsSnap = await db.ref(`predictions/${region}`).once("value");
      const predictions = predictionsSnap.val() || {};
      
      for (const [predId, pred] of Object.entries(predictions)) {
        if (pred.status !== 'pending') continue;
        
        results.checked++;
        
        // Check if prediction has expired (past its timeframe)
        const timeframeDate = new Date(pred.timeframe?.replace(/^by\s+/i, '') || '');
        const now = new Date();
        
        if (timeframeDate && timeframeDate < now) {
          // Prediction window has passed - need to resolve it
          
          try {
            // Ask GPT to determine if prediction came true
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
              
              // Update prediction status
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
              
              // Update source accuracy tracking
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
  
  logger.info(`🔮 Prediction resolution complete:`);
  logger.info(`   Checked: ${results.checked}`);
  logger.info(`   Resolved: ${results.resolved}`);
  logger.info(`   Correct: ${results.correct}`);
  logger.info(`   Incorrect: ${results.incorrect}`);
  logger.info(`   Still pending: ${results.stillPending}`);
  
  // Save resolution log
  await db.ref(`prediction_logs/${Date.now()}`).set(results);
  
  return results;
});

async function updateSourceAccuracy(sourceName, outcome) {
  const db = admin.database();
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
  
  // Calculate accuracy rate (only from resolvable predictions)
  const resolvable = current.correct + current.incorrect + current.partiallyCorrect;
  if (resolvable > 0) {
    current.accuracyRate = (current.correct + (current.partiallyCorrect * 0.5)) / resolvable;
  }
  
  current.lastUpdated = Date.now();
  
  await accuracyRef.set(current);
  
  logger.info(`📊 Updated source accuracy for ${sourceName}: ${(current.accuracyRate * 100).toFixed(1)}% (${resolvable} resolved)`);
}

// ============================================================
// GET SOURCE ACCURACY (for use in assessments)
// ============================================================

async function getSourceAccuracyAdjustedReliability(sourceName) {
  const db = admin.database();
  const baseConfig = getSourceConfig(sourceName);
  
  try {
    const snap = await db.ref(`source_accuracy/${sourceName}`).once("value");
    const accuracy = snap.val();
    
    if (accuracy && accuracy.accuracyRate !== null && accuracy.totalPredictions >= 5) {
      // Blend base reliability with empirical accuracy
      // Weight empirical more as we get more data
      const empiricalWeight = Math.min(0.5, accuracy.totalPredictions / 20);
      const adjustedReliability = 
        (baseConfig.reliability * (1 - empiricalWeight)) + 
        (accuracy.accuracyRate * empiricalWeight);
      
      return {
        baseReliability: baseConfig.reliability,
        empiricalAccuracy: accuracy.accuracyRate,
        adjustedReliability,
        predictionsSampled: accuracy.totalPredictions,
        confidence: accuracy.totalPredictions >= 20 ? 'high' : 'medium'
      };
    }
  } catch (error) {
    logger.warn(`Could not get accuracy for ${sourceName}:`, error.message);
  }
  
  // Fallback to base config
  return {
    baseReliability: baseConfig.reliability,
    empiricalAccuracy: null,
    adjustedReliability: baseConfig.reliability,
    predictionsSampled: 0,
    confidence: 'low'
  };
}

function isMarketResolved(market) {
  if (!market.outcomes || market.outcomes.length < 2) return false;
  
  const yesPrice = market.outcomes[0]?.price ?? 0.5;
  const noPrice = market.outcomes[1]?.price ?? 0.5;
  
  // Market is resolved if YES or NO is at 1.0 (or very close)
  return yesPrice >= 0.99 || noPrice >= 0.99;
}

/**
 * Get the resolution outcome (true = YES, false = NO)
 */
function getResolutionOutcome(market) {
  if (!market.outcomes || market.outcomes.length < 2) return null;
  
  const yesPrice = market.outcomes[0]?.price ?? 0;
  return yesPrice >= 0.99; // true if YES won, false if NO won
}

/**
 * Calculate Brier score (lower is better, 0 = perfect)
 * Brier = (prediction - outcome)²
 */
function calculateBrierScore(predictionPct, outcomeYes) {
  const prediction = predictionPct / 100; // Convert to 0-1
  const outcome = outcomeYes ? 1 : 0;
  return Math.pow(prediction - outcome, 2);
}

/**
 * SCHEDULED FUNCTION: Check for resolved markets daily
 * Runs at 6 AM UTC
 */
exports.checkMarketResolutions = onSchedule({
  schedule: "0 6 * * *", // 6 AM UTC daily
  timeZone: "UTC",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  logger.info("Starting daily market resolution check...");
  
  const regions = [
    'ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 
    'yemen', 'south_korea', 'india_pakistan', 'venezuela'
  ];
  
  const results = {
    checked: 0,
    newResolutions: 0,
    errors: 0,
    details: []
  };
  
  for (const region of regions) {
    try {
      const regionResults = await checkRegionResolutions(region);
      results.checked += regionResults.checked;
      results.newResolutions += regionResults.resolved;
      results.details.push({
        region,
        ...regionResults
      });
    } catch (error) {
      logger.error(`Error checking ${region}:`, error);
      results.errors++;
    }
  }
  
  logger.info(`Resolution check complete: ${results.newResolutions} new resolutions found`);
  
  // Save daily log
  await db.ref(`resolution_logs/${new Date().toISOString().split('T')[0]}`).set({
    timestamp: Date.now(),
    ...results
  });
});

/**
 * SCHEDULED FUNCTION: Sync market data from Polymarket Gamma API
 * Runs at 7 AM UTC daily (1 hour after resolution check)
 * This fetches LIVE data from Polymarket to:
 * 1. Detect newly resolved markets
 * 2. Update current prices
 * 3. Calculate accuracy metrics
 */
exports.scheduledGammaSync = onSchedule({
  schedule: "0 7 * * *", // 7 AM UTC daily
  timeZone: "UTC",
  timeoutSeconds: 540
}, async (event) => {
  logger.info("🔄 Starting scheduled Polymarket Gamma API sync...");
  
  const regions = [
    'ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 
    'yemen', 'south_korea', 'india_pakistan', 'venezuela'
  ];
  
  const results = {
    checked: 0,
    updated: 0,
    newlyResolved: 0,
    pricesUpdated: 0,
    errors: 0,
    details: []
  };
  
  for (const region of regions) {
    try {
      const regionResult = await syncRegionFromGamma(region);
      results.checked += regionResult.checked;
      results.updated += regionResult.updated;
      results.newlyResolved += regionResult.newlyResolved;
      results.pricesUpdated += regionResult.pricesUpdated;
      results.errors += regionResult.errors;
      results.details.push({ region, ...regionResult });
    } catch (error) {
      logger.error(`Error syncing ${region} from Gamma:`, error);
      results.errors++;
    }
  }
  
  logger.info(`✅ Gamma sync complete: ${results.newlyResolved} newly resolved, ${results.pricesUpdated} prices updated`);
  
  // Record heartbeat for Polymarket source
  try {
    await recordIngestionSuccess('polymarket_gamma', {
      packetCount: results.checked,
      updated: results.updated,
      resolved: results.newlyResolved
    });
  } catch (e) {
    logger.warn('Failed to record Gamma heartbeat:', e.message);
  }
  
  // Save sync log
  await db.ref(`gamma_sync_logs/${new Date().toISOString().split('T')[0]}`).set({
    timestamp: Date.now(),
    ...results
  });
});

// ============================================================
// RETROSPECTIVE CALIBRATION (BACKTESTING)
// Run "blind" assessments against resolved markets to tune the model
// ============================================================

/**
 * Fetch resolved/closed markets from Polymarket Gamma API for a region
 */
async function fetchClosedMarketsFromGamma(region, limit = 100) {
  const regionKeywords = {
    'ukraine': ['ukraine', 'russia', 'kyiv', 'crimea', 'donbas', 'zelensky', 'putin'],
    'gaza': ['gaza', 'hamas', 'palestinian', 'israel'],
    'israel': ['israel', 'netanyahu', 'idf', 'hezbollah'],
    'iran': ['iran', 'tehran', 'khamenei', 'revolutionary guard', 'irgc'],
    'china': ['china', 'taiwan', 'xi jinping', 'beijing', 'pla'],
    'syria': ['syria', 'assad', 'damascus'],
    'yemen': ['yemen', 'houthi', 'saudi'],
    'south_korea': ['korea', 'kim jong', 'pyongyang'],
    'india_pakistan': ['india', 'pakistan', 'kashmir', 'modi'],
    'venezuela': ['venezuela', 'maduro', 'caracas']
  };
  
  const keywords = regionKeywords[region] || [region];
  const closedMarkets = [];
  
  try {
    // Fetch closed markets
    const url = `${GAMMA_MARKETS_URL}?closed=true&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    
    const allMarkets = await res.json();
    if (!Array.isArray(allMarkets)) return [];
    
    // Filter to region-relevant markets
    for (const market of allMarkets) {
      const questionLower = (market.question || '').toLowerCase();
      const descLower = (market.description || '').toLowerCase();
      
      const isRelevant = keywords.some(kw => 
        questionLower.includes(kw.toLowerCase()) || 
        descLower.includes(kw.toLowerCase())
      );
      
      if (isRelevant && market.resolved) {
        closedMarkets.push(market);
      }
    }
    
    logger.info(`Found ${closedMarkets.length} closed ${region} markets from Gamma`);
    return closedMarkets;
  } catch (e) {
    logger.error(`Error fetching closed markets for ${region}:`, e);
    return [];
  }
}

/**
 * Run a "blind" assessment - LLM predicts without knowing the outcome
 * Uses ONLY data that would have been available BEFORE the market resolved
 * 
 * @param {Object} market - The resolved market from Gamma API
 * @param {string} region - Region code
 * @param {Object} openai - OpenAI client
 * @param {number} cutoffBuffer - Hours before resolution to cut off data (default 24h)
 */
async function runBlindAssessment(market, region, openai, cutoffBuffer = 24) {
  // Get the resolution timestamp - this is our "no data after this" boundary
  const resolvedAt = market.endDate ? new Date(market.endDate).getTime() : 
                     market.resolvedAt ? new Date(market.resolvedAt).getTime() :
                     Date.now();
  
  // Data cutoff = resolution time minus buffer (e.g., 24 hours before)
  const dataCutoff = resolvedAt - (cutoffBuffer * 60 * 60 * 1000);
  
  logger.info(`  📅 Data cutoff: ${new Date(dataCutoff).toISOString()} (${cutoffBuffer}h before resolution)`);
  
  // Get indicators that existed BEFORE the cutoff
  const autoIndSnap = await db.ref(`indicators/${region}/_auto`).once('value');
  const globalIndSnap = await db.ref(`indicators/${region}/_global`).once('value');
  
  const allIndicators = [
    ...Object.values(autoIndSnap.val() || {}),
    ...Object.values(globalIndSnap.val() || {})
  ];
  
  // Filter to only indicators that existed before cutoff
  const validIndicators = allIndicators.filter(ind => {
    const indTime = ind.extractedAt || ind.createdAt || 0;
    return indTime > 0 && indTime < dataCutoff;
  });
  
  logger.info(`  📊 Indicators: ${validIndicators.length}/${allIndicators.length} valid (before cutoff)`);
  
  // Get OSINT packets that existed BEFORE the cutoff
  const osintSnap = await db.ref(`osint_packets/${region}/packets`).once('value');
  const allOsint = Object.values(osintSnap.val() || {});
  
  // Filter to only OSINT from before cutoff
  const validOsint = allOsint.filter(p => {
    const osintTime = p.timestamp || p.createdAt || 0;
    return osintTime > 0 && osintTime < dataCutoff;
  }).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)); // Most recent first
  
  logger.info(`  📰 OSINT: ${validOsint.length}/${allOsint.length} valid (before cutoff)`);
  
  // If we have very little historical data, note it
  const dataQuality = validIndicators.length < 3 || validOsint.length < 5 ? 'limited' : 'adequate';
  
  // Build context from TIME-VALID data only
  const indicatorSummary = validIndicators.slice(0, 15).map(ind => {
    const age = Math.round((dataCutoff - (ind.extractedAt || ind.createdAt || 0)) / (1000 * 60 * 60 * 24));
    return `- ${ind.type}: ${ind.details?.substring(0, 100)} (${ind.direction}, ${age}d old)`;
  }).join('\n');
  
  const osintSummary = validOsint.slice(0, 10).map(p => {
    const age = Math.round((dataCutoff - (p.timestamp || 0)) / (1000 * 60 * 60 * 24));
    return `- [${p.source}] (${age}d ago) ${p.headline || p.snippet?.substring(0, 100)}`;
  }).join('\n');
  
  // Get the Polymarket price at assessment time (if we have historical, otherwise use what Gamma gives us)
  const historicalPrice = market.outcomePrices ? 
    Math.round(parseFloat(market.outcomePrices[0]) * 100) : 50;
  
  const prompt = `You are an intelligence analyst making a probability assessment.

IMPORTANT: This is a HISTORICAL backtest. You are assessing this market as if it were ${new Date(dataCutoff).toISOString().split('T')[0]}.
Do NOT use any knowledge of events after this date.

MARKET QUESTION:
"${market.question}"

MARKET CONTEXT:
- Current Polymarket price: ${historicalPrice}% YES
- Data as of: ${new Date(dataCutoff).toISOString().split('T')[0]}

INDICATORS FOR ${region.toUpperCase()} (from before assessment date):
${indicatorSummary || 'No indicators available from this time period'}

INTELLIGENCE REPORTS (from before assessment date):
${osintSummary || 'No intelligence available from this time period'}

Based ONLY on the information above (treating it as if this is your current date), estimate the probability that the answer will be YES.

CRITICAL INSTRUCTIONS:
- Be precise with your probability estimate
- Consider base rates and historical patterns  
- Account for uncertainty given limited data
- Do NOT factor in ANY events or information you may know happened after ${new Date(dataCutoff).toISOString().split('T')[0]}
- This is a blind test - pretend you don't know the outcome

Respond with JSON:
{
  "probability": <number 0-100>,
  "confidence": "<high|medium|low>",
  "reasoning": "<brief explanation based only on provided data>",
  "keyFactors": ["<factor1>", "<factor2>"],
  "dataLimitations": "<any concerns about data quality/quantity>"
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 600
    });
    
    const text = response.choices[0]?.message?.content || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0]);
      result.dataQuality = dataQuality;
      result.validIndicators = validIndicators.length;
      result.validOsint = validOsint.length;
      result.dataCutoff = new Date(dataCutoff).toISOString();
      return result;
    }
    return null;
  } catch (e) {
    logger.error(`Blind assessment failed:`, e);
    return null;
  }
}

/**
 * HTTP ENDPOINT: Run retrospective calibration (backtesting)
 * Tests the model against already-resolved markets
 */
exports.runRetrospectiveCalibration = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region || 'ukraine';
  const limit = parseInt(req.query.limit || req.body?.limit || '20');
  const dryRun = req.query.dryRun === 'true' || req.body?.dryRun === true;
  const cutoffHours = parseInt(req.query.cutoffHours || req.body?.cutoffHours || '24');
  
  logger.info(`🔬 Starting retrospective calibration for ${region}`);
  logger.info(`   Limit: ${limit}, DryRun: ${dryRun}, Data cutoff: ${cutoffHours}h before resolution`);
  
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  
  const results = {
    region,
    settings: {
      limit,
      cutoffHours,
      dryRun
    },
    marketsAnalyzed: 0,
    dataQuality: {
      adequate: 0,
      limited: 0,
      avgIndicators: 0,
      avgOsint: 0
    },
    predictions: [],
    accuracy: {
      correct: 0,
      incorrect: 0,
      brierSum: 0,
      avgBrier: null
    },
    calibration: {
      bucket_0_20: { predicted: 0, actual: 0 },
      bucket_20_40: { predicted: 0, actual: 0 },
      bucket_40_60: { predicted: 0, actual: 0 },
      bucket_60_80: { predicted: 0, actual: 0 },
      bucket_80_100: { predicted: 0, actual: 0 }
    }
  };
  
  try {
    // Fetch closed markets from Polymarket
    const closedMarkets = await fetchClosedMarketsFromGamma(region, limit);
    
    if (closedMarkets.length === 0) {
      return res.json({ 
        ok: true, 
        message: `No closed markets found for ${region}`,
        results 
      });
    }
    
    logger.info(`Processing ${closedMarkets.length} closed markets with ${cutoffHours}h data cutoff...`);
    
    let totalIndicators = 0;
    let totalOsint = 0;
    
    for (const market of closedMarkets) {
      try {
        // Determine actual outcome
        const actualOutcome = market.outcome === 'Yes' || 
          (market.outcomePrices && parseFloat(market.outcomePrices[0]) >= 0.99);
        
        // Run blind assessment with time-bounded data
        const assessment = await runBlindAssessment(market, region, openai, cutoffHours);
        
        if (!assessment) {
          logger.warn(`Failed to assess: ${market.question?.substring(0, 50)}`);
          continue;
        }
        
        results.marketsAnalyzed++;
        
        // Track data quality
        if (assessment.dataQuality === 'adequate') results.dataQuality.adequate++;
        else results.dataQuality.limited++;
        totalIndicators += assessment.validIndicators || 0;
        totalOsint += assessment.validOsint || 0;
        
        // Calculate Brier score
        const prediction = assessment.probability / 100;
        const outcome = actualOutcome ? 1 : 0;
        const brier = Math.pow(prediction - outcome, 2);
        
        // Track accuracy
        const predictedYes = assessment.probability > 50;
        const wasCorrect = predictedYes === actualOutcome;
        
        if (wasCorrect) results.accuracy.correct++;
        else results.accuracy.incorrect++;
        results.accuracy.brierSum += brier;
        
        // Update calibration buckets
        const prob = assessment.probability;
        let bucket;
        if (prob < 20) bucket = 'bucket_0_20';
        else if (prob < 40) bucket = 'bucket_20_40';
        else if (prob < 60) bucket = 'bucket_40_60';
        else if (prob < 80) bucket = 'bucket_60_80';
        else bucket = 'bucket_80_100';
        
        results.calibration[bucket].predicted++;
        if (actualOutcome) results.calibration[bucket].actual++;
        
        // Store prediction details with data quality info
        results.predictions.push({
          question: market.question,
          slug: market.slug,
          predicted: assessment.probability,
          confidence: assessment.confidence,
          actual: actualOutcome ? 'YES' : 'NO',
          correct: wasCorrect,
          brier: brier.toFixed(4),
          reasoning: assessment.reasoning?.substring(0, 200),
          dataQuality: assessment.dataQuality,
          dataCutoff: assessment.dataCutoff,
          validIndicators: assessment.validIndicators,
          validOsint: assessment.validOsint,
          dataLimitations: assessment.dataLimitations
        });
        
        logger.info(`✓ ${market.question?.substring(0, 40)}... | Predicted: ${assessment.probability}% | Actual: ${actualOutcome ? 'YES' : 'NO'} | ${wasCorrect ? '✅' : '❌'} | Data: ${assessment.dataQuality}`);
        
        // Rate limit
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (e) {
        logger.warn(`Error processing market:`, e.message);
      }
    }
    
    // Calculate final stats
    if (results.marketsAnalyzed > 0) {
      results.accuracy.avgBrier = (results.accuracy.brierSum / results.marketsAnalyzed).toFixed(4);
      results.accuracy.accuracyPct = Math.round((results.accuracy.correct / results.marketsAnalyzed) * 100);
      results.dataQuality.avgIndicators = Math.round(totalIndicators / results.marketsAnalyzed);
      results.dataQuality.avgOsint = Math.round(totalOsint / results.marketsAnalyzed);
    }
    
    // Calculate calibration curve (actual % vs predicted % for each bucket)
    for (const bucket of Object.keys(results.calibration)) {
      const b = results.calibration[bucket];
      if (b.predicted > 0) {
        b.actualPct = Math.round((b.actual / b.predicted) * 100);
      }
    }
    
    // Save results (unless dry run)
    if (!dryRun) {
      await db.ref(`calibration_runs/${region}/${Date.now()}`).set({
        timestamp: Date.now(),
        timePure: true, // Flag that this was run with time-bounded data
        ...results
      });
      
      // Update global calibration curve
      await updateCalibrationCurve(region, results.calibration);
    }
    
    logger.info(`🔬 Retrospective calibration complete for ${region}`);
    logger.info(`   Markets: ${results.marketsAnalyzed}, Accuracy: ${results.accuracy.accuracyPct}%, Avg Brier: ${results.accuracy.avgBrier}`);
    logger.info(`   Data Quality: ${results.dataQuality.adequate} adequate, ${results.dataQuality.limited} limited`);
    logger.info(`   Avg data per market: ${results.dataQuality.avgIndicators} indicators, ${results.dataQuality.avgOsint} OSINT`);
    
    res.json({ ok: true, results });
    
  } catch (error) {
    logger.error("Retrospective calibration error:", error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Update the calibration curve based on retrospective results
 */
async function updateCalibrationCurve(region, newCalibration) {
  const curveRef = db.ref(`calibration/${region}/curve`);
  const snap = await curveRef.once('value');
  const existing = snap.val() || {
    bucket_0_20: { totalPredicted: 0, totalActual: 0 },
    bucket_20_40: { totalPredicted: 0, totalActual: 0 },
    bucket_40_60: { totalPredicted: 0, totalActual: 0 },
    bucket_60_80: { totalPredicted: 0, totalActual: 0 },
    bucket_80_100: { totalPredicted: 0, totalActual: 0 }
  };
  
  // Merge new data
  for (const bucket of Object.keys(newCalibration)) {
    existing[bucket].totalPredicted += newCalibration[bucket].predicted;
    existing[bucket].totalActual += newCalibration[bucket].actual;
    
    // Calculate calibration adjustment
    if (existing[bucket].totalPredicted > 0) {
      const expectedMidpoint = {
        'bucket_0_20': 10,
        'bucket_20_40': 30,
        'bucket_40_60': 50,
        'bucket_60_80': 70,
        'bucket_80_100': 90
      }[bucket];
      
      const actualPct = (existing[bucket].totalActual / existing[bucket].totalPredicted) * 100;
      existing[bucket].actualPct = Math.round(actualPct);
      existing[bucket].adjustment = Math.round(actualPct - expectedMidpoint);
    }
  }
  
  existing.lastUpdated = Date.now();
  await curveRef.set(existing);
  
  logger.info(`Updated calibration curve for ${region}`);
}

/**
 * HTTP ENDPOINT: Get calibration data for a region
 */
exports.getCalibrationData = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || 'ukraine';
  
  try {
    const curveSnap = await db.ref(`calibration/${region}/curve`).once('value');
    const runsSnap = await db.ref(`calibration_runs/${region}`).orderByKey().limitToLast(10).once('value');
    
    res.json({
      ok: true,
      region,
      calibrationCurve: curveSnap.val(),
      recentRuns: runsSnap.val()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Check resolutions for a single region
 */
async function checkRegionResolutions(region) {
  const marketsRef = db.ref(`polymarketMarkets/${region}`);
  const snapshot = await marketsRef.once('value');
  const markets = snapshot.val() || {};
  
  const results = {
    checked: 0,
    resolved: 0,
    alreadyResolved: 0,
    calibrated: 0  // 🆕 Track calibration processing
  };
  
  for (const [marketId, market] of Object.entries(markets)) {
    results.checked++;
    
    // Skip if already has resolution
    if (market.resolution) {
      results.alreadyResolved++;
      continue;
    }
    
    // Check if market is resolved
    if (isMarketResolved(market)) {
      const outcome = getResolutionOutcome(market);
      
      // Calculate accuracy metrics
      // Support both field names for backwards compatibility
      const aieProb = market.assessment?.probability ?? market.assessment?.assessedProbability;
      const polyProb = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
      
      let aieBrier = null;
      let polyBrier = null;
      
      if (aieProb !== null && aieProb !== undefined) {
        // Use last assessment probability before resolution
        // For now, use current assessment (ideally we'd store historical)
        aieBrier = calculateBrierScore(aieProb, outcome);
        polyBrier = calculateBrierScore(polyProb, outcome);
      }
      
      // Save resolution
      const resolution = {
        outcome: outcome ? 'YES' : 'NO',
        outcomeBoolean: outcome,
        resolvedAt: Date.now(),
        
        // AIE metrics
        aiePrediction: aieProb,
        aieBrierScore: aieBrier,
        aieCorrect: aieProb !== null ? (
          (outcome && aieProb > 50) || (!outcome && aieProb < 50)
        ) : null,
        
        // Polymarket baseline (at close)
        polymarketFinal: polyProb,
        polyBrierScore: polyBrier,
        
        // Comparison
        aieBeatsPolymarket: aieBrier !== null && polyBrier !== null ? 
          aieBrier < polyBrier : null
      };
      
      await db.ref(`polymarketMarkets/${region}/${marketId}/resolution`).set(resolution);
      
      logger.info(`✅ Resolved: ${market.question?.substring(0, 50)}... → ${resolution.outcome}`);
      logger.info(`   AIE: ${aieProb}% (Brier: ${aieBrier?.toFixed(4)}), Poly: ${polyProb}% (Brier: ${polyBrier?.toFixed(4)})`);
      
      // 🆕 Process calibration using the latest prediction snapshot
      try {
        const marketSlug = market.slug || marketId;
        const snapshotRef = await db.ref(`predictionSnapshots/${region}/${marketSlug}/latest`).once('value');
        const predictionSnapshot = snapshotRef.val();
        
        if (predictionSnapshot) {
          const calibStats = await processSnapshotForCalibration(predictionSnapshot, outcome, region, marketSlug);
          logger.info(`   📊 Calibration: ${calibStats.indicatorsUpdated} indicators updated, LLM: ${calibStats.llmUpdated}`);
          results.calibrated++;
        } else {
          logger.info(`   ⚠️ No prediction snapshot found for calibration`);
        }
      } catch (calibError) {
        logger.warn(`   ⚠️ Calibration error: ${calibError.message}`);
      }
      
      results.resolved++;
    }
  }
  
  return results;
}

/**
 * HTTP ENDPOINT: Manually check resolutions
 * Useful for testing or forcing a check
 */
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
      // Check single region
      const results = await checkRegionResolutions(region);
      res.json({ ok: true, region, ...results });
    } else {
      // Check all regions
      const regions = [
        'ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 
        'yemen', 'south_korea', 'india_pakistan', 'venezuela'
      ];
      
      const allResults = {
        checked: 0,
        resolved: 0,
        byRegion: {}
      };
      
      for (const r of regions) {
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

/**
 * Fetch a single market from Polymarket Gamma API by slug
 */
async function fetchMarketFromGamma(slug) {
  try {
    // Query by slug (e.g., "china-coup-attempt-before-2027")
    const url = `${GAMMA_MARKETS_URL}?slug=${encodeURIComponent(slug)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return data[0];
    }
    return null;
  } catch (e) {
    logger.warn(`Failed to fetch market ${slug} from Gamma:`, e.message);
    return null;
  }
}

/**
 * HTTP ENDPOINT: Sync market resolutions from Polymarket Gamma API
 * This fetches LIVE data from Polymarket to check if markets have resolved
 */
exports.syncMarketResolutions = onRequest({
  timeoutSeconds: 540, // 9 minutes for thorough sync
  cors: true
}, async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region || req.body?.region;
  
  logger.info(`🔄 Starting market resolution sync from Polymarket Gamma API${region ? ` for ${region}` : ''}`);
  
  try {
    const regions = region ? [region] : [
      'ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 
      'yemen', 'south_korea', 'india_pakistan', 'venezuela'
    ];
    
    const results = {
      checked: 0,
      updated: 0,
      newlyResolved: 0,
      pricesUpdated: 0,
      errors: 0,
      details: []
    };
    
    for (const r of regions) {
      const regionResult = await syncRegionFromGamma(r);
      results.checked += regionResult.checked;
      results.updated += regionResult.updated;
      results.newlyResolved += regionResult.newlyResolved;
      results.pricesUpdated += regionResult.pricesUpdated;
      results.errors += regionResult.errors;
      results.details.push({ region: r, ...regionResult });
    }
    
    // Log the sync
    await db.ref(`sync_logs/${new Date().toISOString().replace(/[:.]/g, '-')}`).set({
      timestamp: Date.now(),
      type: 'gamma_resolution_sync',
      ...results
    });
    
    logger.info(`✅ Sync complete: ${results.newlyResolved} newly resolved, ${results.pricesUpdated} prices updated`);
    
    res.json({ ok: true, ...results });
  } catch (error) {
    logger.error("Error syncing from Gamma:", error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Sync a single region's markets from Polymarket Gamma API
 * Uses slug to query Gamma API (stored in our DB as market key or slug field)
 */
async function syncRegionFromGamma(region) {
  const results = {
    checked: 0,
    updated: 0,
    newlyResolved: 0,
    pricesUpdated: 0,
    errors: 0
  };
  
  // Get all our tracked markets for this region
  const snapshot = await db.ref(`polymarketMarkets/${region}`).once('value');
  const markets = snapshot.val() || {};
  
  for (const [marketId, market] of Object.entries(markets)) {
    results.checked++;
    
    try {
      // Skip if already resolved (no need to re-check)
      if (market.resolution) continue;
      
      // Use slug field if available, otherwise use the marketId (which is often the slug)
      const slug = market.slug || marketId;
      
      // Fetch current status from Polymarket
      const gammaMarket = await fetchMarketFromGamma(slug);
      
      if (!gammaMarket) {
        // Market not found - might have different slug format
        logger.debug(`Market not found in Gamma: ${slug}`);
        continue;
      }
      
      const updates = {};
      let hasUpdates = false;
      
      // Check if market is now closed/resolved
      if (gammaMarket.closed === true || gammaMarket.resolved === true) {
        // Market has resolved! Calculate accuracy metrics
        const outcome = gammaMarket.outcome === 'Yes' || 
                       (gammaMarket.outcomePrices && parseFloat(gammaMarket.outcomePrices[0]) >= 0.99);
        
        const aieProb = market.assessment?.probability ?? market.assessment?.assessedProbability;
        const polyFinalProb = gammaMarket.outcomePrices ? 
          Math.round(parseFloat(gammaMarket.outcomePrices[0]) * 100) : 
          Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
        
        let aieBrier = null;
        let polyBrier = null;
        
        if (aieProb !== null && aieProb !== undefined) {
          aieBrier = calculateBrierScore(aieProb, outcome);
          polyBrier = calculateBrierScore(polyFinalProb, outcome);
        }
        
        updates.resolution = {
          outcome: outcome ? 'YES' : 'NO',
          outcomeBoolean: outcome,
          resolvedAt: Date.now(),
          resolvedFromGamma: true,
          
          // AIE metrics
          aiePrediction: aieProb,
          aieBrierScore: aieBrier,
          aieCorrect: aieProb !== null ? (
            (outcome && aieProb > 50) || (!outcome && aieProb < 50)
          ) : null,
          
          // Polymarket final (from Gamma API)
          polymarketFinal: polyFinalProb,
          polyBrierScore: polyBrier,
          
          // Comparison
          aieBeatsPolymarket: aieBrier !== null && polyBrier !== null ? 
            aieBrier < polyBrier : null,
          
          // Source data
          gammaData: {
            closed: gammaMarket.closed,
            resolved: gammaMarket.resolved,
            outcome: gammaMarket.outcome,
            outcomePrices: gammaMarket.outcomePrices,
            endDate: gammaMarket.endDate
          }
        };
        
        results.newlyResolved++;
        hasUpdates = true;
        
        logger.info(`🎯 Resolved from Gamma: ${market.question?.substring(0, 50)}... → ${updates.resolution.outcome}`);
        logger.info(`   AIE: ${aieProb}% (Brier: ${aieBrier?.toFixed(4)}), Poly: ${polyFinalProb}% (Brier: ${polyBrier?.toFixed(4)})`);
        
        // 🆕 Link all prediction snapshots to this resolution for calibration
        try {
          const linkedCount = await linkSnapshotsToResolution(region, marketId, updates.resolution);
          if (linkedCount > 0) {
            logger.info(`   📸 Linked ${linkedCount} prediction snapshots to resolution`);
          }
        } catch (linkError) {
          logger.warn(`   ⚠️ Failed to link snapshots: ${linkError.message}`);
        };
      } else {
        // Market still open - update prices if changed
        if (gammaMarket.outcomePrices) {
          const newYesPrice = parseFloat(gammaMarket.outcomePrices[0]) || 0.5;
          const newNoPrice = parseFloat(gammaMarket.outcomePrices[1]) || 0.5;
          const oldYesPrice = market.outcomes?.[0]?.price || 0.5;
          
          // Only update if price changed significantly (>1%)
          if (Math.abs(newYesPrice - oldYesPrice) > 0.01) {
            updates.outcomes = [
              { name: 'Yes', price: newYesPrice },
              { name: 'No', price: newNoPrice }
            ];
            updates.lastPriceSync = Date.now();
            results.pricesUpdated++;
            hasUpdates = true;
          }
        }
        
        // Update end date if available
        if (gammaMarket.endDate && gammaMarket.endDate !== market.endDate) {
          updates.endDate = gammaMarket.endDate;
          hasUpdates = true;
        }
      }
      
      if (hasUpdates) {
        await db.ref(`polymarketMarkets/${region}/${marketId}`).update(updates);
        results.updated++;
      }
      
    } catch (e) {
      logger.warn(`Error processing market ${marketId}:`, e.message);
      results.errors++;
    }
    
    // Rate limit to avoid hammering Gamma API
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  return results;
}

/**
 * HTTP ENDPOINT: Get accuracy statistics
 */
exports.getAccuracyStats = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region;
  
  try {
    const regions = region ? [region] : [
      'ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 
      'yemen', 'south_korea', 'india_pakistan', 'venezuela'
    ];
    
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
        
        // Track correctness
        if (res.aieCorrect === true) {
          stats.aieCorrect++;
          regionStats.aieCorrect++;
        }
        
        if (res.polyBrierScore !== null) {
          const polyCorrect = (res.outcomeBoolean && res.polymarketFinal > 50) || 
                              (!res.outcomeBoolean && res.polymarketFinal < 50);
          if (polyCorrect) stats.polyCorrect++;
        }
        
        // Track Brier scores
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
        
        // Add to recent resolutions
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
      
      // Calculate region averages
      stats.byRegion[r] = {
        resolved: regionStats.resolved,
        aieAccuracy: regionStats.resolved > 0 ? 
          Math.round((regionStats.aieCorrect / regionStats.resolved) * 100) : null,
        aieBrier: regionStats.brierCount > 0 ? 
          (regionStats.aieBrierSum / regionStats.brierCount).toFixed(4) : null
      };
    }
    
    // Sort recent by date
    stats.recentResolutions.sort((a, b) => b.resolvedAt - a.resolvedAt);
    stats.recentResolutions = stats.recentResolutions.slice(0, 20);
    
    // Calculate overall stats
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

// ============================================================
// MANUAL SCRAPER TRIGGER (for testing)
// ============================================================

exports.runScraperNow = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 540,
  memory: "1GiB"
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
    
    const body = req.body || {};
    const source = body.source; // e.g., "REUTERS", "ISW", "AP"
    const region = body.region || "ukraine";
    const maxReports = body.maxReports || 5;
    
    const openai = getOpenAI();
    
    let reports = [];
    
    switch (source?.toUpperCase()) {
      case 'REUTERS':
        reports = await scrapeReuters(region, maxReports);
        break;
      case 'AP':
        reports = await scrapeAP(region, maxReports);
        break;
      case 'ISW':
        reports = await scrapeISW(region === 'ukraine' ? 'russia_ukraine' : region, maxReports);
        break;
      case 'CIT':
        reports = await scrapeCIT(region, maxReports);
        break;
      case 'RYBAR':
        reports = await scrapeRybar(region, maxReports);
        break;
      case 'UK_MOD':
        reports = await scrapeUKMod(maxReports);
        break;
      // NEW SOURCES
      case 'BBC':
        reports = await scrapeBBC(region, maxReports);
        break;
      case 'AXIOS':
        reports = await scrapeAxios(region, maxReports);
        break;
      case 'BLOOMBERG':
        reports = await scrapeBloomberg(region, maxReports);
        break;
      case 'WSJ':
        reports = await scrapeWSJ(region, maxReports);
        break;
      case 'ALJAZEERA':
        reports = await scrapeAlJazeera(region, maxReports);
        break;
      case 'SCMP':
        reports = await scrapeSCMP(region, maxReports);
        break;
      case 'MEDUZA':
        reports = await scrapeMeduza(region, maxReports);
        break;
      case 'TASS':
        reports = await scrapeTASS(region, maxReports);
        break;
      case 'KYIV_INDEPENDENT':
        reports = await scrapeKyivIndependent(maxReports);
        break;
      case 'OIL':
      case 'OIL_PRICES':
        const oilData2 = await scrapeOilPrices();
        return res.json({ ok: true, source: 'OIL_PRICES', data: oilData2 });
      case 'WEATHER':
      case 'UKRAINE_WEATHER':
        const weatherData2 = await scrapeUkraineWeather();
        return res.json({ ok: true, source: 'UKRAINE_WEATHER', data: weatherData2 });
      default:
        return res.status(400).json({ 
          error: "Invalid source",
          validSources: ["REUTERS", "AP", "ISW", "CIT", "RYBAR", "UK_MOD", "BBC", "AXIOS", "BLOOMBERG", "WSJ", "ALJAZEERA", "SCMP", "MEDUZA", "TASS", "KYIV_INDEPENDENT", "OIL_PRICES", "WEATHER"]
        });
    }
    
    if (reports.length === 0) {
      return res.json({
        ok: true,
        source,
        region,
        message: "No reports found",
        reports: 0
      });
    }
    
    const result = await ingestReportsEnhanced(reports, source, region, openai);
    
    return res.json({
      ok: true,
      source,
      region,
      reports: reports.length,
      ingested: result.ingested,
      indicators: result.indicatorsExtracted,
      predictions: result.predictionsTracked,
      errors: result.errors
    });
    
  } catch (error) {
    logger.error("runScraperNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// VIEW SOURCE RELIABILITY MATRIX (API endpoint)
// ============================================================

exports.getSourceMatrix = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  
  try {
    // Enhance with empirical accuracy data
    const enhancedMatrix = {};
    
    for (const [key, config] of Object.entries(SOURCE_MATRIX)) {
      const accuracy = await getSourceAccuracyAdjustedReliability(key);
      enhancedMatrix[key] = {
        ...config,
        empiricalData: accuracy
      };
    }
    
    return res.json({
      ok: true,
      sources: enhancedMatrix,
      totalSources: Object.keys(SOURCE_MATRIX).length
    });
    
  } catch (error) {
    logger.error("getSourceMatrix error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// DIAGNOSTIC: Check assessment status for a region
// ============================================================
exports.diagAssessmentStatus = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  
  const region = req.query.region || 'ukraine';
  
  try {
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = marketsSnap.val() || {};
    
    const results = {
      region,
      total: 0,
      withAssessment: 0,
      withoutAssessment: 0,
      sampleWithout: [],
      sampleWith: []
    };
    
    for (const [id, market] of Object.entries(markets)) {
      results.total++;
      if (market.assessment && market.assessment.timestamp) {
        results.withAssessment++;
        if (results.sampleWith.length < 3) {
          results.sampleWith.push({
            id,
            question: market.question?.substring(0, 50),
            assessedAt: new Date(market.assessment.timestamp).toISOString(),
            probability: market.assessment.probability ?? market.assessment.assessedProbability
          });
        }
      } else {
        results.withoutAssessment++;
        if (results.sampleWithout.length < 5) {
          results.sampleWithout.push({
            id,
            question: market.question?.substring(0, 50)
          });
        }
      }
    }
    
    return res.json({ ok: true, ...results });
    
  } catch (error) {
    logger.error("diagAssessmentStatus error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// ADMIN MANAGEMENT ENDPOINTS
// ============================================================

/**
 * Bootstrap first admin - ONLY works if no admins exist yet
 * This is a one-time setup endpoint
 */
exports.bootstrapAdmin = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    // Check if any admins exist
    const adminsSnap = await db.ref("admins").once("value");
    if (adminsSnap.exists() && Object.keys(adminsSnap.val() || {}).length > 0) {
      return res.status(403).json({ 
        error: "Admins already exist. Use setAdmin endpoint with existing admin credentials." 
      });
    }
    
    // Get the authenticated user
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    
    if (!token) {
      return res.status(401).json({ error: "Authentication required. Include Bearer token." });
    }
    
    const decoded = await admin.auth().verifyIdToken(token);
    const uid = decoded.uid;
    const email = decoded.email || "";
    
    // Set this user as the first admin
    await db.ref(`admins/${uid}`).set({
      email: email,
      addedAt: Date.now(),
      addedBy: "bootstrap"
    });
    
    // Clear cache so new admin takes effect immediately
    _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
    
    logger.info(`First admin bootstrapped: ${email} (${uid})`);
    
    res.json({ 
      success: true, 
      message: "You are now an admin",
      uid: uid,
      email: email
    });
    
  } catch (error) {
    logger.error("bootstrapAdmin failed:", error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * List all admins - requires admin
 */
exports.listAdmins = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  const user = await requireAdminUser(req);
  if (!user) {
    return res.status(401).json({ error: "Admin access required" });
  }
  
  try {
    const snap = await db.ref("admins").once("value");
    const admins = snap.val() || {};
    
    const adminList = Object.entries(admins).map(([uid, data]) => ({
      uid,
      email: data.email || "(no email)",
      addedAt: data.addedAt,
      addedBy: data.addedBy
    }));
    
    res.json({ admins: adminList, count: adminList.length });
    
  } catch (error) {
    logger.error("listAdmins failed:", error);
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// STRIPE SUBSCRIPTION FUNCTIONS - READY TO ADD TO index.js
// ═══════════════════════════════════════════════════════════════

// STEP 1: Add this import at the TOP of index.js (with other requires):
// const stripe = require('stripe');

// STEP 2: Add these functions at the END of index.js (before the last closing brace if any)

// ═══════════════════════════════════════════════════════════════
// CREATE CHECKOUT SESSION
// ═══════════════════════════════════════════════════════════════
exports.createCheckoutSession = onRequest({
  secrets: ["STRIPE_SECRET_KEY"],
  cors: true,
  memory: "256MiB",
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const stripeClient = require('stripe')(process.env.STRIPE_SECRET_KEY);
    
    // Get user ID from Firebase Auth token (optional but recommended)
    let userId = null;
    let userEmail = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        userId = decodedToken.uid;
        userEmail = decodedToken.email;
      } catch (e) {
        logger.warn('Could not verify auth token:', e.message);
      }
    }
    
    // Create Stripe checkout session
    const sessionConfig = {
      payment_method_types: ['card'],
      mode: 'subscription',
      line_items: [{
        price: 'price_1Sa7MjGRTnn1Z2RERq6bM5kF',
        quantity: 1,
      }],
      success_url: 'https://altainewsrad.io/?subscription=success',
      cancel_url: 'https://altainewsrad.io/?subscription=cancelled',
      metadata: {
        firebaseUserId: userId || 'anonymous',
      },
    };
    
    // Pre-fill email if available
    if (userEmail) {
      sessionConfig.customer_email = userEmail;
    }
    
    const session = await stripeClient.checkout.sessions.create(sessionConfig);
    
    logger.info(`Checkout session created: ${session.id} for user ${userId || 'anonymous'}`);
    
    return res.json({ 
      sessionId: session.id,
      url: session.url 
    });
    
  } catch (error) {
    logger.error('Checkout session error:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// STRIPE WEBHOOK HANDLER
// ═══════════════════════════════════════════════════════════════
exports.stripeWebhook = onRequest({
  secrets: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  memory: "256MiB",
}, async (req, res) => {
  const stripeClient = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const sig = req.headers['stripe-signature'];
  
  let event;
  
  try {
    // Verify webhook signature
    event = stripeClient.webhooks.constructEvent(
      req.rawBody,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    logger.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  
  const db = getDb();
  
  // Handle the event
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const customerId = session.customer;
      const firebaseUserId = session.metadata?.firebaseUserId;
      const customerEmail = session.customer_details?.email || session.customer_email;
      
      logger.info(`✅ Checkout completed for customer ${customerId}, user ${firebaseUserId}`);
      
      // Save subscription to Firebase
      if (firebaseUserId && firebaseUserId !== 'anonymous') {
        await db.ref(`users/${firebaseUserId}/subscription`).set({
          status: 'active',
          stripeCustomerId: customerId,
          subscriptionId: session.subscription,
          plan: 'premium',
          email: customerEmail,
          startedAt: Date.now(),
        });
        logger.info(`✅ Subscription saved for user ${firebaseUserId}`);
      }
      
      // Also save by customer ID for webhook lookups
      await db.ref(`stripeCustomers/${customerId}`).set({
        firebaseUserId: firebaseUserId || null,
        email: customerEmail,
        subscriptionId: session.subscription,
        createdAt: Date.now(),
      });
      
      break;
    }
    
    case 'customer.subscription.updated': {
      const subscription = event.data.object;
      const customerId = subscription.customer;
      const status = subscription.status;
      
      logger.info(`Subscription updated: ${customerId} → ${status}`);
      
      // Find user by Stripe customer ID
      const customerSnap = await db.ref(`stripeCustomers/${customerId}`).once('value');
      const customerData = customerSnap.val();
      
      if (customerData?.firebaseUserId) {
        await db.ref(`users/${customerData.firebaseUserId}/subscription/status`).set(status);
        logger.info(`Updated status for user ${customerData.firebaseUserId}`);
      }
      break;
    }
    
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      const customerId = subscription.customer;
      
      logger.info(`Subscription cancelled: ${customerId}`);
      
      // Find user by Stripe customer ID
      const customerSnap = await db.ref(`stripeCustomers/${customerId}`).once('value');
      const customerData = customerSnap.val();
      
      if (customerData?.firebaseUserId) {
        await db.ref(`users/${customerData.firebaseUserId}/subscription`).update({
          status: 'cancelled',
          cancelledAt: Date.now(),
        });
        logger.info(`Marked cancelled for user ${customerData.firebaseUserId}`);
      }
      break;
    }
    
    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      logger.warn(`Payment failed for customer ${invoice.customer}`);
      
      // Find user and update status
      const customerSnap = await db.ref(`stripeCustomers/${invoice.customer}`).once('value');
      const customerData = customerSnap.val();
      
      if (customerData?.firebaseUserId) {
        await db.ref(`users/${customerData.firebaseUserId}/subscription`).update({
          status: 'past_due',
          lastPaymentFailed: Date.now(),
        });
      }
      break;
    }
    
    default:
      logger.info(`Unhandled event type: ${event.type}`);
  }
  
  res.json({ received: true });
});

// ═══════════════════════════════════════════════════════════════
// CHECK SUBSCRIPTION STATUS
// ═══════════════════════════════════════════════════════════════
exports.checkSubscription = onRequest({
  cors: true,
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.json({ isPremium: false, reason: 'not_authenticated' });
    }
    
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(token);
    const userId = decodedToken.uid;
    
    // Check subscription in database
    const db = getDb();
    const subSnap = await db.ref(`users/${userId}/subscription`).once('value');
    const subscription = subSnap.val();
    
    if (!subscription) {
      return res.json({ isPremium: false, reason: 'no_subscription' });
    }
    
    const isPremium = subscription.status === 'active';
    
    return res.json({
      isPremium,
      status: subscription.status,
      plan: subscription.plan,
      startedAt: subscription.startedAt,
    });
    
  } catch (error) {
    logger.error('Check subscription error:', error);
    return res.json({ isPremium: false, reason: 'error' });
  }
});

// ═══════════════════════════════════════════════════════════════
// CUSTOMER PORTAL (for managing subscription)
// ═══════════════════════════════════════════════════════════════
exports.createPortalSession = onRequest({
  secrets: ["STRIPE_SECRET_KEY"],
  cors: true,
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const stripeClient = require('stripe')(process.env.STRIPE_SECRET_KEY);
    
    // Get user
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(token);
    const userId = decodedToken.uid;
    
    // Get Stripe customer ID
    const db = getDb();
    const subSnap = await db.ref(`users/${userId}/subscription`).once('value');
    const subscription = subSnap.val();
    
    if (!subscription?.stripeCustomerId) {
      return res.status(400).json({ error: 'No subscription found' });
    }
    
    // Create portal session
    const portalSession = await stripeClient.billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      return_url: 'https://altainewsrad.io/',
    });
    
    return res.json({ url: portalSession.url });
    
  } catch (error) {
    logger.error('Portal session error:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// OPENTIMESTAMPS - BLOCKCHAIN VERIFICATION
// ============================================================
exports.timestampAssessment = timestampFunctions.timestampAssessment;
exports.verifyTimestamp = timestampFunctions.verifyTimestamp;
exports.upgradeTimestamps = timestampFunctions.upgradeTimestamps;
exports.autoUpgradeTimestamps = onSchedule({
  schedule: "0 */6 * * *",  // Every 6 hours
  timeZone: "UTC",
  timeoutSeconds: 300,
  memory: "512MiB"
}, async () => {
  try {
    logger.info("🔗 Starting automatic timestamp upgrade check");
    
    // Call the existing upgradeTimestamps function
    const result = await timestampFunctions.upgradeTimestamps();
    
    logger.info("✅ Timestamp upgrade complete", {
      checked: result?.checked || 0,
      upgraded: result?.upgraded || 0,
      stillPending: result?.stillPending || 0
    });
    
    return result;
  } catch (err) {
    logger.error("❌ Timestamp upgrade failed:", err);
    throw err;
  }
});

// ============================================================
// DIAGNOSTIC TOOLS
// ============================================================
exports.diagnoseIntelData = onRequest({
  timeoutSeconds: 60,
  memory: "256MiB",
  invoker: "public"
}, async (req, res) => {
  // Permissive CORS for admin endpoint
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const { region = 'iran' } = req.body || req.query;
    
    const results = {
      region,
      timestamp: new Date().toISOString(),
      dataSources: {}
    };
    
    // Check intel/raw/{region}
    try {
      const snap = await db.ref(`intel/raw/${region}`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['intel/raw'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['intel/raw'] = { error: e.message };
    }
    
    // Check osint_packets/{region}/packets
    try {
      const snap = await db.ref(`osint_packets/${region}/packets`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['osint_packets'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['osint_packets'] = { error: e.message };
    }
    
    // Check intelEmbeddings/ISW/{region}
    try {
      const snap = await db.ref(`intelEmbeddings/ISW/${region}`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['intelEmbeddings/ISW'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['intelEmbeddings/ISW'] = { error: e.message };
    }
    
    // Check indicators/{region}/_auto
    try {
      const snap = await db.ref(`indicators/${region}/_auto`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['indicators/_auto'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['indicators/_auto'] = { error: e.message };
    }
    
    // Check intelligence_cache/{region}
    try {
      const snap = await db.ref(`intelligence_cache/${region}`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['intelligence_cache'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['intelligence_cache'] = { error: e.message };
    }
    
    // Summary
    const totalData = Object.values(results.dataSources)
      .filter(d => d.count)
      .reduce((sum, d) => sum + d.count, 0);
    
    results.summary = {
      totalItems: totalData,
      sourcesWithData: Object.entries(results.dataSources)
        .filter(([_, d]) => d.hasData)
        .map(([name]) => name),
      recommendation: totalData < 50 
        ? 'LOW DATA - Run backfill and scrapers before assessing'
        : totalData < 200
        ? 'MODERATE DATA - Results may be unreliable'
        : 'GOOD DATA - Ready for assessment'
    };
    
    return res.json(results);
    
  } catch (error) {
    logger.error("diagnoseIntelData error:", error);
    return res.status(500).json({ error: error.message });
  }
});