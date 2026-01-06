/**
 * rss-feeds.js - RSS Feed Ingestion for OSINT
 * 
 * Ingests geopolitical intel from reliable RSS sources:
 * - News wire services (Reuters, BBC, Al Jazeera)
 * - Think tanks (ISW, CSIS, RAND, Brookings, Carnegie)
 * - Regional sources (SCMP, DW)
 */

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

// Initialize if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

function getDb() {
  return admin.database();
}

function setCorsHeaders(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

// ============================================================
// RSS FEED CONFIGURATION
// ============================================================

const RSS_FEEDS = {
  // === NEWS WIRE SERVICES ===
  // NOTE: Reuters killed RSS feeds in 2020, disabled
  // reuters_world: {
  //   url: "https://feeds.reuters.com/Reuters/worldNews",
  //   name: "Reuters World",
  //   type: "wire_service",
  //   reliability: 0.90,
  //   bias: "neutral",
  //   regions: ["global"],
  //   priority: "high",
  //   pollInterval: 60,
  //   active: false
  // },
  
  // === BBC ===
  bbc_world: {
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
    name: "BBC World",
    type: "mainstream",
    reliability: 0.85,
    bias: "pro-western",
    regions: ["global"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  bbc_europe: {
    url: "https://feeds.bbci.co.uk/news/world/europe/rss.xml",
    name: "BBC Europe",
    type: "mainstream",
    reliability: 0.85,
    bias: "pro-western",
    regions: ["ukraine", "europe"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  bbc_middle_east: {
    url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml",
    name: "BBC Middle East",
    type: "mainstream",
    reliability: 0.85,
    bias: "pro-western",
    regions: ["gaza", "israel", "iran", "yemen", "syria"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  bbc_asia: {
    url: "https://feeds.bbci.co.uk/news/world/asia/rss.xml",
    name: "BBC Asia",
    type: "mainstream",
    reliability: 0.85,
    bias: "pro-western",
    regions: ["china", "korea"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  
  // === AL JAZEERA ===
  aljazeera: {
    url: "https://www.aljazeera.com/xml/rss/all.xml",
    name: "Al Jazeera",
    type: "mainstream",
    reliability: 0.78,
    bias: "pro-arab",
    regions: ["gaza", "israel", "yemen", "syria", "global"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  
  // === SOUTH CHINA MORNING POST ===
  scmp_china: {
    url: "https://www.scmp.com/rss/4/feed",
    name: "SCMP China",
    type: "mainstream",
    reliability: 0.80,
    bias: "neutral",
    regions: ["china"],
    priority: "high",
    pollInterval: 120,
    active: true
  },
  scmp_asia: {
    url: "https://www.scmp.com/rss/3/feed",
    name: "SCMP Asia",
    type: "mainstream",
    reliability: 0.80,
    bias: "neutral",
    regions: ["china", "korea"],
    priority: "medium",
    pollInterval: 120,
    active: true
  },
  scmp_world: {
    url: "https://www.scmp.com/rss/5/feed",
    name: "SCMP World",
    type: "mainstream",
    reliability: 0.80,
    bias: "neutral",
    regions: ["global"],
    priority: "medium",
    pollInterval: 120,
    active: true
  },
  
  // === THINK TANKS ===
  isw: {
    url: "https://www.iswresearch.org/feeds/posts/default?alt=rss",
    name: "ISW",
    type: "think_tank",
    reliability: 0.85,
    bias: "pro-western",
    regions: ["ukraine"],
    priority: "high",
    pollInterval: 240, // Less frequent - daily reports
    active: true
  },
  csis: {
    url: "https://www.csis.org/rss.xml",
    name: "CSIS",
    type: "think_tank",
    reliability: 0.82,
    bias: "pro-western",
    regions: ["global", "china", "ukraine"],
    priority: "medium",
    pollInterval: 360,
    active: true
  },
  rand: {
    url: "https://www.rand.org/pubs/rss.xml",
    name: "RAND Corporation",
    type: "think_tank",
    reliability: 0.85,
    bias: "pro-western",
    regions: ["global"],
    priority: "medium",
    pollInterval: 360,
    active: true
  },
  // NOTE: Brookings feed has malformed XML, disabled
  // brookings: {
  //   url: "https://www.brookings.edu/feed/",
  //   name: "Brookings Institution",
  //   type: "think_tank",
  //   reliability: 0.82,
  //   bias: "center",
  //   regions: ["global"],
  //   priority: "medium",
  //   pollInterval: 360,
  //   active: false
  // },
  // NOTE: Carnegie feed format not recognized, disabled
  // carnegie: {
  //   url: "https://carnegieendowment.org/rss/rss.xml",
  //   name: "Carnegie Endowment",
  //   type: "think_tank",
  //   reliability: 0.83,
  //   bias: "center",
  //   regions: ["global", "china", "ukraine"],
  //   priority: "medium",
  //   pollInterval: 360,
  //   active: false
  // },
  // NOTE: CFR returns 404, disabled
  // cfr: {
  //   url: "https://www.cfr.org/rss.xml",
  //   name: "Council on Foreign Relations",
  //   type: "think_tank",
  //   reliability: 0.83,
  //   bias: "center",
  //   regions: ["global"],
  //   priority: "medium",
  //   pollInterval: 360,
  //   active: false
  // },
  // NOTE: Chatham House returns 403, disabled
  // chatham_house: {
  //   url: "https://www.chathamhouse.org/rss.xml",
  //   name: "Chatham House",
  //   type: "think_tank",
  //   reliability: 0.82,
  //   bias: "pro-western",
  //   regions: ["global", "ukraine"],
  //   priority: "medium",
  //   pollInterval: 360,
  //   active: false
  // },
  
  // === OTHER NEWS ===
  dw_world: {
    url: "https://rss.dw.com/rdf/rss-en-all",
    name: "Deutsche Welle",
    type: "mainstream",
    reliability: 0.80,
    bias: "pro-western",
    regions: ["global", "ukraine"],
    priority: "medium",
    pollInterval: 120,
    active: true
  },
  // NOTE: UN News feed returns malformed content, disabled
  // un_news: {
  //   url: "https://news.un.org/feed/subscribe/en/news/all/rss.xml",
  //   name: "UN News",
  //   type: "official",
  //   reliability: 0.80,
  //   bias: "neutral",
  //   regions: ["global"],
  //   priority: "low",
  //   pollInterval: 240,
  //   active: false
  // },
  
  // === ADDITIONAL WORKING FEEDS ===
  guardian_world: {
    url: "https://www.theguardian.com/world/rss",
    name: "The Guardian World",
    type: "mainstream",
    reliability: 0.82,
    bias: "center-left",
    regions: ["global", "ukraine"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  npr_world: {
    url: "https://feeds.npr.org/1004/rss.xml",
    name: "NPR World",
    type: "mainstream",
    reliability: 0.83,
    bias: "center",
    regions: ["global"],
    priority: "medium",
    pollInterval: 120,
    active: true
  },
  kyiv_independent: {
    url: "https://kyivindependent.com/feed/",
    name: "Kyiv Independent",
    type: "regional",
    reliability: 0.80,
    bias: "pro-ukrainian",
    regions: ["ukraine"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  times_of_israel: {
    url: "https://www.timesofisrael.com/feed/",
    name: "Times of Israel",
    type: "regional",
    reliability: 0.78,
    bias: "pro-israeli",
    regions: ["israel", "gaza", "iran"],
    priority: "high",
    pollInterval: 60,
    active: true
  },
  foreign_affairs: {
    url: "https://www.foreignaffairs.com/rss.xml",
    name: "Foreign Affairs",
    type: "analysis",
    reliability: 0.85,
    bias: "center",
    regions: ["global"],
    priority: "low",
    pollInterval: 480, // Deep analysis, less frequent
    active: true
  }
};

// Region classification keywords
const REGION_KEYWORDS = {
  ukraine: ['ukraine', 'ukrainian', 'kyiv', 'kiev', 'zelensky', 'zelenskyy', 'russia', 'russian', 'putin', 'kremlin', 'moscow', 'donbas', 'donbass', 'crimea', 'kherson', 'bakhmut', 'avdiivka', 'zaporizhzhia', 'nato'],
  gaza: ['gaza', 'palestinian', 'hamas', 'rafah', 'khan younis', 'west bank', 'ceasefire'],
  israel: ['israel', 'israeli', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'hezbollah', 'lebanon', 'houthis'],
  iran: ['iran', 'iranian', 'tehran', 'irgc', 'khamenei', 'nuclear', 'enrichment', 'sanctions'],
  china: ['china', 'chinese', 'beijing', 'xi jinping', 'taiwan', 'taipei', 'pla', 'south china sea', 'scs', 'uyghur', 'xinjiang', 'hong kong'],
  korea: ['north korea', 'dprk', 'kim jong', 'pyongyang', 'korean peninsula', 'south korea', 'seoul'],
  yemen: ['yemen', 'yemeni', 'houthi', 'red sea', 'saudi', 'aden'],
  syria: ['syria', 'syrian', 'assad', 'damascus', 'idlib', 'aleppo']
};

// ============================================================
// RSS PARSING
// ============================================================

let _parser = null;
function getParser() {
  if (!_parser) {
    const Parser = require('rss-parser');
    _parser = new Parser({
      timeout: 30000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)',
        'Accept': 'application/rss+xml, application/xml, text/xml'
      },
      customFields: {
        item: [
          ['media:content', 'media'],
          ['dc:creator', 'creator'],
          ['content:encoded', 'contentEncoded']
        ]
      }
    });
  }
  return _parser;
}

/**
 * Fetch and parse an RSS feed
 */
async function fetchRSSFeed(feedConfig) {
  const parser = getParser();
  
  try {
    logger.info(`Fetching RSS: ${feedConfig.name} from ${feedConfig.url}`);
    const feed = await parser.parseURL(feedConfig.url);
    
    return {
      success: true,
      feedTitle: feed.title,
      items: feed.items || [],
      lastBuildDate: feed.lastBuildDate,
      fetchedAt: Date.now()
    };
  } catch (error) {
    logger.error(`Failed to fetch ${feedConfig.name}:`, error.message);
    return {
      success: false,
      error: error.message,
      items: []
    };
  }
}

/**
 * Classify which region(s) an article belongs to
 */
function classifyArticleRegions(title, description) {
  const text = ((title || '') + ' ' + (description || '')).toLowerCase();
  const matchedRegions = [];
  
  for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
    for (const keyword of keywords) {
      if (text.includes(keyword.toLowerCase())) {
        if (!matchedRegions.includes(region)) {
          matchedRegions.push(region);
        }
        break; // Found match for this region, move to next
      }
    }
  }
  
  return matchedRegions.length > 0 ? matchedRegions : ['global'];
}

/**
 * Check if article is geopolitically relevant
 */
function isGeopoliticallyRelevant(title, description) {
  const text = ((title || '') + ' ' + (description || '')).toLowerCase();
  
  // Skip obviously non-geopolitical content
  const skipPatterns = [
    'sports', 'football', 'soccer', 'basketball', 'tennis', 'golf',
    'entertainment', 'celebrity', 'movie', 'film', 'music', 'concert',
    'recipe', 'cooking', 'food review', 'restaurant',
    'fashion', 'style', 'beauty',
    'horoscope', 'lottery', 'puzzle'
  ];
  
  for (const pattern of skipPatterns) {
    if (text.includes(pattern)) return false;
  }
  
  // Check for geopolitical keywords
  const geoKeywords = [
    'military', 'war', 'conflict', 'attack', 'strike', 'missile', 'drone',
    'troops', 'army', 'navy', 'forces', 'defense', 'defence',
    'sanctions', 'diplomat', 'embassy', 'minister', 'president', 'leader',
    'nuclear', 'weapons', 'arms', 'artillery',
    'border', 'territory', 'occupied', 'invasion',
    'ceasefire', 'peace', 'negotiation', 'talks',
    'intelligence', 'spy', 'surveillance',
    'terrorist', 'extremist', 'militant',
    'humanitarian', 'refugee', 'crisis',
    'election', 'coup', 'protest', 'revolution'
  ];
  
  // Also check region keywords
  const allRegionKeywords = Object.values(REGION_KEYWORDS).flat();
  const allKeywords = [...geoKeywords, ...allRegionKeywords];
  
  for (const keyword of allKeywords) {
    if (text.includes(keyword.toLowerCase())) return true;
  }
  
  return false;
}

/**
 * Parse date from various formats
 */
function parseArticleDate(dateStr) {
  if (!dateStr) return Date.now();
  
  try {
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) {
      return parsed.getTime();
    }
  } catch (e) {}
  
  return Date.now();
}

/**
 * Generate unique article ID
 */
function generateArticleId(feedId, article) {
  const guid = article.guid || article.link || article.title;
  const hash = require('crypto')
    .createHash('md5')
    .update(guid)
    .digest('hex')
    .substring(0, 12);
  return `${feedId}_${hash}`;
}

// ============================================================
// INGESTION
// ============================================================

/**
 * Ingest articles from a single RSS feed
 */
async function ingestFeed(feedId, feedConfig, options = {}) {
  const { maxArticles = 20, dedupeHours = 48 } = options;
  const db = getDb();
  
  const result = await fetchRSSFeed(feedConfig);
  
  if (!result.success) {
    return {
      feedId,
      feedName: feedConfig.name,
      success: false,
      error: result.error,
      ingested: 0
    };
  }
  
  const stats = {
    feedId,
    feedName: feedConfig.name,
    success: true,
    fetched: result.items.length,
    relevant: 0,
    ingested: 0,
    duplicates: 0,
    errors: 0
  };
  
  // Dedupe cutoff
  const dedupeTime = Date.now() - (dedupeHours * 60 * 60 * 1000);
  
  for (const article of result.items.slice(0, maxArticles)) {
    try {
      const title = article.title || '';
      const description = article.contentSnippet || article.content || article.description || '';
      
      // Check relevance
      if (!isGeopoliticallyRelevant(title, description)) {
        continue;
      }
      stats.relevant++;
      
      // Generate ID and check for duplicates
      const articleId = generateArticleId(feedId, article);
      const existingSnap = await db.ref(`rss_articles/${articleId}`).once('value');
      
      if (existingSnap.exists()) {
        stats.duplicates++;
        continue;
      }
      
      // Classify regions
      const regions = classifyArticleRegions(title, description);
      const timestamp = parseArticleDate(article.pubDate || article.isoDate);
      
      // Skip very old articles
      if (timestamp < dedupeTime) {
        continue;
      }
      
      // Create article record
      const articleRecord = {
        id: articleId,
        feedId,
        source: feedConfig.name,
        sourceType: feedConfig.type,
        sourceReliability: feedConfig.reliability,
        bias: feedConfig.bias,
        
        title,
        summary: description.substring(0, 500),
        url: article.link,
        
        regions,
        timestamp,
        ingestedAt: Date.now(),
        
        // For learning
        contributedToMarkets: [],
        effectiveWeight: feedConfig.reliability
      };
      
      // Save to rss_articles index
      await db.ref(`rss_articles/${articleId}`).set(articleRecord);
      
      // Also ingest to intel/raw for each region
      for (const region of regions) {
        const packetId = `rss_${articleId}_${region}`;
        const packet = {
          sourceName: feedConfig.name,
          sourceType: feedConfig.type,
          sourceReliability: feedConfig.reliability,
          bias: feedConfig.bias,
          
          summary: title,
          fullText: description.substring(0, 1000),
          url: article.link,
          
          timestamp,
          ingestedAt: Date.now(),
          region,
          tags: ['rss', feedId],
          
          signalDirection: 0,
          signalStrength: 0.5,
          effectiveWeight: feedConfig.reliability,
          contributedToMarkets: []
        };
        
        await db.ref(`intel/raw/${region}/${packetId}`).set(packet);
      }
      
      stats.ingested++;
      
    } catch (err) {
      stats.errors++;
      logger.warn(`Error processing article from ${feedConfig.name}:`, err.message);
    }
  }
  
  // Update feed status
  await db.ref(`rss_feed_status/${feedId}`).set({
    lastFetch: Date.now(),
    lastSuccess: stats.success,
    lastFetched: stats.fetched,
    lastIngested: stats.ingested,
    feedTitle: result.feedTitle
  });
  
  logger.info(`${feedConfig.name}: ${stats.ingested}/${stats.relevant} relevant articles ingested`);
  
  return stats;
}

/**
 * Ingest all active RSS feeds
 */
async function ingestAllFeeds(options = {}) {
  const { feedIds = null, maxArticlesPerFeed = 15 } = options;
  
  const results = {
    startTime: Date.now(),
    feeds: [],
    totalFetched: 0,
    totalIngested: 0,
    totalErrors: 0
  };
  
  const feedsToProcess = feedIds 
    ? Object.entries(RSS_FEEDS).filter(([id]) => feedIds.includes(id))
    : Object.entries(RSS_FEEDS).filter(([_, config]) => config.active);
  
  for (const [feedId, feedConfig] of feedsToProcess) {
    try {
      const stats = await ingestFeed(feedId, feedConfig, { maxArticles: maxArticlesPerFeed });
      results.feeds.push(stats);
      results.totalFetched += stats.fetched || 0;
      results.totalIngested += stats.ingested || 0;
      if (!stats.success) results.totalErrors++;
      
      // Rate limit between feeds
      await new Promise(r => setTimeout(r, 500));
      
    } catch (err) {
      logger.error(`Failed to process feed ${feedId}:`, err.message);
      results.feeds.push({
        feedId,
        feedName: feedConfig.name,
        success: false,
        error: err.message
      });
      results.totalErrors++;
    }
  }
  
  results.endTime = Date.now();
  results.durationMs = results.endTime - results.startTime;
  
  // Log summary
  const db = getDb();
  const logKey = new Date().toISOString().replace(/[:.]/g, '-');
  await db.ref(`rss_ingestion_logs/${logKey}`).set({
    timestamp: Date.now(),
    totalFeeds: results.feeds.length,
    totalIngested: results.totalIngested,
    totalErrors: results.totalErrors,
    durationMs: results.durationMs
  });
  
  logger.info(`RSS ingestion complete: ${results.totalIngested} articles from ${results.feeds.length} feeds`);
  
  return results;
}

/**
 * Ingest feeds for a specific region
 */
async function ingestFeedsForRegion(region, options = {}) {
  const relevantFeeds = Object.entries(RSS_FEEDS)
    .filter(([_, config]) => config.active && config.regions.includes(region))
    .map(([id]) => id);
  
  return ingestAllFeeds({ ...options, feedIds: relevantFeeds });
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Hourly ingestion of high-priority feeds (news wires)
 */
exports.ingestRSSHourly = onSchedule({
  schedule: "0 * * * *", // Every hour
  timeZone: "UTC",
  memory: "512MiB",
  timeoutSeconds: 300
}, async (event) => {
  logger.info("Starting hourly RSS ingestion (high-priority feeds)");
  
  const highPriorityFeeds = Object.entries(RSS_FEEDS)
    .filter(([_, config]) => config.active && config.priority === 'high')
    .map(([id]) => id);
  
  const results = await ingestAllFeeds({ feedIds: highPriorityFeeds, maxArticlesPerFeed: 20 });
  
  logger.info(`Hourly RSS: ${results.totalIngested} articles ingested`);
});

/**
 * Every 6 hours - all feeds including think tanks
 */
exports.ingestRSSFull = onSchedule({
  schedule: "0 */6 * * *", // Every 6 hours
  timeZone: "UTC",
  memory: "1GiB",
  timeoutSeconds: 540
}, async (event) => {
  logger.info("Starting full RSS ingestion (all feeds)");
  
  const results = await ingestAllFeeds({ maxArticlesPerFeed: 25 });
  
  logger.info(`Full RSS: ${results.totalIngested} articles from ${results.feeds.length} feeds`);
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Manual trigger for RSS ingestion
 */
exports.ingestRSSNow = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const { feeds, region, maxArticles } = req.body || req.query;
    
    let results;
    
    if (region) {
      results = await ingestFeedsForRegion(region, { maxArticlesPerFeed: parseInt(maxArticles) || 20 });
    } else if (feeds) {
      const feedIds = feeds.split(',').map(f => f.trim());
      results = await ingestAllFeeds({ feedIds, maxArticlesPerFeed: parseInt(maxArticles) || 20 });
    } else {
      results = await ingestAllFeeds({ maxArticlesPerFeed: parseInt(maxArticles) || 20 });
    }
    
    return res.json({
      ok: true,
      message: `Ingested ${results.totalIngested} articles from ${results.feeds.length} feeds`,
      results
    });
    
  } catch (error) {
    logger.error("ingestRSSNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get RSS feed status and configuration
 */
exports.getRSSStatus = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const db = getDb();
    const statusSnap = await db.ref('rss_feed_status').once('value');
    const statuses = statusSnap.val() || {};
    
    const feedsWithStatus = Object.entries(RSS_FEEDS).map(([id, config]) => ({
      id,
      ...config,
      status: statuses[id] || { lastFetch: null }
    }));
    
    // Get recent ingestion logs
    const logsSnap = await db.ref('rss_ingestion_logs')
      .orderByKey()
      .limitToLast(10)
      .once('value');
    const recentLogs = logsSnap.val() || {};
    
    return res.json({
      ok: true,
      totalFeeds: feedsWithStatus.length,
      activeFeeds: feedsWithStatus.filter(f => f.active).length,
      feeds: feedsWithStatus,
      recentIngestions: Object.values(recentLogs).reverse()
    });
    
  } catch (error) {
    logger.error("getRSSStatus error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Update feed configuration
 */
exports.updateRSSFeed = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const { feedId, active, reliability, priority } = req.body;
    
    if (!feedId || !RSS_FEEDS[feedId]) {
      return res.status(400).json({ error: "Invalid feedId" });
    }
    
    // Update in-memory (would need restart to take effect)
    // For persistence, store overrides in Firebase
    const db = getDb();
    const overrides = {};
    
    if (active !== undefined) overrides.active = active;
    if (reliability !== undefined) overrides.reliability = parseFloat(reliability);
    if (priority !== undefined) overrides.priority = priority;
    
    await db.ref(`rss_feed_overrides/${feedId}`).update({
      ...overrides,
      updatedAt: Date.now()
    });
    
    return res.json({
      ok: true,
      feedId,
      updated: Object.keys(overrides),
      note: "Overrides saved. Restart functions to apply to in-memory config."
    });
    
  } catch (error) {
    logger.error("updateRSSFeed error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Test a single RSS feed
 */
exports.testRSSFeed = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const { feedId, url } = req.query;
    
    let feedConfig;
    
    if (feedId && RSS_FEEDS[feedId]) {
      feedConfig = RSS_FEEDS[feedId];
    } else if (url) {
      feedConfig = {
        url,
        name: "Test Feed",
        type: "test",
        reliability: 0.5,
        bias: "unknown",
        regions: ["global"]
      };
    } else {
      return res.status(400).json({ error: "Provide feedId or url parameter" });
    }
    
    const result = await fetchRSSFeed(feedConfig);
    
    // Analyze items
    const analysis = {
      total: result.items.length,
      relevant: 0,
      byRegion: {}
    };
    
    for (const item of result.items.slice(0, 20)) {
      const title = item.title || '';
      const desc = item.contentSnippet || item.description || '';
      
      if (isGeopoliticallyRelevant(title, desc)) {
        analysis.relevant++;
        const regions = classifyArticleRegions(title, desc);
        for (const r of regions) {
          analysis.byRegion[r] = (analysis.byRegion[r] || 0) + 1;
        }
      }
    }
    
    return res.json({
      ok: true,
      feedConfig: { name: feedConfig.name, url: feedConfig.url },
      fetch: {
        success: result.success,
        error: result.error,
        feedTitle: result.feedTitle,
        itemCount: result.items.length
      },
      analysis,
      sampleItems: result.items.slice(0, 5).map(item => ({
        title: item.title,
        link: item.link,
        pubDate: item.pubDate,
        regions: classifyArticleRegions(item.title, item.contentSnippet || item.description || ''),
        relevant: isGeopoliticallyRelevant(item.title, item.contentSnippet || item.description || '')
      }))
    });
    
  } catch (error) {
    logger.error("testRSSFeed error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Add a new RSS feed
 */
exports.addRSSFeed = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const { feedId, url, name, type, reliability, bias, regions, priority } = req.body;
    
    if (!feedId || !url || !name) {
      return res.status(400).json({ error: "feedId, url, and name are required" });
    }
    
    const newFeed = {
      url,
      name,
      type: type || 'custom',
      reliability: parseFloat(reliability) || 0.7,
      bias: bias || 'unknown',
      regions: regions ? regions.split(',').map(r => r.trim()) : ['global'],
      priority: priority || 'medium',
      pollInterval: 120,
      active: true,
      addedAt: Date.now(),
      custom: true
    };
    
    // Save to Firebase
    const db = getDb();
    await db.ref(`rss_custom_feeds/${feedId}`).set(newFeed);
    
    return res.json({
      ok: true,
      message: `Feed ${feedId} added`,
      feed: newFeed
    });
    
  } catch (error) {
    logger.error("addRSSFeed error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  // Config
  RSS_FEEDS,
  REGION_KEYWORDS,
  
  // Core functions
  fetchRSSFeed,
  ingestFeed,
  ingestAllFeeds,
  ingestFeedsForRegion,
  classifyArticleRegions,
  isGeopoliticallyRelevant,
  
  // Scheduled
  ingestRSSHourly: exports.ingestRSSHourly,
  ingestRSSFull: exports.ingestRSSFull,
  
  // HTTP
  ingestRSSNow: exports.ingestRSSNow,
  getRSSStatus: exports.getRSSStatus,
  updateRSSFeed: exports.updateRSSFeed,
  testRSSFeed: exports.testRSSFeed,
  addRSSFeed: exports.addRSSFeed
};