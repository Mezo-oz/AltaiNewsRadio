// functions/scrapers.js - Scraper endpoints AND implementations
// Daily intelligence scrapers and manual triggers
// Now includes actual scraper implementations

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, requireAdminUser, recordIngestionSuccess, recordIngestionError } = require('./utils');

// ============================================================
// LAZY LOAD DEPENDENCIES
// ============================================================

let _axios = null;
function getAxios() {
  if (!_axios) {
    _axios = require('axios');
  }
  return _axios;
}

let _cheerio = null;
function getCheerio() {
  if (!_cheerio) {
    _cheerio = require('cheerio');
  }
  return _cheerio;
}

// ============================================================
// SOURCE CONFIGURATION
// ============================================================

const SOURCE_MATRIX = {
  'ISW': { reliability: 0.85, bias: 'pro-western', type: 'think_tank', baseUrl: 'https://www.understandingwar.org' },
  'Reuters': { reliability: 0.90, bias: 'neutral', type: 'wire_service', baseUrl: 'https://www.reuters.com' },
  'AP': { reliability: 0.90, bias: 'neutral', type: 'wire_service', baseUrl: 'https://apnews.com' },
  'BBC': { reliability: 0.85, bias: 'western', type: 'mainstream', baseUrl: 'https://www.bbc.com' },
  'UK_MOD': { reliability: 0.85, bias: 'western', type: 'government', baseUrl: 'https://twitter.com/DefenceHQ' },
  'Al Jazeera': { reliability: 0.80, bias: 'pro-arab', type: 'mainstream', baseUrl: 'https://www.aljazeera.com' },
  'CIT': { reliability: 0.75, bias: 'pro-ukrainian', type: 'osint', baseUrl: 'https://citeam.org' },
  'Rybar': { reliability: 0.70, bias: 'pro-russian', type: 'telegram', baseUrl: 'https://t.me/rybar' },
  'DeepState': { reliability: 0.75, bias: 'pro-ukrainian', type: 'osint', baseUrl: 'https://deepstatemap.live' },
  'TASS': { reliability: 0.50, bias: 'pro-russian', type: 'state_media', baseUrl: 'https://tass.com' },
  'AFP': { reliability: 0.88, bias: 'neutral', type: 'wire_service', baseUrl: 'https://www.afp.com' }
};

const REGION_SEARCH_TERMS = {
  ukraine: ['ukraine', 'russia', 'kyiv', 'zelensky', 'putin', 'donbas', 'crimea'],
  gaza: ['gaza', 'hamas', 'palestinian', 'rafah', 'israel'],
  israel: ['israel', 'idf', 'netanyahu', 'hezbollah', 'tel-aviv'],
  iran: ['iran', 'tehran', 'irgc', 'nuclear', 'sanctions'],
  china: ['china', 'taiwan', 'beijing', 'pla', 'xi-jinping', 'south-china-sea'],
  yemen: ['yemen', 'houthi', 'red-sea', 'saudi'],
  syria: ['syria', 'assad', 'idlib', 'damascus'],
  korea: ['north-korea', 'kim-jong-un', 'pyongyang', 'korean-peninsula']
};

function getSourceConfig(sourceName) {
  return SOURCE_MATRIX[sourceName] || { reliability: 0.5, bias: 'unknown', type: 'unknown' };
}

// ============================================================
// HTTP HELPER
// ============================================================

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const axios = getAxios();
  
  try {
    const response = await axios.get(url, {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        ...options.headers
      },
      ...options
    });
    return response.data;
  } catch (error) {
    logger.warn(`Fetch failed for ${url}: ${error.message}`);
    return null;
  }
}

function parseDate(dateStr) {
  if (!dateStr) return null;
  
  try {
    const isoDate = new Date(dateStr);
    if (!isNaN(isoDate.getTime())) {
      return isoDate.getTime();
    }
    
    if (/today/i.test(dateStr)) return Date.now();
    if (/yesterday/i.test(dateStr)) return Date.now() - 24 * 60 * 60 * 1000;
    if (/(\d+)\s*hours?\s*ago/i.test(dateStr)) {
      const hours = parseInt(dateStr.match(/(\d+)/)[1]);
      return Date.now() - hours * 60 * 60 * 1000;
    }
    if (/(\d+)\s*days?\s*ago/i.test(dateStr)) {
      const days = parseInt(dateStr.match(/(\d+)/)[1]);
      return Date.now() - days * 24 * 60 * 60 * 1000;
    }
    
    return null;
  } catch {
    return null;
  }
}

// ============================================================
// SCRAPER IMPLEMENTATIONS - These are what main.js calls
// ============================================================

/**
 * Scrape ISW (Institute for the Study of War)
 */
async function scrapeISW(region = 'russia_ukraine', limit = 10) {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    let url;
    if (region === 'russia_ukraine' || region === 'ukraine') {
      url = 'https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment';
    } else if (region === 'iran') {
      url = 'https://www.understandingwar.org/backgrounder/iran-update';
    } else {
      url = 'https://www.understandingwar.org/publications';
    }
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const $ = cheerio.load(html);
    
    const selectors = ['.view-content .views-row', '.views-row', 'article', '.node-teaser'];
    
    for (const selector of selectors) {
      $(selector).each((i, el) => {
        if (reports.length >= limit) return false;
        
        const $el = $(el);
        const title = $el.find('h2 a, h3 a, .title a, a.title').first().text().trim();
        const link = $el.find('h2 a, h3 a, .title a, a.title').first().attr('href');
        const snippet = $el.find('.field-content, .teaser, .summary, p').first().text().trim();
        const dateStr = $el.find('.date, .field-name-post-date, time').first().text().trim();
        
        if (title && link) {
          const fullUrl = link.startsWith('http') ? link : `https://www.understandingwar.org${link}`;
          
          reports.push({
            headline: title,
            snippet: snippet.substring(0, 500),
            url: fullUrl,
            timestamp: parseDate(dateStr) || Date.now(),
            source: 'ISW',
            region: region
          });
        }
      });
      
      if (reports.length > 0) break;
    }
    
    logger.info(`ISW scraper found ${reports.length} reports for ${region}`);
    
  } catch (error) {
    logger.error(`ISW scraper error for ${region}:`, error.message);
  }
  
  return reports;
}

/**
 * Scrape Reuters
 */
