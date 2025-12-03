// ============================================================
// scrapers.js - Enhanced Intelligence Scraping with Source Matrix
// Version 2.0 - Adds Reuters/AP, event dating, source tracking
// ============================================================

const axios = require("axios");
const cheerio = require("cheerio");
const admin = require("firebase-admin");
const { logger } = require("firebase-functions");
const { INDICATOR_LIBRARY } = require('./indicator-library');

// ============================================================
// TELEGRAM CHANNEL CONFIGURATION
// Default channels - can be modified via admin dashboard
// ============================================================

const DEFAULT_TELEGRAM_CHANNELS = {
  // Pro-Russian / Russian Official
  "rybar": {
    name: "Rybar",
    region: "ukraine",
    reliability: 0.55,
    bias: "pro-russian",
    biasDirection: -0.8,
    category: "osint",
    language: "ru",
    active: true
  },
  "dva_majors": {
    name: "Dva Majora (Two Majors)",
    region: "ukraine",
    reliability: 0.50,
    bias: "pro-russian",
    biasDirection: -0.9,
    category: "milblogger",
    language: "ru",
    active: true
  },
  "motopatriot78": {
    name: "Motopatriot",
    region: "ukraine",
    reliability: 0.45,
    bias: "pro-russian",
    biasDirection: -0.9,
    category: "milblogger",
    language: "ru",
    active: true
  },
  "philologist_zov": {
    name: "Philologist Z",
    region: "ukraine",
    reliability: 0.45,
    bias: "pro-russian",
    biasDirection: -0.9,
    category: "milblogger",
    language: "ru",
    active: true
  },
  "voin_dv": {
    name: "Voin DV",
    region: "ukraine",
    reliability: 0.50,
    bias: "pro-russian",
    biasDirection: -0.8,
    category: "milblogger",
    language: "ru",
    active: true
  },
  "mod_russia": {
    name: "Russia Ministry of Defense",
    region: "ukraine",
    reliability: 0.30,
    bias: "pro-russian",
    biasDirection: -1.0,
    category: "government",
    language: "ru",
    active: true,
    useForOfficialPositionsOnly: true
  },
  "tass_agency": {
    name: "TASS",
    region: "ukraine",
    reliability: 0.40,
    bias: "pro-russian",
    biasDirection: -1.0,
    category: "state_media",
    language: "ru",
    active: true,
    useForOfficialPositionsOnly: true
  },
  
  // Pro-Ukrainian / Ukrainian Official
  "GeneralStaffZSU": {
    name: "General Staff of Ukraine",
    region: "ukraine",
    reliability: 0.45,
    bias: "pro-ukraine",
    biasDirection: 1.0,
    category: "government",
    language: "uk",
    active: true,
    useForOfficialPositionsOnly: true
  },
  "ButusovPlus": {
    name: "Yuri Butusov",
    region: "ukraine",
    reliability: 0.65,
    bias: "pro-ukraine",
    biasDirection: 0.7,
    category: "journalist",
    language: "uk",
    active: true
  },
  "zvizdecmanhustu": {
    name: "Zvizdec Manhustu",
    region: "ukraine",
    reliability: 0.55,
    bias: "pro-ukraine",
    biasDirection: 0.6,
    category: "osint",
    language: "uk",
    active: true
  },
  
  // Neutral / Independent
  "milinfolive": {
    name: "Military Informant",
    region: "ukraine",
    reliability: 0.60,
    bias: "neutral",
    biasDirection: -0.2,
    category: "aggregator",
    language: "ru",
    active: true
  },
  "astrapress": {
    name: "Astra Press",
    region: "ukraine",
    reliability: 0.70,
    bias: "anti-kremlin",
    biasDirection: 0.4,
    category: "independent",
    language: "ru",
    active: true
  }
};

// Get Telegram channels from database or use defaults
async function getTelegramChannels() {
  try {
    const db = admin.database();
    const snapshot = await db.ref('config/telegram_channels').once('value');
    const channels = snapshot.val();
    
    if (channels && Object.keys(channels).length > 0) {
      return channels;
    }
  } catch (error) {
    logger.warn('Could not load Telegram channels from DB, using defaults:', error.message);
  }
  
  return DEFAULT_TELEGRAM_CHANNELS;
}

// ============================================================
// SOURCE RELIABILITY MATRIX
// Central config for all intelligence sources
// ============================================================

const SOURCE_MATRIX = {
  // === TIER 1: Wire Services (High reliability, neutral) ===
  REUTERS: {
    name: "Reuters",
    reliability: 0.90,
    bias: "neutral",
    biasDirection: 0, // -1 = pro-Russia, 0 = neutral, 1 = pro-West
    category: "wire_service",
    strengths: ["fast breaking news", "global coverage", "fact-checked"],
    weaknesses: ["limited analysis depth"],
    predictionTracking: true
  },
  AP: {
    name: "Associated Press",
    reliability: 0.90,
    bias: "neutral",
    biasDirection: 0,
    category: "wire_service",
    strengths: ["verified reporting", "global correspondents"],
    weaknesses: ["limited analysis"],
    predictionTracking: true
  },
  AFP: {
    name: "Agence France-Presse",
    reliability: 0.85,
    bias: "neutral",
    biasDirection: 0,
    category: "wire_service",
    strengths: ["European coverage", "fast"],
    weaknesses: ["less US focus"],
    predictionTracking: true
  },

  // === TIER 2: Think Tanks (High reliability, acknowledged bias) ===
  ISW: {
    name: "Institute for Study of War",
    reliability: 0.75,  // Reduced from implicit 0.8 - good analysis but pro-Western
    bias: "pro-western",
    biasDirection: 0.6, // Moderately pro-West
    category: "think_tank",
    strengths: ["detailed military analysis", "maps", "consistent methodology"],
    weaknesses: ["pro-Ukraine framing", "sometimes overly optimistic on Ukraine", "US-funded"],
    predictionTracking: true,
    historicalAccuracy: null // Will be computed from prediction tracking
  },
  CSIS: {
    name: "Center for Strategic & International Studies",
    reliability: 0.80,
    bias: "pro-western",
    biasDirection: 0.5,
    category: "think_tank",
    strengths: ["policy analysis", "expert network"],
    weaknesses: ["US-centric", "establishment view"],
    predictionTracking: true
  },
  IISS: {
    name: "International Institute for Strategic Studies",
    reliability: 0.82,
    bias: "pro-western",
    biasDirection: 0.4,
    category: "think_tank",
    strengths: ["military balance data", "European perspective"],
    weaknesses: ["slow updates"],
    predictionTracking: true
  },

  // === TIER 3: OSINT / Independent ===
  CIT: {
    name: "Conflict Intelligence Team",
    reliability: 0.70,
    bias: "pro-ukraine",
    biasDirection: 0.7,
    category: "osint",
    strengths: ["visual verification", "equipment tracking"],
    weaknesses: ["anti-Russia focus", "limited strategic analysis"],
    predictionTracking: true
  },
  ORYX: {
    name: "Oryx Equipment Losses",
    reliability: 0.85, // Very high for equipment counts
    bias: "neutral",
    biasDirection: 0.2, // Slight pro-Ukraine in coverage
    category: "osint",
    strengths: ["verified equipment losses", "photographic evidence"],
    weaknesses: ["only covers visual confirms - undercount both sides"],
    predictionTracking: false // Doesn't make predictions
  },

  // === TIER 4: Russian/Pro-Russian Sources ===
  RYBAR: {
    name: "Rybar Telegram",
    reliability: 0.55,
    bias: "pro-russian",
    biasDirection: -0.8,
    category: "osint",
    strengths: ["Russian military perspective", "fast tactical updates"],
    weaknesses: ["propaganda elements", "exaggerates Ukraine losses", "downplays Russia losses"],
    predictionTracking: true
  },
  TASS: {
    name: "TASS Russian News Agency",
    reliability: 0.40, // State media - low for facts, useful for official positions
    bias: "pro-russian",
    biasDirection: -1.0,
    category: "state_media",
    strengths: ["official Russian government positions"],
    weaknesses: ["state propaganda", "unreliable casualty/territory claims"],
    predictionTracking: false,
    useForOfficialPositionsOnly: true
  },
  
  // === TIER 5: Social Media / Unverified ===
  TELEGRAM: {
    name: "Telegram Channels",
    reliability: 0.35,
    bias: "varies",
    biasDirection: 0,
    category: "social_media",
    strengths: ["fast", "ground-level reports"],
    weaknesses: ["unverified", "propaganda mixed in", "fog of war"],
    predictionTracking: false
  },
  TWITTER: {
    name: "Twitter/X OSINT",
    reliability: 0.40,
    bias: "varies",
    biasDirection: 0,
    category: "social_media",
    strengths: ["real-time", "wide network"],
    weaknesses: ["misinformation", "needs verification"],
    predictionTracking: false
  },

  // === Official Sources ===
  US_DOD: {
    name: "US Department of Defense",
    reliability: 0.75, // Reliable for US policy, biased on assessments
    bias: "pro-western",
    biasDirection: 0.8,
    category: "government",
    strengths: ["official US military position", "intelligence access"],
    weaknesses: ["political messaging", "not always transparent"],
    predictionTracking: true
  },
  UK_MOD: {
    name: "UK Ministry of Defence",
    reliability: 0.70,
    bias: "pro-western",
    biasDirection: 0.7,
    category: "government",
    strengths: ["daily intelligence updates", "consistent format"],
    weaknesses: ["pro-Ukraine framing", "sometimes overly optimistic"],
    predictionTracking: true
  },
  UKRAINE_MOD: {
    name: "Ukraine Ministry of Defence",
    reliability: 0.45, // Low for enemy casualty claims
    bias: "pro-ukraine",
    biasDirection: 1.0,
    category: "government",
    strengths: ["Ukrainian official position"],
    weaknesses: ["inflated enemy casualty claims", "propaganda elements"],
    predictionTracking: false,
    useForOfficialPositionsOnly: true
  },
  RUSSIA_MOD: {
    name: "Russia Ministry of Defence",
    reliability: 0.30, // Very low - known to misrepresent
    bias: "pro-russian",
    biasDirection: -1.0,
    category: "government",
    strengths: ["Russian official position only"],
    weaknesses: ["systematic misinformation", "fake casualty claims"],
    predictionTracking: false,
    useForOfficialPositionsOnly: true
  },

  // === TIER 6: Quality News Sources ===
  BBC: {
    name: "BBC News",
    reliability: 0.85,
    bias: "neutral",
    biasDirection: 0.2, // Slight Western lean
    category: "news_agency",
    strengths: ["global coverage", "fact-checked", "on-ground reporters"],
    weaknesses: ["can be slow on breaking news"],
    predictionTracking: true
  },
  AXIOS: {
    name: "Axios",
    reliability: 0.80,
    bias: "neutral",
    biasDirection: 0.2,
    category: "news_agency",
    strengths: ["concise analysis", "US policy focus", "fast"],
    weaknesses: ["US-centric", "less international depth"],
    predictionTracking: true
  },
  BLOOMBERG: {
    name: "Bloomberg",
    reliability: 0.85,
    bias: "neutral",
    biasDirection: 0.3,
    category: "financial_news",
    strengths: ["economic data", "market impact analysis", "global finance"],
    weaknesses: ["paywalled", "business focus"],
    predictionTracking: true
  },
  WSJ: {
    name: "Wall Street Journal",
    reliability: 0.82,
    bias: "center-right",
    biasDirection: 0.4,
    category: "financial_news",
    strengths: ["investigative journalism", "business analysis", "policy depth"],
    weaknesses: ["paywalled", "US business focus"],
    predictionTracking: true
  },
  ALJAZEERA: {
    name: "Al Jazeera",
    reliability: 0.70,
    bias: "pro-arab",
    biasDirection: -0.3, // Different axis - pro-Arab/Palestinian
    category: "news_agency",
    strengths: ["Middle East expertise", "Arab perspective", "on-ground Gaza/Yemen"],
    weaknesses: ["Qatar-funded", "anti-Israel bias on Gaza coverage"],
    predictionTracking: true
  },
  SCMP: {
    name: "South China Morning Post",
    reliability: 0.72,
    bias: "pro-china",
    biasDirection: -0.4, // Pro-China on sensitive topics
    category: "news_agency",
    strengths: ["China/Asia expertise", "English-language China coverage"],
    weaknesses: ["owned by Alibaba", "self-censors on sensitive topics"],
    predictionTracking: true
  },
  MEDUZA: {
    name: "Meduza",
    reliability: 0.78,
    bias: "anti-kremlin",
    biasDirection: 0.5, // Anti-Putin, pro-democracy
    category: "independent_media",
    strengths: ["independent Russian journalism", "Kremlin insider leaks", "Russian domestic politics"],
    weaknesses: ["exiled - limited ground access", "anti-Kremlin framing"],
    predictionTracking: true
  },
  KYIV_INDEPENDENT: {
    name: "Kyiv Independent",
    reliability: 0.68,
    bias: "pro-ukraine",
    biasDirection: 0.8,
    category: "independent_media",
    strengths: ["on-ground Ukraine reporting", "Ukrainian perspective"],
    weaknesses: ["pro-Ukraine bias", "can overstate Ukrainian successes"],
    predictionTracking: true
  },

  // === TIER 7: Data Feeds (Non-news) ===
  OIL_PRICES: {
    name: "Oil Price Data",
    reliability: 0.99, // Market data is factual
    bias: "neutral",
    biasDirection: 0,
    category: "market_data",
    strengths: ["real-time prices", "objective data"],
    weaknesses: ["no analysis"],
    predictionTracking: false
  },
  WEATHER: {
    name: "Weather Data",
    reliability: 0.95,
    bias: "neutral",
    biasDirection: 0,
    category: "environmental_data",
    strengths: ["affects military operations", "objective"],
    weaknesses: ["forecasts can be wrong"],
    predictionTracking: false
  }
};

