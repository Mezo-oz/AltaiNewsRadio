/**
 * SHARED UTILITIES MODULE
 * Common functions used across all other modules
 */

const admin = require("firebase-admin");

// Initialize admin immediately if not already done
if (!admin.apps.length) {
  admin.initializeApp({
    databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com"
  });
}

// ============================================================
// REDIS CACHING (Upstash)
// ============================================================

let _redis = null;

function getRedis() {
  if (!_redis) {
    // Check if Redis is configured
    if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
      // Return null if not configured - caching will be skipped
      return null;
    }
    
    const { Redis } = require('@upstash/redis');
    _redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN
    });
  }
  return _redis;
}

/**
 * Get a value from cache or fetch it
 * @param {string} key - Cache key
 * @param {Function} fetcher - Async function to get fresh data
 * @param {number} ttlSeconds - Cache TTL in seconds (default 5 min)
 * @returns {Promise<any>} - Cached or fresh data
 */
async function cachedGet(key, fetcher, ttlSeconds = 300) {
  const redis = getRedis();
  
  // If Redis not configured, just call fetcher
  if (!redis) {
    return await fetcher();
  }
  
  try {
    // Try to get from cache
    const cached = await redis.get(key);
    if (cached !== null) {
      // Upstash auto-parses JSON
      return cached;
    }
    
    // Cache miss - fetch fresh data
    const fresh = await fetcher();
    
    // Store in cache (fire and forget)
    redis.setex(key, ttlSeconds, JSON.stringify(fresh)).catch(err => {
      console.warn('Redis cache set failed:', err.message);
    });
    
    return fresh;
  } catch (err) {
    console.warn('Redis cache error, falling back to fetcher:', err.message);
    return await fetcher();
  }
}

/**
 * Invalidate a cache key
 * @param {string} key - Cache key to invalidate
 */
async function cacheInvalidate(key) {
  const redis = getRedis();
  if (!redis) return;
  
  try {
    await redis.del(key);
  } catch (err) {
    console.warn('Redis cache invalidate failed:', err.message);
  }
}

/**
 * Invalidate all keys matching a pattern
 * @param {string} pattern - Pattern to match (e.g., "snapshot:*")
 */