async function scrapeReuters(region = 'ukraine', limit = 10) {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    const searchTerms = REGION_SEARCH_TERMS[region] || [region];
    const term = searchTerms[0];
    
    const url = `https://www.reuters.com/site-search/?query=${encodeURIComponent(term)}&section=world`;
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const $ = cheerio.load(html);
    
    const selectors = [
      '[data-testid="SearchResultsListArticle"]',
      '.search-result',
      'article',
      '.media-story-card'
    ];
    
    for (const selector of selectors) {
      $(selector).each((i, el) => {
        if (reports.length >= limit) return false;
        
        const $el = $(el);
        const title = $el.find('h3, h2, .headline, [data-testid="Heading"]').first().text().trim();
        const link = $el.find('a').first().attr('href');
        const snippet = $el.find('p, .description').first().text().trim();
        const dateStr = $el.find('time, .date, [data-testid="DateTime"]').first().text().trim();
        
        if (title && link) {
          const fullUrl = link.startsWith('http') ? link : `https://www.reuters.com${link}`;
          
          reports.push({
            headline: title,
            snippet: snippet.substring(0, 500),
            url: fullUrl,
            timestamp: parseDate(dateStr) || Date.now(),
            source: 'Reuters',
            region: region
          });
        }
      });
      
      if (reports.length > 0) break;
    }
    
    logger.info(`Reuters scraper found ${reports.length} reports for ${region}`);
    
  } catch (error) {
    logger.error(`Reuters scraper error for ${region}:`, error.message);
  }
  
  return reports;
}

/**
 * Scrape AP (Associated Press)
 */
async function scrapeAP(region = 'ukraine', limit = 10) {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    const regionUrls = {
      ukraine: 'https://apnews.com/hub/russia-ukraine',
      gaza: 'https://apnews.com/hub/israel-hamas-war',
      israel: 'https://apnews.com/hub/israel-hamas-war',
      china: 'https://apnews.com/hub/china',
      iran: 'https://apnews.com/hub/iran'
    };
    
    const searchTerms = REGION_SEARCH_TERMS[region] || [region];
    const url = regionUrls[region] || `https://apnews.com/search?q=${encodeURIComponent(searchTerms[0])}`;
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const $ = cheerio.load(html);
    
    $('[data-key], .PagePromo, .FeedCard, article').each((i, el) => {
      if (reports.length >= limit) return false;
      
      const $el = $(el);
      const title = $el.find('h2, h3, .headline').first().text().trim();
      const link = $el.find('a').first().attr('href');
      const snippet = $el.find('p, .content').first().text().trim();
      const dateStr = $el.find('time, .timestamp').first().attr('datetime') || $el.find('.timestamp').text();
      
      if (title && link) {
        const fullUrl = link.startsWith('http') ? link : `https://apnews.com${link}`;
        
        reports.push({
          headline: title,
          snippet: snippet.substring(0, 500),
          url: fullUrl,
          timestamp: parseDate(dateStr) || Date.now(),
          source: 'AP',
          region: region
        });
      }
    });
    
    logger.info(`AP scraper found ${reports.length} reports for ${region}`);
    
  } catch (error) {
    logger.error(`AP scraper error for ${region}:`, error.message);
  }
  
  return reports;
}

/**
 * Scrape BBC
 */
async function scrapeBBC(region = 'ukraine', limit = 10) {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    const regionUrls = {
      ukraine: 'https://www.bbc.com/news/world-europe-60125659',
      gaza: 'https://www.bbc.com/news/topics/c2vdnvdg6xxt',
      israel: 'https://www.bbc.com/news/world/middle_east',
      china: 'https://www.bbc.com/news/topics/c83plvepnq1t',
      iran: 'https://www.bbc.com/news/topics/cywd23g0q41t'
    };
    
    const url = regionUrls[region] || `https://www.bbc.com/search?q=${encodeURIComponent(region)}`;
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const $ = cheerio.load(html);
    
    $('[data-testid="edinburgh-card"], .gs-c-promo, article').each((i, el) => {
      if (reports.length >= limit) return false;
      
      const $el = $(el);
      const title = $el.find('h3, h2, .gs-c-promo-heading__title').first().text().trim();
      const link = $el.find('a').first().attr('href');
      const snippet = $el.find('p, .gs-c-promo-summary').first().text().trim();
      const dateStr = $el.find('time').first().attr('datetime');
      
      if (title && link) {
        const fullUrl = link.startsWith('http') ? link : `https://www.bbc.com${link}`;
        
        reports.push({
          headline: title,
          snippet: snippet.substring(0, 500),
          url: fullUrl,
          timestamp: parseDate(dateStr) || Date.now(),
          source: 'BBC',
          region: region
        });
      }
    });
    
    logger.info(`BBC scraper found ${reports.length} reports for ${region}`);
    
  } catch (error) {
    logger.error(`BBC scraper error for ${region}:`, error.message);
  }
  
  return reports;
}

/**
 * Scrape UK MOD
 */
async function scrapeUKMod(limit = 10) {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    const url = 'https://www.gov.uk/government/organisations/ministry-of-defence';
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const $ = cheerio.load(html);
    
    $('.gem-c-document-list__item, .document-row, article').each((i, el) => {
      if (reports.length >= limit) return false;
      
      const $el = $(el);
      const title = $el.find('h2 a, h3 a, .title a').first().text().trim();
      const link = $el.find('a').first().attr('href');
      const snippet = $el.find('p, .summary').first().text().trim();
      const dateStr = $el.find('time, .date').first().text().trim();
      
      const isRelevant = /ukraine|russia|intelligence|defence|military/i.test(title + snippet);
      
      if (title && link && isRelevant) {
        const fullUrl = link.startsWith('http') ? link : `https://www.gov.uk${link}`;
        
        reports.push({
          headline: title,
          snippet: snippet.substring(0, 500),
          url: fullUrl,
          timestamp: parseDate(dateStr) || Date.now(),
          source: 'UK_MOD',
          region: 'ukraine'
        });
      }
    });
    
    logger.info(`UK MOD scraper found ${reports.length} reports`);
    
  } catch (error) {
    logger.error(`UK MOD scraper error:`, error.message);
  }
  
  return reports;
}

/**
 * Scrape CIT (Conflict Intelligence Team)
 */
async function scrapeCIT(region = 'russia_ukraine', limit = 10) {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    const url = 'https://citeam.org/';
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const $ = cheerio.load(html);
    
    $('article, .post, .entry').each((i, el) => {
      if (reports.length >= limit) return false;
      
      const $el = $(el);
      const title = $el.find('h2 a, h3 a, .entry-title a').first().text().trim();
      const link = $el.find('h2 a, h3 a, .entry-title a').first().attr('href');
      const snippet = $el.find('.entry-summary, .excerpt, p').first().text().trim();
      const dateStr = $el.find('time, .date').first().text().trim();
      
      if (title && link) {
        reports.push({
          headline: title,
          snippet: snippet.substring(0, 500),
          url: link,
          timestamp: parseDate(dateStr) || Date.now(),
          source: 'CIT',
          region: 'ukraine'
        });
      }
    });
    
    logger.info(`CIT scraper found ${reports.length} reports`);
    
  } catch (error) {
    logger.error(`CIT scraper error:`, error.message);
  }
  
  return reports;
}