// Get source config with defaults
function getSourceConfig(sourceName) {
  const normalized = sourceName.toUpperCase().replace(/[^A-Z]/g, '_');
  return SOURCE_MATRIX[normalized] || {
    name: sourceName,
    reliability: 0.50,
    bias: "unknown",
    biasDirection: 0,
    category: "unknown",
    strengths: [],
    weaknesses: [],
    predictionTracking: false
  };
}

// Calculate adjusted reliability based on claim type
function getAdjustedReliability(sourceName, claimType) {
  const config = getSourceConfig(sourceName);
  let reliability = config.reliability;
  
  // Adjust based on claim type and source bias
  if (claimType === 'enemy_casualties' && Math.abs(config.biasDirection) > 0.5) {
    reliability *= 0.6; // Heavily discount enemy casualty claims from biased sources
  }
  if (claimType === 'own_casualties' && Math.abs(config.biasDirection) > 0.5) {
    reliability *= 0.7; // Also discount own casualty claims (usually undercounted)
  }
  if (claimType === 'territorial_control') {
    // Cross-reference needed - discount single-source claims
    reliability *= 0.8;
  }
  if (claimType === 'official_statement' && config.useForOfficialPositionsOnly) {
    reliability = 0.95; // High reliability for what they officially say (not if it's true)
  }
  
  return Math.max(0.1, Math.min(0.95, reliability));
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * BULLETPROOF RETRY WRAPPER
 * Wraps any async function with retry logic, exponential backoff, and error logging
 */
async function withRetry(fn, options = {}) {
  const {
    maxRetries = 3,
    initialDelayMs = 1000,
    maxDelayMs = 30000,
    backoffMultiplier = 2,
    operationName = 'operation',
    onRetry = null
  } = options;
  
  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      const isRetryable = 
        error.code === 'ECONNRESET' ||
        error.code === 'ETIMEDOUT' ||
        error.code === 'ENOTFOUND' ||
        error.code === 'EAI_AGAIN' ||
        error.message?.includes('timeout') ||
        error.message?.includes('ECONNREFUSED') ||
        error.message?.includes('socket hang up') ||
        error.message?.includes('network') ||
        error.response?.status >= 500 ||
        error.response?.status === 429;
      
      if (!isRetryable || attempt === maxRetries) {
        logger.error(`${operationName} failed after ${attempt} attempts:`, error.message);
        throw error;
      }
      
      const delay = Math.min(initialDelayMs * Math.pow(backoffMultiplier, attempt - 1), maxDelayMs);
      logger.warn(`${operationName} attempt ${attempt} failed, retrying in ${delay}ms:`, error.message);
      
      if (onRetry) {
        onRetry(attempt, error, delay);
      }
      
      await sleep(delay);
    }
  }
  
  throw lastError;
}

/**
 * Safe fetch wrapper with timeout and retry
 */
async function safeFetch(url, options = {}) {
  const { timeout = 30000, ...fetchOptions } = options;
  
  return withRetry(async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
      const response = await fetch(url, {
        ...fetchOptions,
        signal: controller.signal
      });
      
      if (!response.ok && response.status >= 500) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }, {
    maxRetries: 3,
    operationName: `fetch ${url.substring(0, 50)}...`
  });
}

function chunkText(text, maxLength = 1500) {
  const chunks = [];
  const sentences = text.split(/[.!?]+/);
  let currentChunk = "";
  
  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length < maxLength) {
      currentChunk += sentence + ". ";
    } else {
      if (currentChunk) chunks.push(currentChunk.trim());
      currentChunk = sentence + ". ";
    }
  }
  
  if (currentChunk) chunks.push(currentChunk.trim());
  return chunks;
}

async function createEmbedding(text, openai) {
  const response = await openai.embeddings.create({
    model: "text-embedding-3-large",
    input: text
  });
  return response.data[0].embedding;
}

// ============================================================
// EVENT DATE EXTRACTION
// Extract WHEN events happened, not just when we scraped them
// ============================================================