async function cacheInvalidatePattern(pattern) {
  const redis = getRedis();
  if (!redis) return;
  
  try {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (err) {
    console.warn('Redis cache invalidate pattern failed:', err.message);
  }
}

// ============================================================
// BATCH PROCESSING UTILITIES
// ============================================================

/**
 * Process items in batches with concurrency control
 * @param {Array} items - Items to process
 * @param {Function} processor - Async function to process each item
 * @param {Object} options - { concurrency: 3, delayMs: 500, onProgress: fn }
 * @returns {Promise<Array>} - Results array with { item, result, error }
 */
async function batchProcess(items, processor, options = {}) {
  const { 
    concurrency = 3, 
    delayMs = 500,
    onProgress = null 
  } = options;
  
  const results = [];
  let completed = 0;
  
  // Process in chunks
  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    
    const chunkResults = await Promise.all(
      chunk.map(async (item) => {
        try {
          const result = await processor(item);
          return { item, result, error: null };
        } catch (error) {
          console.error(`Batch item failed:`, error.message);
          return { item, result: null, error: error.message };
        }
      })
    );
    
    results.push(...chunkResults);
    completed += chunk.length;
    
    if (onProgress) {
      onProgress({ completed, total: items.length, percent: Math.round(completed / items.length * 100) });
    }
    
    // Delay between chunks (not after last chunk)
    if (i + concurrency < items.length && delayMs > 0) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  
  return results;
}

/**
 * Batch OpenAI chat completions with rate limiting
 * @param {Object} openai - OpenAI client
 * @param {Array} prompts - Array of { messages, model?, temperature? }
 * @param {Object} options - { concurrency: 3, delayMs: 500 }
 * @returns {Promise<Array>} - Array of completion results
 */
async function batchOpenAICalls(openai, prompts, options = {}) {
  const { 
    concurrency = 3, 
    delayMs = 500,
    defaultModel = 'gpt-4o-mini',
    defaultTemperature = 0.3
  } = options;
  
  return batchProcess(
    prompts,
    async (prompt) => {
      const response = await openai.chat.completions.create({
        model: prompt.model || defaultModel,
        messages: prompt.messages,
        temperature: prompt.temperature ?? defaultTemperature,
        max_tokens: prompt.max_tokens || 2000
      });
      return response.choices[0].message.content;
    },
    { concurrency, delayMs }
  );
}

// ============================================================
// LAZY LOADING - Prevents deployment timeout
// ============================================================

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
// SECURITY CONFIGURATION
// ============================================================

const CONFIG = {
  MAX_QUERY_RESULTS: 500,
  MAX_EMBEDDING_SEARCH: 100,
  MAX_OPENAI_TOKENS_PER_REQUEST: 4000,
  MAX_REQUESTS_PER_MINUTE: 60,
  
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
  
  BLOCKED_URL_PATTERNS: [
    /^file:/i,
    /^ftp:/i,
    /^gopher:/i,
    /localhost/i,
    /127\.\d+\.\d+\.\d+/,
    /\[::1\]/,
    /169\.254\.\d+\.\d+/,
    /10\.\d+\.\d+\.\d+/,
    /172\.(1[6-9]|2\d|3[01])\.\d+\.\d+/,
    /192\.168\.\d+\.\d+/,
    /metadata\.google/i,
    /metadata\.aws/i
  ]
};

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

async function safeChatCompletion(messages, options = {}) {
  checkOpenAIRateLimit();
  
  const openai = getOpenAI();
  
  const maxTokens = Math.min(
    options.max_tokens || CONFIG.MAX_OPENAI_TOKENS_PER_REQUEST,
    CONFIG.MAX_OPENAI_TOKENS_PER_REQUEST
  );
  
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
  
  if (response.usage) {
    openaiUsage.tokenCount += response.usage.total_tokens || 0;
  }
  
  return response;
}

async function safeEmbedding(text, model = "text-embedding-3-small") {
  checkOpenAIRateLimit();
  
  const openai = getOpenAI();
  const truncatedText = text.substring(0, 8000);
  
  openaiUsage.requestCount++;
  
  const response = await openai.embeddings.create({
    model,
    input: truncatedText
  });
  
  return response.data[0].embedding;
}

// ============================================================
// CORS HELPER FUNCTIONS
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

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
  } 
  else if (origin && process.env.NODE_ENV !== 'production' && DEV_ORIGINS.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
  }
  
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept');
  res.set('Access-Control-Max-Age', '86400');
}

function setCorsHeadersPublic(req, res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
}

// ============================================================
// ADMIN SECURITY
// ============================================================

let _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
const ADMIN_CACHE_TTL = 5 * 60 * 1000;

async function getAdminData() {
  const now = Date.now();
  
  if (_adminCache.emails.size > 0 && (now - _adminCache.lastFetch) < ADMIN_CACHE_TTL) {
    return _adminCache;
  }
  
  try {
    const snap = await getDb().ref('admins').once('value');
    const admins = snap.val() || {};
    
    const emails = new Set();
    const uids = new Set();
    
    for (const [uid, data] of Object.entries(admins)) {
      uids.add(uid);
      if (data.email) {
        emails.add(data.email.toLowerCase());
      }
    }
    
    _adminCache = { emails, uids, lastFetch: now };
    return _adminCache;
  } catch (e) {
    console.error('Failed to fetch admin list:', e);
    return _adminCache;
  }
}

async function isAdmin(uidOrEmail) {
  const { emails, uids } = await getAdminData();
  
  if (uids.has(uidOrEmail)) return true;
  if (emails.has(uidOrEmail.toLowerCase())) return true;
  
  return false;
}