/**
 * Scrape Rybar (Pro-Russian Telegram web mirror)
 */
async function scrapeRybar(region = 'russia_ukraine', limit = 10) {
  const reports = [];
  
  try {
    const url = 'https://t.me/s/rybar';
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const cheerio = getCheerio();
    const $ = cheerio.load(html);
    
    $('.tgme_widget_message').each((i, el) => {
      if (reports.length >= limit) return false;
      
      const $el = $(el);
      const text = $el.find('.tgme_widget_message_text').text().trim();
      const dateStr = $el.find('time').attr('datetime');
      const link = $el.find('.tgme_widget_message_date').attr('href');
      
      if (text && text.length > 50) {
        const headline = text.substring(0, 100) + (text.length > 100 ? '...' : '');
        
        reports.push({
          headline: headline,
          snippet: text.substring(0, 500),
          url: link || 'https://t.me/rybar',
          timestamp: parseDate(dateStr) || Date.now(),
          source: 'Rybar',
          region: 'ukraine'
        });
      }
    });
    
    logger.info(`Rybar scraper found ${reports.length} reports`);
    
  } catch (error) {
    logger.error(`Rybar scraper error:`, error.message);
  }
  
  return reports;
}

/**
 * Scrape Al Jazeera
 */
async function scrapeAlJazeera(region = 'gaza', limit = 10) {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    const regionUrls = {
      gaza: 'https://www.aljazeera.com/tag/gaza/',
      israel: 'https://www.aljazeera.com/tag/israel/',
      iran: 'https://www.aljazeera.com/tag/iran/',
      yemen: 'https://www.aljazeera.com/tag/yemen/'
    };
    
    const url = regionUrls[region] || `https://www.aljazeera.com/search/${encodeURIComponent(region)}`;
    
    const html = await fetchWithTimeout(url);
    if (!html) return reports;
    
    const $ = cheerio.load(html);
    
    $('article, .gc__content, .card').each((i, el) => {
      if (reports.length >= limit) return false;
      
      const $el = $(el);
      const title = $el.find('h3 a, h2 a, .gc__title a').first().text().trim();
      const link = $el.find('a').first().attr('href');
      const snippet = $el.find('p, .gc__excerpt').first().text().trim();
      const dateStr = $el.find('.date, time, .gc__date').first().text().trim();
      
      if (title && link) {
        const fullUrl = link.startsWith('http') ? link : `https://www.aljazeera.com${link}`;
        
        reports.push({
          headline: title,
          snippet: snippet.substring(0, 500),
          url: fullUrl,
          timestamp: parseDate(dateStr) || Date.now(),
          source: 'Al Jazeera',
          region: region
        });
      }
    });
    
    logger.info(`Al Jazeera scraper found ${reports.length} reports for ${region}`);
    
  } catch (error) {
    logger.error(`Al Jazeera scraper error for ${region}:`, error.message);
  }
  
  return reports;
}

// Stub scrapers for less critical sources
async function scrapeAxios(region, limit) { return []; }
async function scrapeBloomberg(region, limit) { return []; }
async function scrapeWSJ(region, limit) { return []; }
async function scrapeSCMP(region, limit) { return []; }
async function scrapeMeduza(region, limit) { return []; }
async function scrapeTASS(region, limit) { return []; }
async function scrapeKyivIndependent(region, limit) { return []; }
async function scrapeOilPrices(limit) { return []; }
async function scrapeUkraineWeather(limit) { return []; }
async function scrapeGenericNews(url, limit) { return []; }

// ============================================================
// TELEGRAM CHANNEL MANAGEMENT
// ============================================================

const DEFAULT_TELEGRAM_CHANNELS = {
  'rybar': { username: 'rybar', region: 'ukraine', active: true, bias: 'pro-russian' },
  'militarychronicles': { username: 'militarychronicles', region: 'ukraine', active: true, bias: 'pro-russian' },
  'ukraine_now': { username: 'ukraine_now', region: 'ukraine', active: true, bias: 'pro-ukrainian' },
  'operativnoZSU': { username: 'operativnoZSU', region: 'ukraine', active: true, bias: 'pro-ukrainian' }
};

async function initializeTelegramChannels() {
  const db = getDb();
  try {
    const snap = await db.ref('telegram_channels').once('value');
    if (!snap.exists()) {
      await db.ref('telegram_channels').set(DEFAULT_TELEGRAM_CHANNELS);
      logger.info('Initialized default Telegram channels');
    }
    return { ok: true };
  } catch (error) {
    logger.error('Failed to initialize Telegram channels:', error.message);
    return { ok: false, error: error.message };
  }
}

async function getTelegramChannels() {
  const db = getDb();
  try {
    const snap = await db.ref('telegram_channels').once('value');
    return snap.val() || DEFAULT_TELEGRAM_CHANNELS;
  } catch (error) {
    logger.error('Failed to get Telegram channels:', error.message);
    return DEFAULT_TELEGRAM_CHANNELS;
  }
}

async function addTelegramChannel(channelId, channelData) {
  const db = getDb();
  await db.ref(`telegram_channels/${channelId}`).set({
    ...channelData,
    addedAt: Date.now()
  });
  return { ok: true, channelId };
}

async function removeTelegramChannel(channelId) {
  const db = getDb();
  await db.ref(`telegram_channels/${channelId}`).remove();
  return { ok: true, channelId };
}

async function updateTelegramChannel(channelId, updates) {
  const db = getDb();
  await db.ref(`telegram_channels/${channelId}`).update(updates);
  return { ok: true, channelId };
}

async function listTelegramChannels() {
  return getTelegramChannels();
}

