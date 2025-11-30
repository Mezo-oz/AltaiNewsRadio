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
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 
        'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)',
        'Accept': 'application/rss+xml'
      },
      timeout: 15000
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
    
  } catch (error) {
    logger.error('Error scraping Reuters:', error.message);
  }
  
  // Fetch full content for each article
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      
      // Reuters article content selectors
      const content = $('article').text().trim() ||
                     $('[data-testid="paragraph"]').map((_, el) => $(el).text()).get().join(' ') ||
                     $('.article-body').text().trim();
      
      report.content = content.substring(0, 10000);
      
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch Reuters article ${report.url}:`, error.message);
      report.content = report.summary; // Fall back to RSS description
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
}

// ============================================================
// ASSOCIATED PRESS SCRAPER
// ============================================================

async function scrapeAP(region, maxReports = 10) {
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
  
  try {
    const response = await axios.get(rssUrl, {
      headers: { 
        'User-Agent': 'Mozilla/5.0 (compatible; AltaiBot/1.0)',
        'Accept': 'application/rss+xml'
      },
      timeout: 15000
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
    
  } catch (error) {
    logger.error('Error scraping AP:', error.message);
  }
  
  // Fetch full content
  for (const report of reports) {
    try {
      const response = await axios.get(report.url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 15000
      });
      
      const $ = cheerio.load(response.data);
      
      // AP article selectors
      const content = $('article').text().trim() ||
                     $('.RichTextStoryBody').text().trim() ||
                     $('[data-key="article-body"]').text().trim();
      
      report.content = content.substring(0, 10000);
      
      await sleep(1000);
      
    } catch (error) {
      logger.warn(`Failed to fetch AP article ${report.url}:`, error.message);
      report.content = report.summary;
    }
  }
  
  return reports.filter(r => r.content && r.content.length > 100);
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
// EXPORTS
// ============================================================

module.exports = {
  // Source matrix
  SOURCE_MATRIX,
  getSourceConfig,
  getAdjustedReliability,
  
  // Scrapers
  scrapeISW,
  scrapeCIT,
  scrapeRybar,
  scrapeReuters,
  scrapeAP,
  scrapeUKMod,
  
  // Ingestion
  ingestReports,
  ingestReportsEnhanced,
  ingestReportsWithIndicators,
  
  // Event & Prediction extraction
  extractEventDates,
  extractPredictions,
  savePrediction,
  
  // Helpers
  buildIndicatorExtractionPrompt,
  chunkText,
  createEmbedding
};