async function requireAdmin(req, res) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  
  if (!token) {
    res.status(401).json({ error: 'No auth token' });
    return null;
  }
  
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    
    if (!decoded.uid) {
      res.status(401).json({ error: 'Invalid token' });
      return null;
    }
    
    const adminCheck = await isAdmin(decoded.uid) || await isAdmin(decoded.email || '');
    
    if (!adminCheck) {
      res.status(403).json({ error: 'Not an admin' });
      return null;
    }
    
    return decoded;
  } catch (e) {
    res.status(401).json({ error: 'Token verification failed' });
    return null;
  }
}

// Full admin user check (returns decoded token or null, doesn't send response)
async function requireAdminUser(req) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (!token) {
    return null;
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    const email = (decoded.email || "").toLowerCase();
    const uid = decoded.uid;
    
    // Check admin claim first
    if (decoded.admin === true) {
      return decoded;
    }
    
    // Check if UID or email is admin
    if (await isAdmin(uid) || await isAdmin(email)) {
      return decoded;
    }

    return null;
  } catch (err) {
    return null;
  }
}

// ============================================================
// COMMON HELPER FUNCTIONS
// ============================================================

function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    magA += vecA[i] * vecA[i];
    magB += vecB[i] * vecB[i];
  }
  magA = Math.sqrt(magA);
  magB = Math.sqrt(magB);
  return magA && magB ? dot / (magA * magB) : 0;
}

function calculateBrierScore(probability, outcome) {
  const prob = probability / 100;
  const outcomeValue = outcome ? 1 : 0;
  return Math.pow(prob - outcomeValue, 2);
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 100);
}

// Record ingestion heartbeat
async function recordIngestionSuccess(sourceId, details = {}) {
  const db = getDb();
  const now = Date.now();
  const today = new Date().toISOString().split('T')[0];
  
  const update = {
    lastSuccessAt: now,
    lastSuccessDetails: {
      ...details,
      timestamp: now
    }
  };
  
  await db.ref(`ingestionStatus/${sourceId}`).update(update);
  await db.ref(`ingestionStatus/${sourceId}/dailyCounts/${today}`).transaction(current => (current || 0) + (details.packetCount || 1));
  
  return update;
}

async function recordIngestionError(sourceId, error) {
  const db = getDb();
  const now = Date.now();
  const today = new Date().toISOString().split('T')[0];
  
  await db.ref(`ingestionStatus/${sourceId}`).update({
    lastErrorAt: now,
    lastErrorMessage: error.message || String(error)
  });
  
  await db.ref(`ingestionStatus/${sourceId}/errorCounts/${today}`).transaction(current => (current || 0) + 1);
}

// ============================================================
// EMBEDDING HELPERS
// ============================================================

async function embedText(text) {
  const openai = getOpenAI();
  const resp = await openai.embeddings.create({
    model: "text-embedding-3-large",
    input: text
  });
  return resp.data[0].embedding;
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  // Firebase
  admin,
  getDb,
  db,
  
  // Lazy loaders
  getOpenAI,
  getOpenAIClass,
  getAxios,
  axios,
  getCheerio,
  cheerio,
  getIndicatorLibrary,
  INDICATOR_LIBRARY,
  MARKET_INDICATOR_TEMPLATES,
  
  // Config
  CONFIG,
  
  // OpenAI helpers
  safeChatCompletion,
  safeEmbedding,
  openaiUsage,
  checkOpenAIRateLimit,
  
  // CORS
  setCorsHeaders,
  setCorsHeadersPublic,
  ALLOWED_ORIGINS,
  DEV_ORIGINS,
  
  // Admin
  getAdminData,
  isAdmin,
  requireAdmin,
  requireAdminUser,
  
  // Helpers
  cosineSimilarity,
  calculateBrierScore,
  slugify,
  embedText,
  recordIngestionSuccess,
  recordIngestionError,
  
  // Redis caching
  getRedis,
  cachedGet,
  cacheInvalidate,
  cacheInvalidatePattern,
  
  // Batch processing
  batchProcess,
  batchOpenAICalls
};