async function scrapeAllTelegramChannels(client, limit = 15) {
  const reports = [];
  
  // Try to get weighted channels from telegram-sources module
  let channels;
  try {
    const telegramSources = require('./telegram-sources');
    const allChannels = await telegramSources.getChannelsForRegion('ukraine', { activeOnly: true, limit: 20 });
    channels = allChannels;
    logger.info(`Using ${Object.keys(channels).length} weighted channels from telegram-sources`);
  } catch (e) {
    // Fallback to database channels
    channels = await getTelegramChannels();
    logger.info(`Using ${Object.keys(channels).length} channels from database (fallback)`);
  }
  
  // If no Telegram client, fall back to web scraping
  if (!client) {
    logger.info('No Telegram client, using web scraping fallback');
    
    // Scrape via web for active high-priority channels
    const activeChannels = Object.entries(channels)
      .filter(([_, c]) => c.active !== false && (c.priority === 'high' || c.priority === 'medium'))
      .slice(0, 10);
    
    for (const [channelId, config] of activeChannels) {
      try {
        const url = `https://t.me/s/${config.username}`;
        const html = await fetchWithTimeout(url, {}, 20000);
        
        if (!html) continue;
        
        const cheerio = getCheerio();
        const $ = cheerio.load(html);
        
        // Calculate effective weight for this channel
        const weight = calculateChannelWeight(config);
        
        $('.tgme_widget_message').slice(0, limit).each((i, el) => {
          const $el = $(el);
          const text = $el.find('.tgme_widget_message_text').text().trim();
          const dateStr = $el.find('time').attr('datetime');
          const link = $el.find('.tgme_widget_message_date').attr('href');
          
          if (text && text.length > 50) {
            reports.push({
              headline: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
              snippet: text.substring(0, 500),
              url: link || `https://t.me/${config.username}`,
              timestamp: parseDate(dateStr) || Date.now(),
              source: `Telegram:${config.username}`,
              sourceName: config.name || config.username,
              region: config.region || 'ukraine',
              channel: channelId,
              bias: config.bias,
              // Reliability weighting
              sourceReliability: config.learnedReliability || config.baseReliability || 0.6,
              effectiveWeight: weight,
              priority: config.priority,
              backfilled: false
            });
          }
        });
        
        // Update last scraped timestamp
        const db = getDb();
        await db.ref(`telegram_channels/${channelId}/lastScraped`).set(Date.now());
        
        logger.info(`Scraped ${config.username}: found messages, weight=${weight.toFixed(2)}`);
        
        // Small delay between channels
        await new Promise(r => setTimeout(r, 300));
        
      } catch (err) {
        logger.warn(`Failed to scrape ${channelId}:`, err.message);
      }
    }
    
    return reports;
  }
  
  // With Telegram client - scrape more deeply
  try {
    const activeChannels = Object.entries(channels).filter(([_, c]) => c.active !== false);
    
    for (const [channelId, config] of activeChannels) {
      try {
        const entity = await client.getEntity(config.username);
        const messages = await client.getMessages(entity, { limit });
        
        const weight = calculateChannelWeight(config);
        
        for (const msg of messages) {
          if (!msg.message || msg.message.length < 50) continue;
          
          reports.push({
            headline: msg.message.substring(0, 100) + (msg.message.length > 100 ? '...' : ''),
            snippet: msg.message.substring(0, 500),
            url: `https://t.me/${config.username}/${msg.id}`,
            timestamp: msg.date?.getTime() || Date.now(),
            source: `Telegram:${config.username}`,
            sourceName: config.name || config.username,
            region: config.region || 'ukraine',
            channel: channelId,
            bias: config.bias,
            sourceReliability: config.learnedReliability || config.baseReliability || 0.6,
            effectiveWeight: weight,
            priority: config.priority
          });
        }
        
        // Update last scraped
        const db = getDb();
        await db.ref(`telegram_channels/${channelId}/lastScraped`).set(Date.now());
        await db.ref(`telegram_channels/${channelId}/stats/messagesIngested`).transaction(v => (v || 0) + messages.length);
        
        logger.info(`Scraped ${messages.length} from ${config.username}, weight=${weight.toFixed(2)}`);
        
      } catch (err) {
        logger.warn(`Failed to scrape ${channelId}:`, err.message);
      }
    }
    
  } catch (error) {
    logger.error('scrapeAllTelegramChannels error:', error.message);
  }
  
  return reports;
}

/**
 * Calculate effective reliability weight for a channel
 */
function calculateChannelWeight(channel) {
  const baseWeight = channel.learnedReliability || channel.baseReliability || 0.5;
  
  // Priority multiplier
  const priorityMult = { high: 1.2, medium: 1.0, low: 0.8 };
  const pMult = priorityMult[channel.priority] || 1.0;
  
  // Bias penalty for state media
  const biasPenalty = channel.type === 'state' ? 0.8 : 1.0;
  
  // Activity bonus (if recently scraped)
  const lastScraped = channel.lastScraped || 0;
  const hoursSinceScraped = (Date.now() - lastScraped) / (1000 * 60 * 60);
  const activityMult = hoursSinceScraped < 24 ? 1.1 : 1.0;
  
  return Math.min(baseWeight * pMult * biasPenalty * activityMult, 1.0);
}