async function extractEventDates(text, reportDate, openai) {
  const prompt = `Analyze this intelligence report and extract the dates when events actually occurred.

REPORT DATE: ${reportDate}
REPORT TEXT:
"""
${text.substring(0, 3000)}
"""

For each distinct event mentioned, extract:
1. What happened (brief description)
2. When it happened (specific date if mentioned, or relative like "yesterday", "last week")
3. Confidence in the date (high/medium/low)

Return JSON:
{
  "events": [
    {
      "description": "Russian forces captured village X",
      "eventDate": "2024-11-28",
      "dateConfidence": "high",
      "dateSource": "explicitly stated in text"
    },
    {
      "description": "Ukrainian counterattack near Y",
      "eventDate": "2024-11-27",
      "dateConfidence": "medium", 
      "dateSource": "mentioned as 'yesterday'"
    }
  ],
  "overallTimeframe": "2024-11-27 to 2024-11-28",
  "mostRecentEvent": "2024-11-28"
}

If no specific dates can be determined, use the report date as eventDate with dateConfidence: "low".
Return ONLY valid JSON.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: 1000
    });

    const raw = response.choices[0].message.content.trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (error) {
    logger.warn('Event date extraction failed:', error.message);
  }
  
  // Fallback
  return {
    events: [],
    overallTimeframe: reportDate,
    mostRecentEvent: reportDate
  };
}

// ============================================================
// PREDICTION EXTRACTION & TRACKING
// Track what sources predict and if they come true
// ============================================================

async function extractPredictions(text, sourceName, openai) {
  const prompt = `Analyze this intelligence report and extract any PREDICTIONS or ASSESSMENTS about future events.

SOURCE: ${sourceName}
TEXT:
"""
${text.substring(0, 3000)}
"""

Look for statements like:
- "Russia is likely to..."
- "Ukraine will probably..."
- "We assess that..."
- "Expected to occur by..."
- "Unlikely to succeed"

For each prediction found, extract:
1. The prediction (what they claim will/won't happen)
2. The predicted timeframe (when they expect it)
3. Their confidence level
4. Whether it's about a Polymarket-relevant outcome

Return JSON:
{
  "predictions": [
    {
      "prediction": "Russia will capture Bakhmut by end of month",
      "predictedOutcome": "russian_territorial_gain",
      "timeframe": "by 2024-11-30",
      "sourceConfidence": "likely",
      "polymarketRelevant": true,
      "relevantMarkets": ["russia-captures-bakhmut"]
    }
  ]
}

If no predictions found, return { "predictions": [] }
Return ONLY valid JSON.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: 1000
    });

    const raw = response.choices[0].message.content.trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (error) {
    logger.warn('Prediction extraction failed:', error.message);
  }
  
  return { predictions: [] };
}

// Save prediction for tracking
async function savePrediction(prediction, sourceName, region, reportUrl) {
  const db = admin.database();
  const timestamp = Date.now();
  const predictionId = `${timestamp}_${Math.random().toString(36).substr(2, 6)}`;
  
  await db.ref(`predictions/${region}/${predictionId}`).set({
    ...prediction,
    sourceName,
    sourceReliability: getSourceConfig(sourceName).reliability,
    sourceImportance: getSourceConfig(sourceName).importance || 0.5,
    reportUrl,
    extractedAt: timestamp,
    status: 'pending', // pending | correct | incorrect | expired
    resolvedAt: null,
    resolution: null
  });
  
  return predictionId;
}

// ============================================================
// REUTERS SCRAPER (via Google News RSS as proxy)
// ============================================================