async function ingestTelegramMessages(messages, region = 'ukraine') {
  const db = getDb();
  const ingested = [];
  
  for (const msg of messages) {
    try {
      const packetId = `tg_${msg.timestamp || Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      
      const packet = {
        sourceName: msg.source || 'Telegram',
        sourceType: 'telegram',
        sourceReliability: 0.6,
        signalDirection: 0,
        signalStrength: 0.5,
        summary: msg.headline,
        fullText: msg.snippet,
        timestamp: msg.timestamp || Date.now(),
        url: msg.url,
        region: msg.region || region,
        tags: [],
        bias: msg.bias
      };
      
      await db.ref(`intel/raw/${packet.region}/${packetId}`).set(packet);
      ingested.push(packetId);
      
    } catch (err) {
      logger.warn('Failed to ingest telegram message:', err.message);
    }
  }
  
  return { ingested: ingested.length };
}

// ============================================================
// INGESTION HELPER
// ============================================================

/**
 * Ingest reports with proper reliability tracking for the learning system
 */
async function ingestReportsEnhanced(reports, source, region, openai) {
  const db = getDb();
  const results = { ingested: 0, errors: [], contributions: [] };
  
  const sourceConfig = getSourceConfig(source);
  
  for (const report of reports) {
    try {
      const packetId = `${source.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${report.timestamp || Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      
      // Use report's reliability if provided, otherwise use source config
      const reliability = report.sourceReliability || report.effectiveWeight || sourceConfig.reliability;
      
      const packet = {
        // Source identification
        sourceName: report.sourceName || source,
        sourceType: report.channel ? 'telegram' : sourceConfig.type,
        sourceReliability: reliability,
        bias: report.bias || sourceConfig.bias,
        
        // Content
        summary: report.headline,
        fullText: report.snippet,
        url: report.url,
        
        // Metadata
        timestamp: report.timestamp || Date.now(),
        ingestedAt: Date.now(),
        region: report.region || region,
        tags: report.tags || [],
        
        // For learning system
        channel: report.channel || null,
        priority: report.priority || 'medium',
        effectiveWeight: report.effectiveWeight || reliability,
        
        // Signal tracking (will be updated by assessment)
        signalDirection: 0,
        signalStrength: 0.5,
        contributedToMarkets: []  // Will be filled when used in assessments
      };
      
      await db.ref(`intel/raw/${packet.region}/${packetId}`).set(packet);
      results.ingested++;
      
      // Track contribution for learning
      results.contributions.push({
        packetId,
        source: packet.sourceName,
        reliability: packet.sourceReliability,
        region: packet.region,
        channel: packet.channel
      });
      
    } catch (err) {
      results.errors.push({ report: report.headline?.substring(0, 50), error: err.message });
    }
  }
  
  // Update source ingestion stats
  try {
    const sourceKey = source.replace(/[^a-zA-Z0-9]/g, '_');
    await db.ref(`ingestionStatus/${sourceKey}/lastIngestion`).set(Date.now());
    await db.ref(`ingestionStatus/${sourceKey}/lastCount`).set(results.ingested);
    await db.ref(`ingestionStatus/${sourceKey}/totalIngested`).transaction(v => (v || 0) + results.ingested);
  } catch (e) {
    // Non-critical
  }
  
  logger.info(`Ingested ${results.ingested}/${reports.length} ${source} reports to ${region}`);
  
  return results;
}

// ============================================================
// BACKFILL FUNCTIONS
// ============================================================

/**
 * Scrape ISW archived reports for a specific date
 * ISW URLs follow pattern: /backgrounder/russian-offensive-campaign-assessment-month-day-year
 */
async function scrapeISWByDate(date, region = 'ukraine') {
  const reports = [];
  const cheerio = getCheerio();
  
  try {
    // Format date for ISW URL
    const d = new Date(date);
    const months = ['january', 'february', 'march', 'april', 'may', 'june', 
                    'july', 'august', 'september', 'october', 'november', 'december'];
    const month = months[d.getMonth()];
    const day = d.getDate();
    const year = d.getFullYear();
    
    // ISW URL patterns vary by report type
    const urls = [
      `https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment-${month}-${day}-${year}`,
      `https://www.understandingwar.org/backgrounder/iran-update-${month}-${day}-${year}`,
    ];
    
    // Try the main Ukraine assessment
    const url = urls[0];
    logger.info(`Attempting ISW backfill for ${date}: ${url}`);
    
    const html = await fetchWithTimeout(url, {}, 20000);
    if (!html) {
      logger.warn(`No ISW report found for ${date}`);
      return reports;
    }
    
    const $ = cheerio.load(html);
    
    // Extract the report content
    const title = $('h1.title, .page-title, h1').first().text().trim() || 
                  `Russian Offensive Campaign Assessment - ${month} ${day}, ${year}`;
    const content = $('.field-name-body, .node-content, article .content, .report-content')
      .first().text().trim().substring(0, 2000);
    
    if (title || content) {
      reports.push({
        headline: title,
        snippet: content.substring(0, 500),
        url: url,
        timestamp: d.getTime(),
        source: 'ISW',
        region: region,
        backfilled: true,
        originalDate: date
      });
      
      logger.info(`Found ISW report for ${date}: ${title.substring(0, 50)}...`);
    }
    
  } catch (error) {
    logger.error(`ISW backfill error for ${date}:`, error.message);
  }
  
  return reports;
}

/**
 * Backfill ISW reports for the last N days
 */
async function backfillISW(days = 7, region = 'ukraine') {
  const results = {
    daysAttempted: days,
    reportsFound: 0,
    reportsIngested: 0,
    dates: []
  };
  
  const today = new Date();
  
  for (let i = 1; i <= days; i++) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split('T')[0];
    
    const reports = await scrapeISWByDate(dateStr, region);
    results.dates.push({ date: dateStr, found: reports.length });
    
    if (reports.length > 0) {
      results.reportsFound += reports.length;
      const ingested = await ingestReportsEnhanced(reports, 'ISW', region, null);
      results.reportsIngested += ingested.ingested;
    }
    
    // Small delay to be nice to ISW servers
    await new Promise(r => setTimeout(r, 1000));
  }
  
  logger.info(`ISW backfill complete: ${results.reportsIngested}/${results.reportsFound} reports ingested`);
  return results;
}

/**
 * Deep Telegram scrape - get more history from channels
 */
async function backfillTelegram(messagesPerChannel = 50) {
  const results = {
    channels: [],
    totalMessages: 0,
    ingested: 0
  };
  
  try {
    const channels = await getTelegramChannels();
    const activeChannels = Object.entries(channels).filter(([_, c]) => c.active !== false);
    
    for (const [channelId, config] of activeChannels) {
      try {
        // Use web scraping for Telegram (no client needed)
        const url = `https://t.me/s/${config.username}`;
        const html = await fetchWithTimeout(url, {}, 20000);
        
        if (!html) {
          results.channels.push({ channel: channelId, status: 'failed', messages: 0 });
          continue;
        }
        
        const cheerio = getCheerio();
        const $ = cheerio.load(html);
        
        const messages = [];
        $('.tgme_widget_message').each((i, el) => {
          if (messages.length >= messagesPerChannel) return false;
          
          const $el = $(el);
          const text = $el.find('.tgme_widget_message_text').text().trim();
          const dateStr = $el.find('time').attr('datetime');
          const link = $el.find('.tgme_widget_message_date').attr('href');
          
          if (text && text.length > 50) {
            messages.push({
              headline: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
              snippet: text.substring(0, 500),
              url: link || `https://t.me/${config.username}`,
              timestamp: parseDate(dateStr) || Date.now(),
              source: `Telegram:${config.username}`,
              region: config.region || 'ukraine',
              bias: config.bias,
              backfilled: true
            });
          }
        });
        
        results.totalMessages += messages.length;
        results.channels.push({ channel: channelId, status: 'ok', messages: messages.length });
        
        // Ingest messages
        if (messages.length > 0) {
          const ingested = await ingestReportsEnhanced(messages, `Telegram:${config.username}`, config.region || 'ukraine', null);
          results.ingested += ingested.ingested;
        }
        
        logger.info(`Backfilled ${messages.length} messages from ${config.username}`);
        
        // Small delay between channels
        await new Promise(r => setTimeout(r, 500));
        
      } catch (err) {
        logger.warn(`Telegram backfill failed for ${channelId}:`, err.message);
        results.channels.push({ channel: channelId, status: 'error', error: err.message });
      }
    }
    
  } catch (error) {
    logger.error('Telegram backfill error:', error.message);
  }
  
  logger.info(`Telegram backfill complete: ${results.ingested}/${results.totalMessages} messages ingested`);
  return results;
}

/**
 * Deep scrape all current sources (more results than normal daily scrape)
 */
async function deepScrapeAllSources(region = 'ukraine') {
  const results = {
    sources: {},
    totalFound: 0,
    totalIngested: 0
  };
  
  const scrapers = [
    { name: 'ISW', fn: () => scrapeISW(region, 15) },
    { name: 'Reuters', fn: () => scrapeReuters(region, 15) },
    { name: 'AP', fn: () => scrapeAP(region, 15) },
    { name: 'BBC', fn: () => scrapeBBC(region, 15) },
    { name: 'AlJazeera', fn: () => scrapeAlJazeera(region === 'ukraine' ? 'gaza' : region, 10) },
    { name: 'UK_MOD', fn: () => scrapeUKMod(10) },
    { name: 'CIT', fn: () => scrapeCIT(region, 10) },
    { name: 'Rybar', fn: () => scrapeRybar(region, 15) }
  ];
  
  for (const scraper of scrapers) {
    try {
      logger.info(`Deep scraping ${scraper.name}...`);
      const reports = await scraper.fn();
      
      results.sources[scraper.name] = { found: reports.length, ingested: 0 };
      results.totalFound += reports.length;
      
      if (reports.length > 0) {
        const ingested = await ingestReportsEnhanced(reports, scraper.name, region, null);
        results.sources[scraper.name].ingested = ingested.ingested;
        results.totalIngested += ingested.ingested;
      }
      
      // Small delay between sources
      await new Promise(r => setTimeout(r, 500));
      
    } catch (err) {
      logger.error(`Deep scrape error for ${scraper.name}:`, err.message);
      results.sources[scraper.name] = { found: 0, ingested: 0, error: err.message };
    }
  }
  
  logger.info(`Deep scrape complete: ${results.totalIngested}/${results.totalFound} reports ingested`);
  return results;
}

/**
 * Master backfill function - runs all backfill operations
 */
async function runFullBackfill(options = {}) {
  const {
    iswDays = 7,
    telegramMessages = 50,
    deepScrape = true,
    regions = ['ukraine']
  } = options;
  
  const startTime = Date.now();
  const results = {
    startTime: new Date().toISOString(),
    isw: null,
    telegram: null,
    deepScrape: {},
    errors: []
  };
  
  try {
    // 1. Backfill ISW historical reports
    logger.info(`Starting ISW backfill for ${iswDays} days...`);
    results.isw = await backfillISW(iswDays, 'ukraine');
  } catch (err) {
    results.errors.push({ stage: 'isw', error: err.message });
  }
  
  try {
    // 2. Backfill Telegram history
    logger.info(`Starting Telegram backfill (${telegramMessages} messages/channel)...`);
    results.telegram = await backfillTelegram(telegramMessages);
  } catch (err) {
    results.errors.push({ stage: 'telegram', error: err.message });
  }
  
  // 3. Deep scrape current sources for each region
  if (deepScrape) {
    for (const region of regions) {
      try {
        logger.info(`Starting deep scrape for ${region}...`);
        results.deepScrape[region] = await deepScrapeAllSources(region);
      } catch (err) {
        results.errors.push({ stage: `deepScrape-${region}`, error: err.message });
      }
    }
  }
  
  results.endTime = new Date().toISOString();
  results.durationMs = Date.now() - startTime;
  
  // Log to database
  const db = getDb();
  const logKey = new Date().toISOString().replace(/[:.]/g, '-');
  await db.ref(`backfill_logs/${logKey}`).set(results);
  
  logger.info(`Full backfill complete in ${results.durationMs}ms`);
  return results;
}

// ============================================================
// BACKTEST: Learn from resolved markets that weren't processed
// ============================================================

/**
 * Find resolved markets that haven't been learned from and trigger learning
 */
async function backtestResolvedMarkets(options = {}) {
  const { regions = ['ukraine', 'gaza', 'israel', 'iran', 'china'], limit = 100 } = options;
  
  const db = getDb();
  const results = {
    scanned: 0,
    alreadyLearned: 0,
    newlyLearned: 0,
    failed: 0,
    markets: []
  };
  
  // Try to load reliability module
  let reliability;
  try {
    reliability = require('./reliability');
    if (!reliability.learnFromResolution) {
      throw new Error('learnFromResolution not found');
    }
  } catch (e) {
    logger.error('Cannot load reliability module:', e.message);
    return { error: 'Reliability module not available', details: e.message };
  }
  
  for (const region of regions) {
    try {
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const markets = marketsSnap.val() || {};
      
      for (const [marketId, market] of Object.entries(markets)) {
        // Skip non-resolved markets
        if (!market.resolved && !market.resolution) continue;
        
        results.scanned++;
        
        // Check if already learned
        const learnedSnap = await db.ref(`system/reliability/predictions/${marketId}/learned`).once('value');
        if (learnedSnap.val() === true) {
          results.alreadyLearned++;
          continue;
        }
        
        // Determine outcome
        let outcome;
        if (market.resolution?.outcome) {
          outcome = market.resolution.outcome;
        } else if (market.resolved === true || market.resolved === 'yes') {
          outcome = 'yes';
        } else if (market.resolved === false || market.resolved === 'no') {
          outcome = 'no';
        } else {
          continue; // Can't determine outcome
        }
        
        // Trigger learning
        try {
          const learnResult = await reliability.learnFromResolution(marketId, outcome);
          
          if (learnResult.learned || learnResult.sourceUpdates?.length > 0) {
            results.newlyLearned++;
            results.markets.push({
              marketId,
              region,
              question: market.question?.substring(0, 60),
              outcome,
              sourcesUpdated: learnResult.sourceUpdates?.length || 0
            });
            
            // Mark as learned
            await db.ref(`system/reliability/predictions/${marketId}/learned`).set(true);
            await db.ref(`system/reliability/predictions/${marketId}/learnedAt`).set(Date.now());
            
            logger.info(`Backtested ${marketId}: ${learnResult.sourceUpdates?.length || 0} sources updated`);
          }
        } catch (learnErr) {
          results.failed++;
          logger.warn(`Failed to learn from ${marketId}:`, learnErr.message);
        }
        
        // Rate limit
        if (results.newlyLearned >= limit) {
          logger.info(`Reached limit of ${limit} markets`);
          break;
        }
      }
      
    } catch (err) {
      logger.error(`Error processing region ${region}:`, err.message);
    }
  }
  
  // Log results
  const logKey = new Date().toISOString().replace(/[:.]/g, '-');
  await db.ref(`backtest_logs/${logKey}`).set({
    ...results,
    timestamp: Date.now()
  });
  
  logger.info(`Backtest complete: ${results.newlyLearned} markets learned, ${results.alreadyLearned} already processed`);
  
  return results;
}

/**
 * Get stats on resolved vs learned markets
 */
async function getBacktestStatus() {
  const db = getDb();
  const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 'yemen', 'korea'];
  
  const stats = {
    total: 0,
    resolved: 0,
    learned: 0,
    pending: 0,
    byRegion: {}
  };
  
  for (const region of regions) {
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = marketsSnap.val() || {};
    
    const regionStats = { total: 0, resolved: 0, learned: 0 };
    
    for (const [marketId, market] of Object.entries(markets)) {
      regionStats.total++;
      stats.total++;
      
      if (market.resolved || market.resolution) {
        regionStats.resolved++;
        stats.resolved++;
        
        const learnedSnap = await db.ref(`system/reliability/predictions/${marketId}/learned`).once('value');
        if (learnedSnap.val() === true) {
          regionStats.learned++;
          stats.learned++;
        }
      }
    }
    
    stats.byRegion[region] = regionStats;
  }
  
  stats.pending = stats.resolved - stats.learned;
  
  return stats;
}