async function scrapeReuters(region, maxReports = 10) {
  return withRetry(async () => {
    const reports = [];
    
    const regionQueries = {
      ukraine: 'Ukraine+war+Russia',
      gaza: 'Gaza+Israel+Hamas',
      israel: 'Israel+military',
      china: 'China+Taiwan+military',
      iran: 'Iran+nuclear+military',
      syria: 'Syria+conflict',
      yemen: 'Yemen+Houthi',
      south_korea: 'North+Korea+South+Korea'
    };
    
    const query = regionQueries[region] || region;
    
    // Use Google News RSS filtered for Reuters
    const rssUrl = `https://news.google.com/rss/search?q=${query}+site:reuters.com&hl=en-US&gl=US&ceid=US:en`;
    
    const response = await axios.get(rssUrl, {
      headers: { 
        'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)',
        'Accept': 'application/rss+xml'
      },
      timeout: 30000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      // Only include actual Reuters links
      if (link.includes('reuters.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'REUTERS',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
    // Fetch full content for each article (with individual retry)
    for (const report of reports) {
      try {
        await withRetry(async () => {
          const response = await axios.get(report.url, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            timeout: 20000
          });
          
          const $ = cheerio.load(response.data);
          
          // Reuters article content selectors
          const content = $('article').text().trim() ||
                         $('[data-testid="paragraph"]').map((_, el) => $(el).text()).get().join(' ') ||
                         $('.article-body').text().trim();
          
          report.content = content.substring(0, 10000);
        }, {
          maxRetries: 2,
          operationName: `fetch Reuters article`
        });
        
        await sleep(1000);
        
      } catch (error) {
        logger.warn(`Failed to fetch Reuters article ${report.url}:`, error.message);
        report.content = report.summary; // Fall back to RSS description
      }
    }
    
    return reports.filter(r => r.content && r.content.length > 100);
  }, {
    maxRetries: 3,
    operationName: `scrapeReuters(${region})`
  });
}

// ============================================================
// ASSOCIATED PRESS SCRAPER
// ============================================================

async function scrapeAP(region, maxReports = 10) {
  return withRetry(async () => {
    const reports = [];
    
    const regionQueries = {
      ukraine: 'Ukraine+Russia+war',
      gaza: 'Gaza+Israel',
      israel: 'Israel+military',
      china: 'China+Taiwan',
      iran: 'Iran+nuclear',
      syria: 'Syria+conflict',
      yemen: 'Yemen+Houthi'
    };
    
    const query = regionQueries[region] || region;
    
    // Use Google News RSS filtered for AP
    const rssUrl = `https://news.google.com/rss/search?q=${query}+site:apnews.com&hl=en-US&gl=US&ceid=US:en`;
    
    const response = await axios.get(rssUrl, {
      headers: { 
        'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)',
        'Accept': 'application/rss+xml'
      },
      timeout: 30000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('apnews.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'AP',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
    // Fetch full content (with individual retry)
    for (const report of reports) {
      try {
        await withRetry(async () => {
          const response = await axios.get(report.url, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            timeout: 20000
          });
          
          const $ = cheerio.load(response.data);
          
          // AP article selectors
          const content = $('article').text().trim() ||
                         $('.RichTextStoryBody').text().trim() ||
                         $('[data-key="article-body"]').text().trim();
          
          report.content = content.substring(0, 10000);
        }, {
          maxRetries: 2,
          operationName: `fetch AP article`
        });
        
        await sleep(1000);
        
      } catch (error) {
        logger.warn(`Failed to fetch AP article ${report.url}:`, error.message);
        report.content = report.summary;
      }
    }
    
    return reports.filter(r => r.content && r.content.length > 100);
  }, {
    maxRetries: 3,
    operationName: `scrapeAP(${region})`
  });
}

// ============================================================
// UK MOD DAILY INTELLIGENCE UPDATE SCRAPER
// ============================================================

async function scrapeUKMod(maxReports = 10) {
  const reports = [];
  const baseUrl = 'https://twitter.com/DefenceHQ'; // They post daily updates
  
  // Alternative: scrape from gov.uk
  const govUrl = 'https://www.gov.uk/government/news?departments%5B%5D=ministry-of-defence';
  
  try {
    const response = await axios.get(govUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data);
    
    $('li.gem-c-document-list__item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('a.govuk-link').text().trim();
      const link = $(item).find('a.govuk-link').attr('href');
      const date = $(item).find('time').attr('datetime');
      
      // Only include intelligence-related updates
      if (title.toLowerCase().includes('intelligence') || 
          title.toLowerCase().includes('ukraine') ||
          title.toLowerCase().includes('russia')) {
        reports.push({
          title,
          url: link.startsWith('http') ? link : `https://www.gov.uk${link}`,
          date: date || new Date().toISOString(),
          source: 'UK_MOD',
          region: 'ukraine',
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
  } catch (error) {
    logger.error('Error scraping UK MoD:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      report.content = $('.govspeak').text().trim() || $('article').text().trim();
      
      await sleep(1000);
    } catch (error) {
      logger.warn(`Failed to fetch UK MoD article:`, error.message);
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 50);
}

// ============================================================
// ISW SCRAPER (UPDATED with source matrix)
// ============================================================

async function scrapeISW(region, maxReports = 10) {
  const reports = [];
  
  const configs = {
    russia_ukraine: {
      urlPattern: /russian-offensive-campaign-assessment|russia.*ukraine|ukraine/i,
      region: "ukraine",
      tags: ["Russia", "Ukraine", "ISW", "Military Analysis"]
    },
    china: {
      urlPattern: /china|taiwan|indo-pacific/i,
      region: "china",
      tags: ["China", "Taiwan", "ISW", "Strategic Analysis"]
    },
    iran: {
      urlPattern: /iran-update|iran.*proxies/i,
      region: "iran",
      tags: ["Iran", "Middle East", "ISW", "Military Analysis"]
    }
  };
  
  const config = configs[region];
  if (!config) throw new Error(`Unknown ISW region: ${region}`);
  
  for (let page = 1; page <= 3 && reports.length < maxReports; page++) {
    const url = `https://understandingwar.org/research/?_paged=${page}`;
    
    try {
      const response = await axios.get(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      
      $("a").each((_, el) => {
        const href = $(el).attr("href");
        if (!href || reports.length >= maxReports) return;
        
        if (config.urlPattern.test(href) && !href.includes(".pdf")) {
          const fullUrl = href.startsWith("http") 
            ? href 
            : "https://www.understandingwar.org" + href;
          
          if (!reports.find(r => r.url === fullUrl)) {
            reports.push({
              url: fullUrl,
              source: "ISW",
              region: config.region,
              tags: config.tags,
              scrapedAt: new Date().toISOString()
            });
          }
        }
      });
      
      await sleep(1000);
      
    } catch (error) {
      logger.error(`Error scraping ISW page ${page}:`, error.message);
    }
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      
      report.title = $("h1").first().text().trim();
      report.date = $('meta[property="article:published_time"]').attr("content") || new Date().toISOString();
      report.content = $("article").first().text().trim();
      
      // Extract key takeaways
      let keyTakeaways = "";
      $("h2, h3").each((_, h) => {
        const txt = $(h).text().toLowerCase();
        if (txt.includes("key takeaway")) {
          let node = $(h).next();
          const pieces = [];
          let steps = 0;
          
          while (node.length && steps < 10) {
            if (node.is("h1, h2, h3")) break;
            const nodeText = node.text().trim();
            if (nodeText.length > 10) pieces.push(nodeText);
            node = node.next();
            steps++;
          }
          
          keyTakeaways = pieces.join("\n\n");
        }
      });
      
      report.keyTakeaways = keyTakeaways;
      await sleep(1000);
      
    } catch (error) {
      logger.error(`Error fetching ISW report ${report.url}:`, error.message);
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// CIT SCRAPER
// ============================================================

async function scrapeCIT(region, maxReports = 10) {
  const reports = [];
  const url = "https://notes.citeam.org/+tekstovye-svodki";
  
  try {
    const response = await axios.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data);
    
    $("a").each((_, el) => {
      const href = $(el).attr("href");
      if (!href || reports.length >= maxReports) return;
      
      if (/dispatch-|sitrep-|report-/i.test(href)) {
        const fullUrl = href.startsWith("http") 
          ? href 
          : "https://notes.citeam.org" + href;
        
        if (!reports.find(r => r.url === fullUrl)) {
          reports.push({
            url: fullUrl,
            source: "CIT",
            region: "ukraine",
            tags: ["Russia", "Ukraine", "CIT", "OSINT"],
            scrapedAt: new Date().toISOString()
          });
        }
      }
    });
    
  } catch (error) {
    logger.error("Error scraping CIT:", error.message);
  }
  
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      report.title = $("h1").first().text().trim();
      report.date = $("time").first().attr("datetime") || new Date().toISOString();
      report.content = $("article, .post-content").first().text().trim();
      
      await sleep(1000);
      
    } catch (error) {
      logger.error(`Error fetching CIT report ${report.url}:`, error.message);
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// RYBAR SCRAPER
// ============================================================

async function scrapeRybar(region, maxReports = 10) {
  const reports = [];
  const url = "https://rybar.ru/category/analitika/?_select_archive=ukraina";
  
  try {
    const response = await axios.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data);
    
    $("a").slice(0, maxReports).each((_, el) => {
      const href = $(el).attr("href");
      if (!href) return;
      
      const fullUrl = href.startsWith("http") 
        ? href 
        : "https://rybar.ru" + href;
      
      if (fullUrl.includes("rybar.ru") && !reports.find(r => r.url === fullUrl)) {
        reports.push({
          url: fullUrl,
          source: "RYBAR",
          region: "ukraine",
          tags: ["Russia", "Ukraine", "Rybar", "Pro-Russian"],
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
  } catch (error) {
    logger.error("Error scraping Rybar:", error.message);
  }
  
  return reports.slice(0, maxReports);
}

// ============================================================
// INDICATOR EXTRACTION PROMPT (Updated)
// ============================================================

function buildIndicatorExtractionPrompt(text, source) {
  const sourceConfig = getSourceConfig(source);
  const indicatorTypes = Object.entries(INDICATOR_LIBRARY).map(([type, info]) => 
    `${type}: ${info.description} [${info.direction}]`
  ).join('\n');

  return `Analyze this intelligence report and extract indicators.

SOURCE: ${source}
SOURCE RELIABILITY: ${sourceConfig.reliability}
SOURCE BIAS: ${sourceConfig.bias} (${sourceConfig.biasDirection > 0 ? 'pro-Western' : sourceConfig.biasDirection < 0 ? 'pro-Russian' : 'neutral'})

⚠️ IMPORTANT: Given this source's bias, be skeptical of claims that:
${sourceConfig.biasDirection > 0 ? '- Overstate Russian losses or Ukrainian gains\n- Understate Ukrainian challenges' : ''}
${sourceConfig.biasDirection < 0 ? '- Overstate Ukrainian losses or Russian gains\n- Understate Russian challenges' : ''}

INDICATOR TYPES:
${indicatorTypes}

REPORT TEXT:
"""
${text.substring(0, 3500)}
"""

Extract indicators as JSON array. For each indicator found:
- type: exact indicator type from list above
- details: specific quote or paraphrase from text (1-2 sentences)
- confidence: high/medium/low based on source clarity AND reliability
- location: geographic area if mentioned
- adjustedForBias: true if you reduced confidence due to source bias

Return [] if no clear indicators. JSON only:`;
}

// ============================================================
// ENHANCED INGEST WITH EVENT DATES & PREDICTIONS
// ============================================================

async function ingestReportsEnhanced(reports, sourceName, region, openai) {
  const db = admin.database();
  const sourceConfig = getSourceConfig(sourceName);
  
  const results = {
    ingested: 0,
    indicatorsExtracted: 0,
    predictionsTracked: 0,
    errors: []
  };

  for (const report of reports) {
    try {
      const text = report.content || report.text || '';
      if (text.length < 200) continue;

      const reportDate = report.date || new Date().toISOString();

      // 1. Extract EVENT DATES (when things happened, not when we scraped)
      const eventDates = await extractEventDates(text, reportDate, openai);

      // 2. Extract PREDICTIONS for tracking
      let predictions = { predictions: [] };
      if (sourceConfig.predictionTracking) {
        predictions = await extractPredictions(text, sourceName, openai);
        
        // Save predictions for tracking
        for (const pred of predictions.predictions) {
          if (pred.polymarketRelevant) {
            await savePrediction(pred, sourceName, region, report.url);
            results.predictionsTracked++;
          }
        }
      }

      // 3. Create embedding for RAG
      const embeddingResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: text.substring(0, 8000)
      });
      const embedding = embeddingResponse.data[0].embedding;

      // 4. Save to embeddings store with ENHANCED metadata
      const chunkId = `${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      await db.ref(`intelEmbeddings/${sourceName}/${region}/${chunkId}`).set({
        text: text.substring(0, 5000),
        embedding: embedding,
        metadata: {
          source: sourceName,
          sourceReliability: sourceConfig.reliability,
          sourceImportance: sourceConfig.importance || 0.5,
          sourceBias: sourceConfig.bias,
          sourceBiasDirection: sourceConfig.biasDirection,
          url: report.url || null,
          reportDate: reportDate,
          title: report.title || null,
          // NEW: Event timing data
          eventDates: eventDates,
          mostRecentEvent: eventDates.mostRecentEvent,
          // NEW: Any predictions made
          predictionsMade: predictions.predictions.length,
          hasPredictions: predictions.predictions.length > 0
        },
        scrapedAt: Date.now(),
        createdAt: Date.now()
      });

      // 4b. 🆕 ALSO save to osint_packets for admin dashboard visibility!
      const packetId = `news_${chunkId}`;
      await db.ref(`osint_packets/${region}/packets/${packetId}`).set({
        headline: report.title || text.substring(0, 100),
        snippet: text.substring(0, 500),
        content: text.substring(0, 3000),
        source: sourceName,
        sourceUrl: report.url || null,
        reliability: sourceConfig.reliability,
        strength: 0.5,
        impact: 'medium',
        direction: 'neutral',
        timestamp: Date.now(),
        reportDate: reportDate,
        eventDate: eventDates.mostRecentEvent || reportDate,
        category: report.category || 'news',
        tags: report.tags || [],
        embedding: embedding,
        createdAt: Date.now()
      });

      // 4c. 🆕 ALSO save to intel/raw for complete visibility
      await db.ref(`intel/raw/${region}/${packetId}`).set({
        headline: report.title || text.substring(0, 100),
        snippet: text.substring(0, 500),
        content: text.substring(0, 3000),
        source: sourceName,
        sourceUrl: report.url || null,
        reliability: sourceConfig.reliability,
        timestamp: Date.now(),
        reportDate: reportDate,
        createdAt: Date.now()
      });

      results.ingested++;

      // 5. EXTRACT INDICATORS with bias awareness
      try {
        const indicatorPrompt = buildIndicatorExtractionPrompt(text, sourceName);
        
        const indicatorResponse = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: indicatorPrompt }],
          temperature: 0.2,
          max_tokens: 1500
        });

        const indicatorText = indicatorResponse.choices[0].message.content.trim();
        const jsonMatch = indicatorText.match(/\[[\s\S]*\]/);
        
        if (jsonMatch) {
          const indicators = JSON.parse(jsonMatch[0]);
          
          for (const ind of indicators) {
            if (!INDICATOR_LIBRARY[ind.type]) continue;
            
            const libEntry = INDICATOR_LIBRARY[ind.type];
            const indicatorId = `auto_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
            
            // Adjust weight based on source reliability
            const adjustedWeight = libEntry.baseWeight * sourceConfig.reliability;
            
            await db.ref(`indicators/${region}/_auto/${indicatorId}`).set({
              type: ind.type,
              category: libEntry.category,
              direction: libEntry.direction,
              weight: adjustedWeight,
              originalWeight: libEntry.baseWeight,
              details: ind.details,
              confidence: ind.confidence || 'medium',
              location: ind.location || null,
              source: sourceName,
              sourceReliability: sourceConfig.reliability,
              sourceImportance: sourceConfig.importance || 0.5,
              sourceBias: sourceConfig.bias,
              adjustedForBias: ind.adjustedForBias || false,
              reportUrl: report.url || null,
              eventDate: eventDates.mostRecentEvent || reportDate,
              extractedAt: Date.now(),
              expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000),
              autoExtracted: true,
              active: true
            });
            
            results.indicatorsExtracted++;
          }
        }
      } catch (indError) {
        logger.warn('Indicator extraction failed:', indError.message);
      }

      await sleep(300);

    } catch (error) {
      results.errors.push({ report: report.title, error: error.message });
    }
  }

  logger.info(`Ingested ${results.ingested} reports, ${results.indicatorsExtracted} indicators, ${results.predictionsTracked} predictions tracked`);
  return results;
}

// Legacy function name for compatibility
const ingestReports = ingestReportsEnhanced;
const ingestReportsWithIndicators = ingestReportsEnhanced;

// ============================================================
// BBC NEWS SCRAPER
// ============================================================

async function scrapeBBC(region, maxReports = 10) {
  const reports = [];
  
  const regionQueries = {
    ukraine: 'Ukraine+war+Russia',
    gaza: 'Gaza+Israel+Hamas',
    israel: 'Israel+military+Iran',
    china: 'China+Taiwan+military',
    iran: 'Iran+nuclear+Israel',
    syria: 'Syria+conflict',
    yemen: 'Yemen+Houthi+Red+Sea',
    south_korea: 'North+Korea+nuclear',
    venezuela: 'Venezuela+Maduro',
    india_pakistan: 'India+Pakistan+Kashmir'
  };
  
  const query = regionQueries[region] || region;
  const rssUrl = `https://news.google.com/rss/search?q=${query}+site:bbc.com&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('bbc.com') || link.includes('bbc.co.uk')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'BBC',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping BBC:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      const content = $('article').text().trim() ||
                     $('[data-component="text-block"]').map((_, el) => $(el).text()).get().join(' ');
      
      report.content = content.substring(0, 10000);
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch BBC article:`, error.message);
      report.content = report.summary;
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// AXIOS SCRAPER
// ============================================================

async function scrapeAxios(region, maxReports = 10) {
  const reports = [];
  
  const regionQueries = {
    ukraine: 'Ukraine+Russia+war',
    gaza: 'Gaza+Israel',
    israel: 'Israel+Iran',
    china: 'China+Taiwan+trade',
    iran: 'Iran+nuclear+sanctions',
    venezuela: 'Venezuela+sanctions',
    south_korea: 'North+Korea+missile'
  };
  
  const query = regionQueries[region] || region;
  const rssUrl = `https://news.google.com/rss/search?q=${query}+site:axios.com&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('axios.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'AXIOS',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping Axios:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      const content = $('article').text().trim() ||
                     $('.gtm-story-text').text().trim();
      
      report.content = content.substring(0, 10000);
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch Axios article:`, error.message);
      report.content = report.summary;
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// BLOOMBERG SCRAPER (via RSS/Google News - free excerpts)
// ============================================================

async function scrapeBloomberg(region, maxReports = 10) {
  const reports = [];
  
  const regionQueries = {
    ukraine: 'Ukraine+Russia+sanctions+economy',
    gaza: 'Israel+Gaza+economy',
    israel: 'Israel+economy+defense',
    china: 'China+economy+Taiwan+trade',
    iran: 'Iran+oil+sanctions',
    venezuela: 'Venezuela+oil+PDVSA',
    south_korea: 'Korea+economy+semiconductor'
  };
  
  const query = regionQueries[region] || region;
  const rssUrl = `https://news.google.com/rss/search?q=${query}+site:bloomberg.com&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('bloomberg.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'BLOOMBERG',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping Bloomberg:', error.message);
  }
  
  // Bloomberg is paywalled, so we use summary + title as content
  for (const report of reports) {
    report.content = `${report.title}. ${report.summary}`;
  }
  
  return reports.filter(r => r.content && r.content.length > 50);
}

// ============================================================
// WALL STREET JOURNAL SCRAPER
// ============================================================

async function scrapeWSJ(region, maxReports = 10) {
  const reports = [];
  
  const regionQueries = {
    ukraine: 'Ukraine+Russia+war+sanctions',
    gaza: 'Israel+Gaza+Hamas',
    israel: 'Israel+Iran+defense',
    china: 'China+Taiwan+trade+military',
    iran: 'Iran+nuclear+oil+sanctions',
    venezuela: 'Venezuela+oil+Maduro',
    south_korea: 'North+Korea+nuclear'
  };
  
  const query = regionQueries[region] || region;
  const rssUrl = `https://news.google.com/rss/search?q=${query}+site:wsj.com&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('wsj.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'WSJ',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping WSJ:', error.message);
  }
  
  // WSJ is paywalled
  for (const report of reports) {
    report.content = `${report.title}. ${report.summary}`;
  }
  
  return reports.filter(r => r.content && r.content.length > 50);
}

// ============================================================
// AL JAZEERA SCRAPER (Middle East focus)
// ============================================================

async function scrapeAlJazeera(region, maxReports = 10) {
  const reports = [];
  
  const regionQueries = {
    gaza: 'Gaza+Israel+Hamas',
    israel: 'Israel+Palestine',
    yemen: 'Yemen+Houthi+Saudi',
    syria: 'Syria+Assad',
    iran: 'Iran+Middle+East',
    ukraine: 'Ukraine+Russia'
  };
  
  const query = regionQueries[region] || region;
  const rssUrl = `https://news.google.com/rss/search?q=${query}+site:aljazeera.com&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('aljazeera.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'ALJAZEERA',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping Al Jazeera:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      const content = $('article').text().trim() ||
                     $('.wysiwyg').text().trim();
      
      report.content = content.substring(0, 10000);
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch Al Jazeera article:`, error.message);
      report.content = report.summary;
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// SOUTH CHINA MORNING POST SCRAPER (Asia/China focus)
// ============================================================

async function scrapeSCMP(region, maxReports = 10) {
  const reports = [];
  
  const regionQueries = {
    china: 'China+Taiwan+military',
    south_korea: 'North+Korea+China',
    india_pakistan: 'India+China+border'
  };
  
  const query = regionQueries[region] || 'China+Asia+geopolitics';
  const rssUrl = `https://news.google.com/rss/search?q=${query}+site:scmp.com&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('scmp.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'SCMP',
          region,
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping SCMP:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      const content = $('article').text().trim() ||
                     $('.article-body').text().trim();
      
      report.content = content.substring(0, 10000);
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch SCMP article:`, error.message);
      report.content = report.summary;
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// MEDUZA SCRAPER (Independent Russian news)
// ============================================================

async function scrapeMeduza(region, maxReports = 10) {
  const reports = [];
  
  // Meduza has an English section
  const rssUrl = 'https://meduza.io/rss/en/all';
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports * 2).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      // Filter for relevant content
      const lowerTitle = title.toLowerCase();
      const isRelevant = lowerTitle.includes('ukraine') || 
                        lowerTitle.includes('russia') ||
                        lowerTitle.includes('putin') ||
                        lowerTitle.includes('war') ||
                        lowerTitle.includes('military') ||
                        lowerTitle.includes('kremlin');
      
      if (isRelevant && reports.length < maxReports) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'MEDUZA',
          region: region || 'ukraine',
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping Meduza:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      const content = $('article').text().trim() ||
                     $('.GeneralMaterial-article').text().trim();
      
      report.content = content.substring(0, 10000);
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch Meduza article:`, error.message);
      report.content = report.summary;
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// TASS SCRAPER (Russian state media - for official positions)
// ============================================================

async function scrapeTASS(region, maxReports = 10) {
  const reports = [];
  
  // TASS has English RSS
  const rssUrl = 'https://tass.com/rss/v2.xml';
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports * 2).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      // Filter for geopolitical content
      const lowerTitle = title.toLowerCase();
      const isRelevant = lowerTitle.includes('ukraine') || 
                        lowerTitle.includes('military') ||
                        lowerTitle.includes('defense') ||
                        lowerTitle.includes('nato') ||
                        lowerTitle.includes('foreign') ||
                        lowerTitle.includes('putin') ||
                        lowerTitle.includes('lavrov');
      
      if (isRelevant && reports.length < maxReports) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'TASS',
          region: region || 'ukraine',
          tags: ['Russian State Media', 'Official Position'],
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping TASS:', error.message);
  }
  
  // TASS content from RSS
  for (const report of reports) {
    report.content = `[RUSSIAN STATE MEDIA - USE FOR OFFICIAL POSITIONS ONLY] ${report.title}. ${report.summary}`;
  }
  
  return reports.filter(r => r.content && r.content.length > 50);
}

// ============================================================
// KYIV INDEPENDENT SCRAPER
// ============================================================

async function scrapeKyivIndependent(maxReports = 10) {
  const reports = [];
  
  const rssUrl = `https://news.google.com/rss/search?q=site:kyivindependent.com&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      if (link.includes('kyivindependent.com')) {
        reports.push({
          title,
          url: link,
          date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          summary: description.replace(/<[^>]+>/g, '').trim(),
          source: 'KYIV_INDEPENDENT',
          region: 'ukraine',
          scrapedAt: new Date().toISOString()
        });
      }
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error('Error scraping Kyiv Independent:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      const content = $('article').text().trim();
      
      report.content = content.substring(0, 10000);
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch Kyiv Independent article:`, error.message);
      report.content = report.summary;
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// OIL PRICE SCRAPER (Brent, WTI, Urals)
// Critical for Russia, Iran, Venezuela economies
// ============================================================

async function scrapeOilPrices() {
  const db = admin.database();
  const timestamp = Date.now();
  
  const prices = {
    brent: null,
    wti: null,
    urals: null,
    timestamp,
    scrapedAt: new Date().toISOString()
  };
  
  try {
    // Method 1: Try Yahoo Finance API (free, reliable)
    const symbols = {
      brent: 'BZ=F',  // Brent Crude Futures
      wti: 'CL=F'     // WTI Crude Futures
    };
    
    for (const [type, symbol] of Object.entries(symbols)) {
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`;
        const response = await axios.get(url, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          timeout: 10000
        });
        
        const data = response.data;
        if (data?.chart?.result?.[0]?.meta?.regularMarketPrice) {
          prices[type] = {
            price: data.chart.result[0].meta.regularMarketPrice,
            currency: 'USD',
            change: data.chart.result[0].meta.regularMarketPrice - 
                   (data.chart.result[0].meta.previousClose || data.chart.result[0].meta.regularMarketPrice),
            changePercent: ((data.chart.result[0].meta.regularMarketPrice / 
                           (data.chart.result[0].meta.previousClose || data.chart.result[0].meta.regularMarketPrice)) - 1) * 100
          };
        }
        
        await sleep(500);
      } catch (err) {
        logger.warn(`Failed to get ${type} price:`, err.message);
      }
    }
    
    // Urals crude estimate (typically trades at discount to Brent)
    // Average Urals discount is ~$15-25/barrel due to sanctions
    if (prices.brent?.price) {
      const uralsDiscount = 20; // Approximate sanction-era discount
      prices.urals = {
        price: prices.brent.price - uralsDiscount,
        currency: 'USD',
        discount: uralsDiscount,
        note: 'Estimated based on Brent minus typical sanction discount',
        change: prices.brent.change,
        changePercent: prices.brent.changePercent
      };
    }
    
    // Save to database
    await db.ref('market_data/oil/latest').set(prices);
    await db.ref(`market_data/oil/history/${timestamp}`).set(prices);
    
    logger.info(`Oil prices scraped - Brent: $${prices.brent?.price}, WTI: $${prices.wti?.price}, Urals: $${prices.urals?.price}`);
    
  } catch (error) {
    logger.error('Error scraping oil prices:', error.message);
  }
  
  return prices;
}

// ============================================================
// UKRAINE WEATHER SCRAPER
// Weather affects military operations significantly
// ============================================================

async function scrapeUkraineWeather() {
  const db = admin.database();
  const timestamp = Date.now();
  
  // Key cities/regions for military operations
  const locations = [
    { name: 'Kyiv', lat: 50.4501, lon: 30.5234 },
    { name: 'Kharkiv', lat: 49.9935, lon: 36.2304 },
    { name: 'Zaporizhzhia', lat: 47.8388, lon: 35.1396 },
    { name: 'Kherson', lat: 46.6354, lon: 32.6169 },
    { name: 'Donetsk', lat: 48.0159, lon: 37.8028 },
    { name: 'Bakhmut', lat: 48.5953, lon: 38.0008 },
    { name: 'Avdiivka', lat: 48.1397, lon: 37.7481 },
    { name: 'Kursk', lat: 51.7373, lon: 36.1874 }  // Russian territory - relevant for incursions
  ];
  
  const weatherData = {
    timestamp,
    scrapedAt: new Date().toISOString(),
    locations: {},
    summary: {
      avgTemp: null,
      conditions: [],
      militaryImpact: null
    }
  };
  
  try {
    // Using Open-Meteo (free, no API key required)
    for (const loc of locations) {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,precipitation,rain,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,snowfall_sum&timezone=Europe/Kiev&forecast_days=3`;
        
        const response = await axios.get(url, { timeout: 10000 });
        const data = response.data;
        
        if (data.current) {
          weatherData.locations[loc.name] = {
            temperature: data.current.temperature_2m,
            precipitation: data.current.precipitation,
            rain: data.current.rain,
            snow: data.current.snowfall,
            cloudCover: data.current.cloud_cover,
            windSpeed: data.current.wind_speed_10m,
            windDirection: data.current.wind_direction_10m,
            forecast: {
              tomorrow: {
                tempMax: data.daily?.temperature_2m_max?.[1],
                tempMin: data.daily?.temperature_2m_min?.[1],
                precipitation: data.daily?.precipitation_sum?.[1],
                snow: data.daily?.snowfall_sum?.[1]
              }
            }
          };
        }
        
        await sleep(300);
      } catch (err) {
        logger.warn(`Failed to get weather for ${loc.name}:`, err.message);
      }
    }
    
    // Calculate summary
    const temps = Object.values(weatherData.locations).map(l => l.temperature).filter(t => t != null);
    weatherData.summary.avgTemp = temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
    
    // Assess military impact
    const hasRain = Object.values(weatherData.locations).some(l => l.rain > 0);
    const hasSnow = Object.values(weatherData.locations).some(l => l.snow > 0);
    const avgTemp = weatherData.summary.avgTemp;
    
    let militaryImpact = [];
    if (hasRain || hasSnow) {
      militaryImpact.push('Precipitation may affect ground operations and visibility');
    }
    if (avgTemp !== null && avgTemp < 0) {
      militaryImpact.push('Freezing conditions - ground hardening may enable armor movement');
    }
    if (avgTemp !== null && avgTemp > 0 && avgTemp < 10) {
      militaryImpact.push('Near-freezing - potential for mud (rasputitsa) conditions');
    }
    if (avgTemp !== null && avgTemp > 25) {
      militaryImpact.push('Hot conditions may affect troop endurance');
    }
    
    const avgWind = Object.values(weatherData.locations).map(l => l.windSpeed).filter(w => w != null);
    if (avgWind.length > 0 && avgWind.reduce((a, b) => a + b, 0) / avgWind.length > 30) {
      militaryImpact.push('High winds may affect drone operations');
    }
    
    const avgCloud = Object.values(weatherData.locations).map(l => l.cloudCover).filter(c => c != null);
    if (avgCloud.length > 0 && avgCloud.reduce((a, b) => a + b, 0) / avgCloud.length > 80) {
      militaryImpact.push('Heavy cloud cover may limit aerial reconnaissance');
    }
    
    weatherData.summary.conditions = militaryImpact;
    weatherData.summary.militaryImpact = militaryImpact.length > 0 ? militaryImpact.join('; ') : 'Normal operating conditions';
    
    // Save to database
    await db.ref('market_data/weather/ukraine/latest').set(weatherData);
    await db.ref(`market_data/weather/ukraine/history/${timestamp}`).set(weatherData);
    
    logger.info(`Ukraine weather scraped - Avg temp: ${weatherData.summary.avgTemp?.toFixed(1)}°C, Impact: ${weatherData.summary.militaryImpact}`);
    
  } catch (error) {
    logger.error('Error scraping Ukraine weather:', error.message);
  }
  
  return weatherData;
}

// ============================================================
// GENERIC MULTI-REGION NEWS SCRAPER
// Scrapes any source for any region using Google News
// ============================================================

async function scrapeGenericNews(source, region, maxReports = 10) {
  const reports = [];
  
  const sourceConfig = getSourceConfig(source);
  
  // Build search query based on region
  const regionQueries = {
    ukraine: 'Ukraine+war+Russia',
    gaza: 'Gaza+Israel+Hamas',
    israel: 'Israel+military+Iran',
    china: 'China+Taiwan+military',
    iran: 'Iran+nuclear+sanctions',
    syria: 'Syria+conflict',
    yemen: 'Yemen+Houthi',
    south_korea: 'North+Korea+nuclear',
    venezuela: 'Venezuela+Maduro',
    india_pakistan: 'India+Pakistan+Kashmir',
    turkey: 'Turkey+Syria+Erdogan',
    sudan: 'Sudan+civil+war',
    myanmar: 'Myanmar+military+junta',
    mali: 'Mali+Wagner+Sahel'
  };
  
  const sourceDomains = {
    REUTERS: 'reuters.com',
    AP: 'apnews.com',
    BBC: 'bbc.com',
    AXIOS: 'axios.com',
    BLOOMBERG: 'bloomberg.com',
    WSJ: 'wsj.com',
    ALJAZEERA: 'aljazeera.com',
    SCMP: 'scmp.com'
  };
  
  const domain = sourceDomains[source.toUpperCase()] || source.toLowerCase() + '.com';
  const query = regionQueries[region] || region;
  const rssUrl = `https://news.google.com/rss/search?q=${query}+site:${domain}&hl=en-US&gl=US&ceid=US:en`;
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)' },
      timeout: 15000
    });
    
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').slice(0, maxReports).each((_, item) => {
      const title = $(item).find('title').text().trim();
      const link = $(item).find('link').text().trim();
      const pubDate = $(item).find('pubDate').text().trim();
      const description = $(item).find('description').text().trim();
      
      reports.push({
        title,
        url: link,
        date: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
        summary: description.replace(/<[^>]+>/g, '').trim(),
        content: `${title}. ${description.replace(/<[^>]+>/g, '').trim()}`,
        source: source.toUpperCase(),
        region,
        scrapedAt: new Date().toISOString()
      });
    });
    
    await sleep(1000);
    
  } catch (error) {
    logger.error(`Error scraping ${source} for ${region}:`, error.message);
  }
  
  return reports.filter(r => r.content && r.content.length > 50);
}

// ============================================================
// TELEGRAM SCRAPER (using gramjs)
// Scrapes configured Telegram channels
// ============================================================

async function scrapeTelegram(client, channelUsername, maxMessages = 20) {
  const reports = [];
  const channels = await getTelegramChannels();
  const channelConfig = channels[channelUsername.replace('@', '')] || {
    name: channelUsername,
    region: 'ukraine',
    reliability: 0.50,
    bias: 'unknown',
    biasDirection: 0,
    category: 'telegram',
    language: 'unknown'
  };
  
  if (!channelConfig.active) {
    logger.info(`Skipping inactive channel: ${channelUsername}`);
    return reports;
  }
  
  try {
    const channel = await client.getEntity(channelUsername);
    const messages = await client.getMessages(channel, { limit: maxMessages });
    
    for (const msg of messages) {
      if (!msg.message || msg.message.length < 50) continue;
      
      // Skip messages older than 48 hours
      const msgDate = new Date(msg.date * 1000);
      const hoursSince = (Date.now() - msgDate.getTime()) / (1000 * 60 * 60);
      if (hoursSince > 48) continue;
      
      const report = {
        title: msg.message.substring(0, 100) + (msg.message.length > 100 ? '...' : ''),
        content: msg.message,
        url: `https://t.me/${channelUsername.replace('@', '')}/${msg.id}`,
        date: msgDate.toISOString(),
        source: `TELEGRAM_${channelUsername.replace('@', '').toUpperCase()}`,
        sourceConfig: channelConfig,
        region: channelConfig.region,
        language: channelConfig.language,
        messageId: msg.id,
        views: msg.views || 0,
        forwards: msg.forwards || 0,
        hasMedia: !!(msg.media),
        tags: ['Telegram', channelConfig.category, channelConfig.bias],
        scrapedAt: new Date().toISOString()
      };
      
      // Add bias warning for state media
      if (channelConfig.useForOfficialPositionsOnly) {
        report.content = `[OFFICIAL POSITION - VERIFY INDEPENDENTLY] ${report.content}`;
      }
      
      reports.push(report);
    }
    
    logger.info(`Scraped ${reports.length} messages from ${channelUsername}`);
    
  } catch (error) {
    logger.error(`Error scraping Telegram channel ${channelUsername}:`, error.message);
  }
  
  return reports;
}

// Scrape all active Telegram channels
async function scrapeAllTelegramChannels(client, maxMessagesPerChannel = 15) {
  const channels = await getTelegramChannels();
  const allReports = [];
  
  for (const [username, config] of Object.entries(channels)) {
    if (!config.active) continue;
    
    try {
      const reports = await scrapeTelegram(client, username, maxMessagesPerChannel);
      allReports.push(...reports);
      
      // Rate limiting - wait between channels
      await sleep(2000);
    } catch (error) {
      logger.error(`Failed to scrape @${username}:`, error.message);
    }
  }
  
  logger.info(`Total Telegram messages scraped: ${allReports.length} from ${Object.keys(channels).length} channels`);
  return allReports;
}

// Ingest Telegram messages (simplified - no embedding, direct to osint_packets)
async function ingestTelegramMessages(reports, openai) {
  const db = admin.database();
  const results = {
    ingested: 0,
    skipped: 0,
    errors: []
  };
  
  for (const report of reports) {
    try {
      // Check for duplicates by message ID
      const existingSnap = await db.ref(`telegram_messages/${report.sourceConfig?.region || 'ukraine'}`)
        .orderByChild('messageId')
        .equalTo(report.messageId)
        .once('value');
      
      if (existingSnap.exists()) {
        results.skipped++;
        continue;
      }
      
      // Create embedding for RAG
      const embeddingResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: report.content.substring(0, 8000)
      });
      const embedding = embeddingResponse.data[0].embedding;
      
      const region = report.sourceConfig?.region || 'ukraine';
      const packetId = `tg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      
      // Save to osint_packets for RAG
      await db.ref(`osint_packets/${region}/packets/${packetId}`).set({
        content: report.content.substring(0, 5000),
        embedding: embedding,
        source: report.source,
        sourceReliability: report.sourceConfig?.reliability || 0.5,
        sourceImportance: report.sourceConfig?.importance || 0.5,
        sourceBias: report.sourceConfig?.bias || 'unknown',
        sourceBiasDirection: report.sourceConfig?.biasDirection || 0,
        url: report.url,
        date: report.date,
        language: report.language,
        messageId: report.messageId,
        views: report.views,
        hasMedia: report.hasMedia,
        tags: report.tags,
        scrapedAt: report.scrapedAt,
        createdAt: Date.now()
      });
      
      // Also save to telegram_messages for deduplication tracking
      await db.ref(`telegram_messages/${region}/${packetId}`).set({
        messageId: report.messageId,
        channel: report.source,
        date: report.date,
        scrapedAt: report.scrapedAt
      });
      
      results.ingested++;
      
      // Rate limit OpenAI calls
      await sleep(200);
      
    } catch (error) {
      results.errors.push({ url: report.url, error: error.message });
    }
  }
  
  logger.info(`Telegram ingestion complete: ${results.ingested} ingested, ${results.skipped} skipped (duplicates), ${results.errors.length} errors`);
  return results;
}

// ============================================================
// TELEGRAM CHANNEL MANAGEMENT
// ============================================================

async function addTelegramChannel(username, config) {
  const db = admin.database();
  const cleanUsername = username.replace('@', '').toLowerCase();
  
  const channelData = {
    name: config.name || cleanUsername,
    region: config.region || 'ukraine',
    reliability: config.reliability || 0.50,
    bias: config.bias || 'unknown',
    biasDirection: config.biasDirection || 0,
    category: config.category || 'telegram',
    language: config.language || 'unknown',
    active: config.active !== false,
    addedAt: Date.now()
  };
  
  await db.ref(`config/telegram_channels/${cleanUsername}`).set(channelData);
  logger.info(`Added Telegram channel: @${cleanUsername}`);
  return channelData;
}

async function removeTelegramChannel(username) {
  const db = admin.database();
  const cleanUsername = username.replace('@', '').toLowerCase();
  await db.ref(`config/telegram_channels/${cleanUsername}`).remove();
  logger.info(`Removed Telegram channel: @${cleanUsername}`);
}

async function updateTelegramChannel(username, updates) {
  const db = admin.database();
  const cleanUsername = username.replace('@', '').toLowerCase();
  await db.ref(`config/telegram_channels/${cleanUsername}`).update(updates);
  logger.info(`Updated Telegram channel: @${cleanUsername}`);
}

async function listTelegramChannels() {
  const channels = await getTelegramChannels();
  return channels;
}

// Initialize default channels in database if not exists
async function initializeTelegramChannels() {
  const db = admin.database();
  const snapshot = await db.ref('config/telegram_channels').once('value');
  
  if (!snapshot.exists()) {
    await db.ref('config/telegram_channels').set(DEFAULT_TELEGRAM_CHANNELS);
    logger.info('Initialized default Telegram channels in database');
  }
}

// ============================================================
// LLM RELEVANCE CLASSIFICATION FOR OSINT ROUTING
// Classifies content for multi-region routing and filtering
// ============================================================

/**
 * Valid regions for OSINT classification
 */
const VALID_REGIONS = [
  'ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 
  'syria', 'south_korea', 'india_pakistan', 'thailand_cambodia', 
  'venezuela', 'sudan', 'myanmar', 'mali', 'turkey', 'middle_east'
];

/**
 * Classify an OSINT item for relevance and multi-region routing
 * Uses GPT-4o-mini for cost efficiency (~$0.003 per 1000 items)
 * 
 * @param {string} headline - Title/headline of the content
 * @param {string} content - Body text (will be truncated to 1500 chars)
 * @param {string} source - Source name (e.g., "BBC", "TELEGRAM_RYBAR")
 * @param {Object} openai - OpenAI client instance
 * @returns {Object} { regions: [], suggestedMarkets: [], priority: string, skip: boolean, reasoning: string }
 */
async function classifyOsintRelevance(headline, content, source, openai) {
  const truncatedContent = (content || '').substring(0, 1500);
  
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.1,
      max_tokens: 500,
      messages: [{
        role: "system",
        content: `You are a geopolitical intelligence classifier. Analyze news items and determine their relevance to active conflict zones and geopolitical hotspots.

Return JSON in this exact format:
{
  "regions": ["region1", "region2"],
  "suggestedMarkets": ["keyword1", "keyword2"],
  "priority": "high" | "medium" | "low",
  "skip": true | false,
  "reasoning": "one sentence explanation"
}

VALID REGIONS (only use these exact strings):
${VALID_REGIONS.join(', ')}

CLASSIFICATION RULES:
- "regions": ONLY include regions that are DIRECTLY discussed. An article about US politics is NOT relevant to Ukraine just because Ukraine is mentioned once.
- "suggestedMarkets": Keywords that could match prediction markets (e.g., "ceasefire", "territorial control", "nuclear", "invasion", "sanctions")
- "priority": 
  - "high" = Major military action, peace talks, leadership changes, strategic shifts
  - "medium" = Ongoing developments, incremental changes
  - "low" = Routine updates, minor incidents
- "skip": Set to TRUE for content about:
  - Entertainment, sports, celebrities
  - Local crime unrelated to geopolitics
  - Weather (unless affecting military operations)
  - Technology/business news without geopolitical implications
  - Domestic politics without international conflict relevance

Be STRICT - only tag regions that are the PRIMARY focus of the article.`
      }, {
        role: "user",
        content: `Source: ${source}
Headline: ${headline}

Content: ${truncatedContent}`
      }],
      response_format: { type: "json_object" }
    });

    const result = JSON.parse(response.choices[0].message.content);
    
    // Validate and sanitize regions
    result.regions = (result.regions || [])
      .map(r => r.toLowerCase().trim())
      .filter(r => VALID_REGIONS.includes(r));
    
    // Ensure required fields exist
    result.suggestedMarkets = result.suggestedMarkets || [];
    result.priority = ['high', 'medium', 'low'].includes(result.priority) ? result.priority : 'medium';
    result.skip = result.skip === true;
    result.reasoning = result.reasoning || 'No reasoning provided';
    
    return result;
    
  } catch (error) {
    // On error, return conservative defaults (don't skip, use source region)
    logger.error('Classification error:', error.message);
    return {
      regions: [],
      suggestedMarkets: [],
      priority: 'low',
      skip: false,
      reasoning: `Classification failed: ${error.message}`,
      error: true
    };
  }
}

/**
 * Enhanced Telegram ingestion with LLM classification
 * Routes messages to multiple regions based on content analysis
 */
async function ingestTelegramMessagesWithClassification(reports, openai) {
  const db = admin.database();
  const results = {
    ingested: 0,
    skipped: 0,
    skippedIrrelevant: 0,
    multiRegion: 0,
    errors: [],
    byRegion: {},
    byPriority: { high: 0, medium: 0, low: 0 }
  };
  
  for (const report of reports) {
    try {
      // Check for duplicates by message ID
      const primaryRegion = report.sourceConfig?.region || 'ukraine';
      const existingSnap = await db.ref(`telegram_messages/${primaryRegion}`)
        .orderByChild('messageId')
        .equalTo(report.messageId)
        .once('value');
      
      if (existingSnap.exists()) {
        results.skipped++;
        continue;
      }
      
      // === Classify with LLM ===
      const classification = await classifyOsintRelevance(
        report.title,
        report.content,
        report.source,
        openai
      );
      
      // Skip if classified as irrelevant
      if (classification.skip) {
        results.skippedIrrelevant++;
        logger.info(`Skipped (irrelevant): ${report.title?.substring(0, 50)}...`);
        continue;
      }
      
      // Use classified regions, or fall back to source config region
      const targetRegions = classification.regions.length > 0 
        ? classification.regions 
        : [primaryRegion];
      
      if (targetRegions.length > 1) {
        results.multiRegion++;
      }
      
      // Track priority stats
      results.byPriority[classification.priority]++;
      
      // Create embedding once (reuse across regions)
      const embeddingResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: report.content.substring(0, 8000)
      });
      const embedding = embeddingResponse.data[0].embedding;
      
      // Ingest to ALL relevant regions
      for (const region of targetRegions) {
        const packetId = `tg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        
        await db.ref(`osint_packets/${region}/packets/${packetId}`).set({
          content: report.content.substring(0, 5000),
          headline: report.title,
          embedding: embedding,
          source: report.source,
          sourceReliability: report.sourceConfig?.reliability || 0.5,
          sourceImportance: report.sourceConfig?.importance || 0.5,
          sourceBias: report.sourceConfig?.bias || 'unknown',
          sourceBiasDirection: report.sourceConfig?.biasDirection || 0,
          url: report.url,
          date: report.date,
          language: report.language,
          messageId: report.messageId,
          views: report.views,
          hasMedia: report.hasMedia,
          tags: [...(report.tags || []), ...classification.suggestedMarkets],
          classification: {
            priority: classification.priority,
            suggestedMarkets: classification.suggestedMarkets,
            allRegions: targetRegions,
            reasoning: classification.reasoning
          },
          scrapedAt: report.scrapedAt,
          timestamp: Date.now(),
          createdAt: Date.now()
        });
        
        // Track per-region stats
        results.byRegion[region] = (results.byRegion[region] || 0) + 1;
      }
      
      // Save to telegram_messages for deduplication (only primary region)
      await db.ref(`telegram_messages/${primaryRegion}/${report.messageId}`).set({
        messageId: report.messageId,
        channel: report.source,
        date: report.date,
        scrapedAt: report.scrapedAt,
        classifiedRegions: targetRegions
      });
      
      results.ingested++;
      
      // Rate limit - both for OpenAI and Firebase
      await sleep(300);
      
    } catch (error) {
      results.errors.push({ url: report.url, error: error.message });
    }
  }
  
  logger.info(`Telegram ingestion with classification complete:
    Ingested: ${results.ingested}, Skipped (dup): ${results.skipped}, Skipped (irrelevant): ${results.skippedIrrelevant}
    Multi-region: ${results.multiRegion}, By region: ${JSON.stringify(results.byRegion)}
    Priority breakdown: high=${results.byPriority.high}, medium=${results.byPriority.medium}, low=${results.byPriority.low}`);
  
  return results;
}