// ============================================================
// HTTP ENDPOINTS (Cloud Functions)
// ============================================================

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
        daily: "/api/runDailyScraperNow",
        telegram: "/api/runTelegramScraper",
        isw: "/api/runISWScraperNow"
      }
    });
    
  } catch (error) {
    logger.error("runScrapersNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.runDailyScraperNow = onRequest({
  timeoutSeconds: 3600,
  memory: "2GiB",
  secrets: ["OPENAI_API_KEY"]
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
    
    logger.info("Manual daily scraper triggered");
    
    // Actually run the scrapers
    const results = {
      isw: await scrapeISW('ukraine', 5),
      reuters: await scrapeReuters('ukraine', 5),
      ap: await scrapeAP('ukraine', 5),
      bbc: await scrapeBBC('ukraine', 5)
    };
    
    // Ingest to database
    let totalIngested = 0;
    for (const [source, reports] of Object.entries(results)) {
      if (reports.length > 0) {
        const ingested = await ingestReportsEnhanced(reports, source.toUpperCase(), 'ukraine', null);
        totalIngested += ingested.ingested;
      }
    }
    
    return res.json({
      ok: true,
      message: "Daily scraper completed",
      results: {
        isw: results.isw.length,
        reuters: results.reuters.length,
        ap: results.ap.length,
        bbc: results.bbc.length
      },
      totalIngested,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error("runDailyScraperNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.runTelegramScraper = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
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
    
    logger.info("Manual telegram scraper triggered");
    
    // Scrape Rybar via web mirror (no Telegram client needed)
    const reports = await scrapeRybar('ukraine', 15);
    
    let ingested = 0;
    if (reports.length > 0) {
      const result = await ingestReportsEnhanced(reports, 'Rybar', 'ukraine', null);
      ingested = result.ingested;
    }
    
    return res.json({
      ok: true,
      message: "Telegram scraper completed",
      found: reports.length,
      ingested,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error("runTelegramScraper error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.runISWScraperNow = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"]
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
    
    const { region = 'ukraine' } = req.body || req.query;
    
    logger.info(`Manual ISW scraper triggered for ${region}`);
    
    const reports = await scrapeISW(region, 10);
    
    let ingested = 0;
    if (reports.length > 0) {
      const result = await ingestReportsEnhanced(reports, 'ISW', region, null);
      ingested = result.ingested;
    }
    
    return res.json({
      ok: true,
      message: "ISW scraper completed",
      region,
      found: reports.length,
      ingested,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error("runISWScraperNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.ingestISWReport = onRequest({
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
    const date = body.date;
    const region = (body.region || "ukraine").toLowerCase();
    const manualUrl = body.url;
    const manualText = body.text;

    logger.info("ingestISWReport triggered", { region, date, hasText: !!manualText, hasUrl: !!manualUrl });

    // If manual text provided, ingest directly
    if (manualText) {
      const report = {
        headline: `ISW Report ${date || new Date().toISOString().split('T')[0]}`,
        snippet: manualText.substring(0, 500),
        url: manualUrl || 'https://www.understandingwar.org',
        timestamp: Date.now(),
        source: 'ISW',
        region
      };
      
      const result = await ingestReportsEnhanced([report], 'ISW', region, null);
      return res.json({ ok: true, ingested: result.ingested });
    }
    
    // Otherwise scrape
    const reports = await scrapeISW(region, 5);
    const result = await ingestReportsEnhanced(reports, 'ISW', region, null);
    
    return res.json({
      ok: true,
      found: reports.length,
      ingested: result.ingested,
      region,
      date: date || new Date().toISOString().split('T')[0]
    });

  } catch (err) {
    logger.error("ingestISWReport error:", err);
    return res.status(500).json({ error: String(err.message) });
  }
});

exports.summarizeLongFormIntel = onRequest({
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

    const body = req.body || {};
    const region = (body.region || "").toLowerCase().trim();
    const longText = body.text || "";

    if (!region || !longText) {
      return res.status(400).json({ error: "region and text required" });
    }

    logger.info("summarizeLongFormIntel triggered", { region, textLength: longText.length });

    // Create summary using first 500 chars as headline
    const report = {
      headline: longText.substring(0, 100) + '...',
      snippet: longText.substring(0, 500),
      url: '',
      timestamp: Date.now(),
      source: 'Manual',
      region
    };
    
    const result = await ingestReportsEnhanced([report], 'Manual', region, null);
    
    return res.json({
      ok: true,
      ingested: result.ingested,
      region,
      inputLength: longText.length
    });

  } catch (err) {
    logger.error("summarizeLongFormIntel error:", err);
    return res.status(500).json({ error: String(err.message) });
  }
});

exports.manageTelegramChannels = onRequest({
  timeoutSeconds: 60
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
    const { action, channelId, channelData } = req.body || {};

    if (action === 'list') {
      const snap = await db.ref('telegram_channels').once('value');
      return res.json({ ok: true, channels: snap.val() || {} });
    }

    if (action === 'add' && channelId && channelData) {
      await db.ref(`telegram_channels/${channelId}`).set({
        ...channelData,
        addedAt: Date.now(),
        addedBy: user.uid
      });
      return res.json({ ok: true, action: 'added', channelId });
    }

    if (action === 'remove' && channelId) {
      await db.ref(`telegram_channels/${channelId}`).remove();
      return res.json({ ok: true, action: 'removed', channelId });
    }

    if (action === 'toggle' && channelId) {
      const snap = await db.ref(`telegram_channels/${channelId}/active`).once('value');
      const newActive = !(snap.val() ?? true);
      await db.ref(`telegram_channels/${channelId}/active`).set(newActive);
      return res.json({ ok: true, action: 'toggled', channelId, active: newActive });
    }

    return res.status(400).json({ error: "Invalid action" });

  } catch (error) {
    logger.error("manageTelegramChannels error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.getScraperHealth = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const db = getDb();
    
    const dailyLogSnap = await db.ref('scraper_logs').orderByKey().limitToLast(5).once('value');
    const telegramLogSnap = await db.ref('telegram_scraper_logs').orderByKey().limitToLast(5).once('value');
    
    return res.json({
      ok: true,
      dailyScraperLogs: dailyLogSnap.val() || {},
      telegramScraperLogs: telegramLogSnap.val() || {}
    });
    
  } catch (error) {
    logger.error("getScraperHealth error:", error);
    return res.status(500).json({ error: error.message });
  }
});

exports.getDataLineage = onRequest({
  timeoutSeconds: 60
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
    
    const { region, marketId } = req.query;
    
    if (!region) {
      return res.status(400).json({ error: "Region required" });
    }
    
    const db = getDb();
    
    const osintSnap = await db.ref(`intel/raw/${region}`).orderByChild('timestamp').limitToLast(20).once('value');
    const osint = osintSnap.val() || {};
    
    const indicatorSnap = await db.ref(`indicators/${region}/_auto`).once('value');
    const indicators = indicatorSnap.val() || {};
    
    return res.json({
      ok: true,
      region,
      marketId: marketId || null,
      osintCount: Object.keys(osint).length,
      indicatorCount: Object.keys(indicators).length,
      recentOsint: Object.entries(osint).slice(-5).map(([id, p]) => ({
        id,
        source: p.sourceName,
        timestamp: p.timestamp,
        summary: (p.summary || '').substring(0, 100)
      }))
    });
    
  } catch (error) {
    logger.error("getDataLineage error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Run full backfill (ISW history + Telegram + deep scrape)
// ============================================================
exports.runBackfill = onRequest({
  timeoutSeconds: 3600,  // 1 hour max
  memory: "2GiB",
  secrets: ["OPENAI_API_KEY"]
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
    
    const body = req.body || req.query;
    const options = {
      iswDays: parseInt(body.iswDays) || 7,
      telegramMessages: parseInt(body.telegramMessages) || 50,
      deepScrape: body.deepScrape !== 'false' && body.deepScrape !== false,
      regions: body.regions ? body.regions.split(',') : ['ukraine']
    };
    
    logger.info("Starting full backfill", options);
    
    const results = await runFullBackfill(options);
    
    return res.json({
      ok: true,
      message: "Backfill completed",
      results
    });
    
  } catch (error) {
    logger.error("runBackfill error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Backfill ISW only (historical reports)
// ============================================================
exports.backfillISWReports = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"]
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
    
    const body = req.body || req.query;
    const days = parseInt(body.days) || 7;
    const region = body.region || 'ukraine';
    
    logger.info(`Starting ISW backfill for ${days} days, region: ${region}`);
    
    const results = await backfillISW(days, region);
    
    return res.json({
      ok: true,
      message: `ISW backfill completed`,
      results
    });
    
  } catch (error) {
    logger.error("backfillISWReports error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Backfill Telegram only (more history from channels)
// ============================================================
exports.backfillTelegramHistory = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"]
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
    
    const body = req.body || req.query;
    const messagesPerChannel = parseInt(body.messages) || 50;
    
    logger.info(`Starting Telegram backfill (${messagesPerChannel} messages/channel)`);
    
    const results = await backfillTelegram(messagesPerChannel);
    
    return res.json({
      ok: true,
      message: `Telegram backfill completed`,
      results
    });
    
  } catch (error) {
    logger.error("backfillTelegramHistory error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Deep scrape all sources (more results than daily)
// ============================================================
exports.runDeepScrape = onRequest({
  timeoutSeconds: 900,
  memory: "2GiB",
  secrets: ["OPENAI_API_KEY"]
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
    
    const body = req.body || req.query;
    const region = body.region || 'ukraine';
    
    logger.info(`Starting deep scrape for ${region}`);
    
    const results = await deepScrapeAllSources(region);
    
    return res.json({
      ok: true,
      message: `Deep scrape completed for ${region}`,
      results
    });
    
  } catch (error) {
    logger.error("runDeepScrape error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Backtest resolved markets - trigger learning for past resolutions
// ============================================================
exports.backtestMarkets = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB"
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
    
    const body = req.body || req.query;
    const options = {
      regions: body.regions ? body.regions.split(',') : undefined,
      limit: parseInt(body.limit) || 100
    };
    
    logger.info("Starting backtest of resolved markets", options);
    
    const results = await backtestResolvedMarkets(options);
    
    return res.json({
      ok: true,
      message: "Backtest completed",
      results
    });
    
  } catch (error) {
    logger.error("backtestMarkets error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get backtest status - how many resolved markets are pending learning
// ============================================================
exports.getBacktestStatus = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const stats = await getBacktestStatus();
    
    return res.json({
      ok: true,
      stats,
      summary: `${stats.pending} markets pending learning (${stats.learned}/${stats.resolved} resolved markets processed)`
    });
    
  } catch (error) {
    logger.error("getBacktestStatus error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// EXPORT SCRAPER FUNCTIONS FOR main.js
// These are what getScrapers() in main.js needs
// ============================================================

exports.scrapeISW = scrapeISW;
exports.scrapeReuters = scrapeReuters;
exports.scrapeAP = scrapeAP;
exports.scrapeBBC = scrapeBBC;
exports.scrapeUKMod = scrapeUKMod;
exports.scrapeCIT = scrapeCIT;
exports.scrapeRybar = scrapeRybar;
exports.scrapeAlJazeera = scrapeAlJazeera;
exports.scrapeAxios = scrapeAxios;
exports.scrapeBloomberg = scrapeBloomberg;
exports.scrapeWSJ = scrapeWSJ;
exports.scrapeSCMP = scrapeSCMP;
exports.scrapeMeduza = scrapeMeduza;
exports.scrapeTASS = scrapeTASS;
exports.scrapeKyivIndependent = scrapeKyivIndependent;
exports.scrapeOilPrices = scrapeOilPrices;
exports.scrapeUkraineWeather = scrapeUkraineWeather;
exports.scrapeGenericNews = scrapeGenericNews;

// Telegram functions
exports.scrapeAllTelegramChannels = scrapeAllTelegramChannels;
exports.ingestTelegramMessages = ingestTelegramMessages;
exports.getTelegramChannels = getTelegramChannels;
exports.addTelegramChannel = addTelegramChannel;
exports.removeTelegramChannel = removeTelegramChannel;
exports.updateTelegramChannel = updateTelegramChannel;
exports.listTelegramChannels = listTelegramChannels;
exports.initializeTelegramChannels = initializeTelegramChannels;

// Also export config
exports.SOURCE_MATRIX = SOURCE_MATRIX;
exports.REGION_SEARCH_TERMS = REGION_SEARCH_TERMS;
exports.getSourceConfig = getSourceConfig;
exports.ingestReportsEnhanced = ingestReportsEnhanced;

// Backfill functions
exports.scrapeISWByDate = scrapeISWByDate;
exports.backfillISW = backfillISW;
exports.backfillTelegram = backfillTelegram;
exports.deepScrapeAllSources = deepScrapeAllSources;
exports.runFullBackfill = runFullBackfill;

// Backtest functions (learning from resolved markets)
exports.backtestResolvedMarkets = backtestResolvedMarkets;
exports.getBacktestStatus = getBacktestStatus;

// Channel weight calculation
exports.calculateChannelWeight = calculateChannelWeight;