/**
 * Enhanced news article ingestion with LLM classification
 * Routes articles to multiple regions based on content analysis
 */
async function ingestReportsWithClassification(reports, sourceName, defaultRegion, openai) {
  const db = admin.database();
  const sourceConfig = getSourceConfig(sourceName);
  
  const results = {
    ingested: 0,
    skippedIrrelevant: 0,
    multiRegion: 0,
    indicatorsExtracted: 0,
    predictionsTracked: 0,
    errors: [],
    byRegion: {},
    byPriority: { high: 0, medium: 0, low: 0 }
  };

  for (const report of reports) {
    try {
      const text = report.content || report.text || '';
      if (text.length < 200) continue;

      // === Classify with LLM ===
      const classification = await classifyOsintRelevance(
        report.title,
        text,
        sourceName,
        openai
      );
      
      // Skip if classified as irrelevant
      if (classification.skip) {
        results.skippedIrrelevant++;
        logger.info(`Skipped (irrelevant): ${report.title?.substring(0, 50)}...`);
        continue;
      }
      
      // Use classified regions, or fall back to default region
      const targetRegions = classification.regions.length > 0 
        ? classification.regions 
        : [defaultRegion];
      
      if (targetRegions.length > 1) {
        results.multiRegion++;
      }
      
      results.byPriority[classification.priority]++;
      
      // Create embedding once
      const embeddingResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: text.substring(0, 8000)
      });
      const embedding = embeddingResponse.data[0].embedding;

      const reportDate = report.date || new Date().toISOString();

      // Ingest to ALL relevant regions
      for (const region of targetRegions) {
        const chunkId = `${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        
        // Save to osint_packets (new unified location)
        await db.ref(`osint_packets/${region}/packets/${chunkId}`).set({
          content: text.substring(0, 5000),
          headline: report.title,
          embedding: embedding,
          source: sourceName,
          sourceReliability: sourceConfig.reliability,
          sourceImportance: sourceConfig.importance || 0.5,
          sourceBias: sourceConfig.bias,
          sourceBiasDirection: sourceConfig.biasDirection,
          url: report.url || null,
          date: reportDate,
          tags: [...(report.tags || []), ...classification.suggestedMarkets],
          classification: {
            priority: classification.priority,
            suggestedMarkets: classification.suggestedMarkets,
            allRegions: targetRegions,
            reasoning: classification.reasoning
          },
          timestamp: Date.now(),
          createdAt: Date.now()
        });
        
        results.byRegion[region] = (results.byRegion[region] || 0) + 1;
      }

      results.ingested++;
      
      // Rate limit
      await sleep(300);

    } catch (error) {
      results.errors.push({ report: report.title, error: error.message });
    }
  }

  logger.info(`News ingestion with classification complete:
    Ingested: ${results.ingested}, Skipped (irrelevant): ${results.skippedIrrelevant}
    Multi-region: ${results.multiRegion}, By region: ${JSON.stringify(results.byRegion)}
    Priority breakdown: high=${results.byPriority.high}, medium=${results.byPriority.medium}, low=${results.byPriority.low}`);

  return results;
}

/**
 * Test classification without ingesting (for dry runs via admin dashboard)
 */
async function testClassifyItems(items, openai) {
  const results = [];
  
  for (const item of items) {
    const classification = await classifyOsintRelevance(
      item.title || item.headline,
      item.content || item.text,
      item.source || 'UNKNOWN',
      openai
    );
    
    results.push({
      title: (item.title || item.headline || '').substring(0, 80),
      source: item.source,
      classification
    });
    
    await sleep(200);
  }
  
  // Summary stats
  const summary = {
    total: results.length,
    skipped: results.filter(r => r.classification.skip).length,
    byPriority: {
      high: results.filter(r => r.classification.priority === 'high').length,
      medium: results.filter(r => r.classification.priority === 'medium').length,
      low: results.filter(r => r.classification.priority === 'low').length
    },
    byRegion: {}
  };
  
  for (const r of results) {
    for (const region of r.classification.regions) {
      summary.byRegion[region] = (summary.byRegion[region] || 0) + 1;
    }
  }
  
  return { results, summary };
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  // Source matrix
  SOURCE_MATRIX,
  getSourceConfig,
  getAdjustedReliability,
  
  // Original Scrapers
  scrapeISW,
  scrapeCIT,
  scrapeRybar,
  scrapeReuters,
  scrapeAP,
  scrapeUKMod,
  
  // NEW: Quality News Sources
  scrapeBBC,
  scrapeAxios,
  scrapeBloomberg,
  scrapeWSJ,
  scrapeAlJazeera,
  scrapeSCMP,
  scrapeMeduza,
  scrapeTASS,
  scrapeKyivIndependent,
  
  // NEW: Data Feeds
  scrapeOilPrices,
  scrapeUkraineWeather,
  
  // NEW: Generic scraper
  scrapeGenericNews,
  
  // NEW: Telegram
  scrapeTelegram,
  scrapeAllTelegramChannels,
  ingestTelegramMessages,
  getTelegramChannels,
  addTelegramChannel,
  removeTelegramChannel,
  updateTelegramChannel,
  listTelegramChannels,
  initializeTelegramChannels,
  DEFAULT_TELEGRAM_CHANNELS,
  
  // Ingestion
  ingestReports,
  ingestReportsEnhanced,
  ingestReportsWithIndicators,
  
  // NEW: LLM Classification
  classifyOsintRelevance,
  ingestTelegramMessagesWithClassification,
  ingestReportsWithClassification,
  testClassifyItems,
  VALID_REGIONS,
  
  // Event & Prediction extraction
  extractEventDates,
  extractPredictions,
  savePrediction,
  
  // Helpers
  buildIndicatorExtractionPrompt,
  chunkText,
  createEmbedding
};