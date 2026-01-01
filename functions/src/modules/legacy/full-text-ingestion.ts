/**
 * Full-Text Article Ingestion System (HARDENED)
 * 
 * Includes:
 * ✅ Minimum text length gate (no silent garbage)
 * ✅ URL canonicalization + content hashing (no duplicates)
 * ✅ Heartbeat/lastSuccess tracking
 * ✅ ISW section structure preservation
 * ✅ Source reliability tiers
 * 
 * Add to: functions/src/modules/full-text-ingestion.ts
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import * as crypto from 'crypto';
import {
  getDb,
  getAxios,
  getCheerio,
  sleep
} from '../utils';

// ============================================================
// CONSTANTS
// ============================================================

// CRITICAL: Minimum text length to consider valid
const MIN_TEXT_LENGTH = 800;  // Characters - reject anything shorter
const MIN_TEXT_LENGTH_TIER1 = 1200;  // Higher bar for tier1 sources
const MIN_WORD_COUNT = 150;   // Words - reject anything shorter

// Rate limits per source (ms)
const RATE_LIMITS: Record<string, number> = {
  'Reuters': 2500,
  'AP News': 2500,
  'BBC': 2000,
  'Al Jazeera': 1500,
  'The Guardian': 2000,
  'ISW': 1500,
  'Critical Threats': 1500,
  'default': 1500
};

// Rejection reasons for debugging
type RejectionReason = 'too_short' | 'no_title' | 'selector_fail' | 'fetch_fail' | 'duplicate';

// ============================================================
// SOURCE REGISTRY - With reliability tiers
// ============================================================

interface SourceConfig {
  name: string;
  reliability: number;
  reliabilityTier: 'tier1' | 'tier2' | 'tier3';
  sourceType: 'wire' | 'analysis' | 'news' | 'government';
  bias: string;
  selectors: {
    title: string;
    content: string;
    date: string;
    author: string;
  };
  sectionHeaders?: string[];
  removeSelectors: string[];
  baseUrl: string;
  rssUrl?: string;
  regions: string[];
}

const SOURCE_REGISTRY: Record<string, SourceConfig> = {
  'reuters.com': {
    name: 'Reuters',
    reliability: 0.92,
    reliabilityTier: 'tier1',
    sourceType: 'wire',
    bias: 'neutral',
    baseUrl: 'https://www.reuters.com',
    rssUrl: 'https://www.reuters.com/world/rss',
    regions: ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'],
    selectors: {
      title: 'h1[data-testid="Heading"], h1.article-header__title, article h1, h1',
      content: '[data-testid*="paragraph"], .article-body p, article p, [class*="ArticleBody"] p, main p',
      date: 'time[datetime], [data-testid="publishing-date"], .article-header__date',
      author: '[data-testid="AuthorName"], .author-name, [class*="Author"]'
    },
    removeSelectors: ['aside', '.ad', '.related-content', 'script', 'style', 'nav', 'footer', '[data-testid="related-content"]']
  },

  'apnews.com': {
    name: 'AP News',
    reliability: 0.93,
    reliabilityTier: 'tier1',
    sourceType: 'wire',
    bias: 'neutral',
    baseUrl: 'https://apnews.com',
    rssUrl: 'https://apnews.com/rss',
    regions: ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'],
    selectors: {
      title: 'h1.Page-headline, h1[class*="Headline"], article h1, h1',
      content: '.RichTextStoryBody p, .Article p, article p, [class*="StoryBody"] p, main p',
      date: '.Timestamp, time[datetime], [class*="Timestamp"]',
      author: '.Page-authors, .byline, [class*="Author"]'
    },
    removeSelectors: ['.ad', '.related', 'aside', 'script', 'style', 'nav', 'footer']
  },

  'bbc.com': {
    name: 'BBC',
    reliability: 0.88,
    reliabilityTier: 'tier1',
    sourceType: 'news',
    bias: 'western',
    baseUrl: 'https://www.bbc.com',
    rssUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    regions: ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'],
    selectors: {
      title: 'h1#main-heading, h1[id*="heading"], article h1, h1',
      content: '[data-component="text-block"] p, [data-testid="paragraph"] p, article p, .ssrcss-uf6wea-RichTextComponentWrapper p, .article__body p, main p',
      date: 'time[datetime], [data-testid="timestamp"]',
      author: '[data-testid="byline"], .author-name, .ssrcss-68pt20-Text-TextContributorName'
    },
    removeSelectors: ['.ad', 'aside', 'nav', 'footer', 'script', 'style', '[data-component="links-block"]', '[data-component="image-block"]']
  },

  'aljazeera.com': {
    name: 'Al Jazeera',
    reliability: 0.82,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    bias: 'pro-arab',
    baseUrl: 'https://www.aljazeera.com',
    rssUrl: 'https://www.aljazeera.com/xml/rss/all.xml',
    regions: ['gaza', 'israel', 'yemen', 'syria', 'iran'],
    selectors: {
      title: 'h1.article__title, header h1, article h1, h1',
      content: '.wysiwyg p, .article__body p, article p, [class*="article-body"] p, main p',
      date: '.article__date time, time[datetime], [class*="date"]',
      author: '.article__author-name, [class*="author"], .byline'
    },
    removeSelectors: ['.ad', 'aside', '.related', 'script', 'style', 'nav', 'footer', '.more-on']
  },

  'understandingwar.org': {
    name: 'ISW',
    reliability: 0.90,
    reliabilityTier: 'tier1',
    sourceType: 'analysis',
    bias: 'pro-western',
    baseUrl: 'https://www.understandingwar.org',
    regions: ['ukraine', 'russia', 'iran', 'china'],
    sectionHeaders: [
      'Key Takeaways',
      'Russian Offensive Campaign Assessment',
      'Ukrainian Counteroffensive',
      'Russian Main Effort',
      'Supporting Effort',
      'Russian Activity',
      'Iranian Activity',
      'Significant Activity'
    ],
    selectors: {
      title: 'h1',
      content: '.field-name-body p, .body-content p, article p, .node-content p, .entry-content p, main p',
      date: '.field-name-post-date, .date, time',
      author: '.field-name-field-author'
    },
    removeSelectors: ['.sidebar', 'nav', 'footer', 'script', 'style', '.share-buttons', '.social', '.related']
  },

  'criticalthreats.org': {
    name: 'Critical Threats',
    reliability: 0.87,
    reliabilityTier: 'tier1',
    sourceType: 'analysis',
    bias: 'pro-western',
    baseUrl: 'https://www.criticalthreats.org',
    regions: ['iran', 'yemen', 'gaza', 'israel'],
    sectionHeaders: ['Key Takeaways', 'Iran Update', 'Gaza Assessment'],
    selectors: {
      title: 'h1.entry-title, h1',
      content: '.entry-content p, article p',
      date: '.entry-date, time[datetime]',
      author: '.author'
    },
    removeSelectors: ['.sidebar', 'script', 'style']
  },

  'theguardian.com': {
    name: 'The Guardian',
    reliability: 0.85,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    bias: 'liberal',
    baseUrl: 'https://www.theguardian.com',
    rssUrl: 'https://www.theguardian.com/world/rss',
    regions: ['ukraine', 'gaza', 'israel', 'iran', 'china'],
    selectors: {
      title: 'h1[class*="headline"], article h1, h1',
      content: '.article-body-commercial-selector p, [data-gu-name="body"] p, article p, #maincontent p, main p',
      date: 'time[datetime], [class*="timestamp"]',
      author: 'address a, [rel="author"], [class*="byline"]'
    },
    removeSelectors: ['.ad', 'aside', 'script', 'style', 'nav', 'footer', '.related', 'figure']
  }
};

// ============================================================
// TYPES
// ============================================================

interface ExtractedSection {
  header: string;
  content: string;
}

interface ExtractedArticle {
  url: string;
  canonicalUrl: string;
  contentHash: string;
  title: string;
  content: string;
  cleanText: string;
  sections?: ExtractedSection[];
  wordCount: number;
  publishedDate: string | null;
  author: string | null;
  source: string;
  sourceReliability: number;
  sourceReliabilityTier: 'tier1' | 'tier2' | 'tier3';
  sourceType: 'wire' | 'analysis' | 'news' | 'government';
  sourceBias: string;
  fetchedAt: number;
  quality: 'high' | 'medium' | 'low';
  regions: string[];
}

interface RSSItem {
  title: string;
  link: string;
  pubDate: string;
  description?: string;
}

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

function generateContentHash(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex').substring(0, 16);
}

function canonicalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.search = '';
    parsed.hash = '';
    parsed.hostname = parsed.hostname.replace(/^(www\.|m\.|amp\.)/, '');
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return url;
  }
}

// Track rejections for debugging and source health monitoring
async function trackRejection(source: string, reason: RejectionReason, charCount: number, wordCount: number): Promise<void> {
  try {
    const db = getDb();
    const sourceKey = source.toLowerCase().replace(/\s+/g, '_');
    const now = Date.now();
    
    // Log individual rejection
    await db.ref(`extraction_rejections/${sourceKey}/${now}`).set({
      reason,
      charCount,
      wordCount,
      timestamp: now
    });
    
    // Update source health metrics
    const healthRef = db.ref(`source_health/${sourceKey}`);
    const healthSnap = await healthRef.once('value');
    const health = healthSnap.val() || { rejections: 0, successes: 0 };
    
    await healthRef.update({
      rejections: (health.rejections || 0) + 1,
      lastRejection: now,
      lastRejectionReason: reason
    });
  } catch (err) {
    // Don't fail extraction due to metrics
    logger.warn('[TrackRejection] Failed to log:', err);
  }
}

// Track successful extractions for source health
async function trackSuccess(source: string, wordCount: number): Promise<void> {
  try {
    const db = getDb();
    const sourceKey = source.toLowerCase().replace(/\s+/g, '_');
    
    const healthRef = db.ref(`source_health/${sourceKey}`);
    const healthSnap = await healthRef.once('value');
    const health = healthSnap.val() || { rejections: 0, successes: 0, totalWords: 0 };
    
    const newSuccesses = (health.successes || 0) + 1;
    const newTotalWords = (health.totalWords || 0) + wordCount;
    
    await healthRef.update({
      successes: newSuccesses,
      totalWords: newTotalWords,
      avgWordCount: Math.round(newTotalWords / newSuccesses),
      lastSuccess: Date.now(),
      rejectionRate: health.rejections / (health.rejections + newSuccesses)
    });
  } catch (err) {
    logger.warn('[TrackSuccess] Failed to log:', err);
  }
}

function splitIntoSections(text: string, headers: string[]): ExtractedSection[] {
  const sections: ExtractedSection[] = [];
  const headerPattern = new RegExp(`(${headers.join('|')})`, 'gi');
  const parts = text.split(headerPattern);
  
  let currentHeader = 'Introduction';
  let currentContent = '';
  
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    
    const isHeader = headers.some(h => trimmed.toLowerCase() === h.toLowerCase());
    
    if (isHeader) {
      if (currentContent.trim()) {
        sections.push({ header: currentHeader, content: currentContent.trim() });
      }
      currentHeader = trimmed;
      currentContent = '';
    } else {
      currentContent += ' ' + trimmed;
    }
  }
  
  if (currentContent.trim()) {
    sections.push({ header: currentHeader, content: currentContent.trim() });
  }
  
  return sections;
}

// ============================================================
// CORE EXTRACTION
// ============================================================

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function getSourceConfig(url: string): SourceConfig | null {
  const domain = new URL(url).hostname.replace('www.', '');
  if (SOURCE_REGISTRY[domain]) return SOURCE_REGISTRY[domain];
  for (const [key, config] of Object.entries(SOURCE_REGISTRY)) {
    if (domain.includes(key) || key.includes(domain)) return config;
  }
  return null;
}

async function fetchArticleHtml(url: string): Promise<string | null> {
  const axios = getAxios();
  try {
    const response = await axios.get(url, { timeout: 30000, headers: HEADERS, maxRedirects: 5 });
    return response.data;
  } catch (error: any) {
    logger.error(`[Fetch] Failed for ${url}:`, error.message);
    return null;
  }
}

async function extractWithConfig(html: string, url: string, config: SourceConfig): Promise<ExtractedArticle | null> {
  const cheerio = getCheerio();
  const $ = cheerio.load(html);
  
  config.removeSelectors.forEach(sel => $(sel).remove());
  
  const title = $(config.selectors.title).first().text().trim();
  if (!title) {
    await trackRejection(config.name, 'no_title', 0, 0);
    return null;
  }
  
  const paragraphs: string[] = [];
  $(config.selectors.content).each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 30) {
      // Avoid duplicates
      if (!paragraphs.some(p => p.includes(text.substring(0, 50)) || text.includes(p.substring(0, 50)))) {
        paragraphs.push(text);
      }
    }
  });
  
  // If not enough content found, try more aggressive extraction
  if (paragraphs.join(' ').split(/\s+/).length < 200) {
    logger.info(`[Extract] Primary selectors found only ${paragraphs.length} paragraphs, trying aggressive extraction for ${url}`);
    
    // Try getting content from common content divs
    const fallbackSelectors = ['.field-name-body', '.body-content', '.entry-content', '.article-body', 'article', 'main', '#content', '.content'];
    
    for (const selector of fallbackSelectors) {
      $(selector).each((_, el) => {
        const text = $(el).text().trim();
        if (text.length > 500) {
          // Split into paragraphs
          text.split(/\n\n+/).forEach(p => {
            const trimmed = p.trim();
            if (trimmed.length > 50 && !paragraphs.some(existing => 
              existing.includes(trimmed.substring(0, 50)) || trimmed.includes(existing.substring(0, 50))
            )) {
              paragraphs.push(trimmed);
            }
          });
        }
      });
    }
  }
  
  const cleanText = paragraphs.join('\n\n');
  const wordCount = cleanText.split(/\s+/).length;
  
  // ⚠️ CRITICAL: Tiered minimum text length gate
  const minLength = config.reliabilityTier === 'tier1' ? MIN_TEXT_LENGTH_TIER1 : MIN_TEXT_LENGTH;
  if (cleanText.length < minLength || wordCount < MIN_WORD_COUNT) {
    logger.error(`[Extract] REJECTED: Too short (${cleanText.length} chars, ${wordCount} words, need ${minLength}) for ${url}`);
    await trackRejection(config.name, 'too_short', cleanText.length, wordCount);
    return null;
  }
  
  let sections: ExtractedSection[] | undefined;
  if (config.sectionHeaders && config.sectionHeaders.length > 0) {
    sections = splitIntoSections(cleanText, config.sectionHeaders);
  }
  
  let quality: 'high' | 'medium' | 'low' = 'low';
  if (wordCount > 500) quality = 'high';
  else if (wordCount > 200) quality = 'medium';
  
  let publishedDate: string | null = null;
  const dateEl = $(config.selectors.date).first();
  if (dateEl.length) publishedDate = dateEl.attr('datetime') || dateEl.text().trim();
  
  const author = $(config.selectors.author).first().text().trim() || null;
  const regions = detectRegions(title + ' ' + cleanText);
  const contentHash = generateContentHash(cleanText);
  
  return {
    url,
    canonicalUrl: canonicalizeUrl($('link[rel="canonical"]').attr('href') || url),
    contentHash,
    title,
    content: cleanText,
    cleanText,
    sections,
    wordCount,
    publishedDate,
    author,
    source: config.name,
    sourceReliability: config.reliability,
    sourceReliabilityTier: config.reliabilityTier,
    sourceType: config.sourceType,
    sourceBias: config.bias,
    fetchedAt: Date.now(),
    quality,
    regions
  };
}

async function extractFallback(html: string, url: string): Promise<ExtractedArticle | null> {
  const cheerio = getCheerio();
  const $ = cheerio.load(html);
  const domain = new URL(url).hostname.replace('www.', '');
  
  $('script, style, nav, footer, aside, .ad').remove();
  
  const title = $('h1').first().text().trim() || $('title').text().trim();
  if (!title) return null;
  
  const paragraphs: string[] = [];
  $('article p, main p, .content p').each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 30) paragraphs.push(text);
  });
  
  const cleanText = paragraphs.join('\n\n');
  const wordCount = cleanText.split(/\s+/).length;
  
  if (cleanText.length < MIN_TEXT_LENGTH || wordCount < MIN_WORD_COUNT) {
    logger.error(`[Extract] REJECTED (fallback): Too short for ${url}`);
    await trackRejection(domain, 'too_short', cleanText.length, wordCount);
    return null;
  }
  
  return {
    url,
    canonicalUrl: canonicalizeUrl(url),
    contentHash: generateContentHash(cleanText),
    title,
    content: cleanText,
    cleanText,
    wordCount,
    publishedDate: null,
    author: null,
    source: domain,
    sourceReliability: 0.5,
    sourceReliabilityTier: 'tier3',
    sourceType: 'news',
    sourceBias: 'unknown',
    fetchedAt: Date.now(),
    quality: wordCount > 300 ? 'medium' : 'low',
    regions: detectRegions(title + ' ' + cleanText)
  };
}

function detectRegions(text: string): string[] {
  const textLower = text.toLowerCase();
  const regions: string[] = [];
  
  const regionKeywords: Record<string, string[]> = {
    'ukraine': ['ukraine', 'kyiv', 'zelensky', 'donbas', 'kharkiv', 'crimea'],
    'russia': ['russia', 'putin', 'kremlin', 'moscow'],
    'gaza': ['gaza', 'hamas', 'rafah', 'palestinian'],
    'israel': ['israel', 'idf', 'netanyahu'],
    'iran': ['iran', 'tehran', 'irgc'],
    'china': ['china', 'beijing', 'pla', 'xi jinping'],
    'taiwan': ['taiwan', 'taipei'],
    'yemen': ['yemen', 'houthi', 'red sea'],
    'syria': ['syria', 'assad', 'damascus'],
  };
  
  for (const [region, keywords] of Object.entries(regionKeywords)) {
    if (keywords.some(kw => textLower.includes(kw))) regions.push(region);
  }
  
  return regions.length > 0 ? regions : ['general'];
}

export async function extractFullArticle(url: string): Promise<ExtractedArticle | null> {
  logger.info(`[Extract] Processing: ${url}`);
  
  const html = await fetchArticleHtml(url);
  if (!html) return null;
  
  const config = getSourceConfig(url);
  const article = config ? await extractWithConfig(html, url, config) : await extractFallback(html, url);
  
  if (article) logger.info(`[Extract] ✅ "${article.title}" - ${article.wordCount} words`);
  return article;
}

// ============================================================
// STORAGE WITH DEDUPLICATION
// ============================================================

async function isDuplicate(contentHash: string): Promise<boolean> {
  const db = getDb();
  const existing = await db.ref(`content_hashes/${contentHash}`).once('value');
  return existing.exists();
}

async function storeArticle(article: ExtractedArticle): Promise<string | null> {
  const db = getDb();
  
  if (await isDuplicate(article.contentHash)) {
    logger.info(`[Store] Skipping duplicate: ${article.contentHash}`);
    await trackRejection(article.source, 'duplicate', article.cleanText.length, article.wordCount);
    return null;
  }
  
  const articleId = `art-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const sourceKey = article.source.toLowerCase().replace(/\s+/g, '_');
  
  await db.ref(`content_hashes/${article.contentHash}`).set({
    articleId, source: article.source, url: article.canonicalUrl, storedAt: Date.now()
  });
  
  await db.ref(`raw_articles/${sourceKey}/${articleId}`).set({
    id: articleId,
    url: article.url,
    canonicalUrl: article.canonicalUrl,
    contentHash: article.contentHash,
    title: article.title,
    cleanText: article.cleanText,
    sections: article.sections || null,
    wordCount: article.wordCount,
    publishedDate: article.publishedDate,
    author: article.author,
    source: article.source,
    reliability: article.sourceReliability,
    reliabilityTier: article.sourceReliabilityTier,
    sourceType: article.sourceType,
    quality: article.quality,
    fetchedAt: article.fetchedAt,
    regions: article.regions
  });
  
  for (const region of article.regions) {
    const packetId = `${articleId}-${region}`;
    
    let structuredContent = article.cleanText;
    if (article.sections && article.sections.length > 0) {
      structuredContent = article.sections.map(s => `### ${s.header}\n${s.content}`).join('\n\n');
    }
    
    await db.ref(`osint_packets/${region}/packets/${packetId}`).set({
      id: packetId,
      title: article.title,
      summary: article.cleanText.substring(0, 500),
      fullText: structuredContent,
      sections: article.sections || null,
      source: article.source,
      sourceType: article.sourceType,
      reliabilityTier: article.sourceReliabilityTier,
      url: article.url,
      region,
      timestamp: article.fetchedAt,
      reliability: article.sourceReliability,
      quality: article.quality,
      wordCount: article.wordCount,
      normalized: true
    });
  }
  
  // Track successful extraction for source health
  await trackSuccess(article.source, article.wordCount);
  
  return articleId;
}

// ============================================================
// RSS PARSING
// ============================================================

async function fetchRSSFeed(rssUrl: string): Promise<RSSItem[]> {
  const axios = getAxios();
  const cheerio = getCheerio();
  const items: RSSItem[] = [];
  
  try {
    const response = await axios.get(rssUrl, { timeout: 20000 });
    const $ = cheerio.load(response.data, { xmlMode: true });
    
    $('item').each((_, el) => {
      const $item = $(el);
      items.push({
        title: $item.find('title').text().trim(),
        link: $item.find('link').text().trim() || $item.find('guid').text().trim(),
        pubDate: $item.find('pubDate').text().trim(),
        description: $item.find('description').text().trim()
      });
    });
  } catch (error: any) {
    logger.error(`[RSS] Failed: ${rssUrl}:`, error.message);
  }
  
  return items;
}

// ============================================================
// SCHEDULED INGESTION
// ============================================================

export const dailyFullTextIngestion = onSchedule(
  { schedule: '0 7 * * *', timeZone: 'UTC', memory: '2GiB', timeoutSeconds: 540, retryCount: 2 },
  async () => {
    logger.info('[Scheduled] Starting daily full-text ingestion...');
    
    const db = getDb();
    const startTime = Date.now();
    let totalArticles = 0;
    let duplicatesSkipped = 0;
    let rejectedShort = 0;
    const errors: string[] = [];
    
    const sourcesWithRss = Object.entries(SOURCE_REGISTRY).filter(([_, c]) => c.rssUrl);
    
    for (const [, config] of sourcesWithRss) {
      try {
        logger.info(`[Ingest] Processing ${config.name}...`);
        const rssItems = await fetchRSSFeed(config.rssUrl!);
        let processed = 0;
        
        for (const item of rssItems.slice(0, 15)) {
          if (processed >= 10) break;
          
          const article = await extractFullArticle(item.link);
          if (!article) { rejectedShort++; continue; }
          
          const stored = await storeArticle(article);
          if (stored) { totalArticles++; processed++; }
          else { duplicatesSkipped++; }
          
          // Per-source rate limiting
          const rateLimit = RATE_LIMITS[config.name] || RATE_LIMITS['default'];
          await sleep(rateLimit);
        }
        
        logger.info(`[Ingest] ${config.name}: ${processed} stored`);
      } catch (error: any) {
        logger.error(`[Ingest] ${config.name} failed:`, error.message);
        errors.push(`${config.name}: ${error.message}`);
      }
      
      await sleep(3000);
    }
    
    const success = totalArticles > 0 && errors.length < 3;
    
    // ✅ HEARTBEAT
    await db.ref('ingestion_status/full_text').set({
      lastRun: Date.now(),
      lastSuccess: success ? Date.now() : null,
      articlesIngested: totalArticles,
      duplicatesSkipped,
      rejectedShort,
      errorCount: errors.length
    });
    
    if (success) {
      await db.ref('system/ingestion/lastSuccess').set({
        job: 'dailyFullTextIngestion',
        timestamp: Date.now(),
        articlesIngested: totalArticles
      });
    }
    
    await db.ref(`ingestion_logs/full_text/${Date.now()}`).set({
      type: 'full_text_ingestion',
      success,
      totalArticles,
      duplicatesSkipped,
      rejectedShort,
      errors,
      duration: Date.now() - startTime,
      timestamp: Date.now()
    });
    
    logger.info(`[Scheduled] Complete: ${totalArticles} articles, ${duplicatesSkipped} dupes, ${rejectedShort} rejected`);
  }
);

// ============================================================
// HTTP ENDPOINTS
// ============================================================

export const ingestArticle = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 60 },
  async (req, res) => {
    const url = req.query.url as string || req.body?.url;
    if (!url) { res.status(400).json({ error: 'Missing url' }); return; }
    
    try {
      const article = await extractFullArticle(url);
      if (!article) {
        res.status(422).json({ error: 'Extraction failed - too short', minRequired: { chars: MIN_TEXT_LENGTH, words: MIN_WORD_COUNT } });
        return;
      }
      
      const articleId = await storeArticle(article);
      if (!articleId) {
        res.json({ success: true, duplicate: true, contentHash: article.contentHash });
        return;
      }
      
      res.json({ success: true, articleId, title: article.title, wordCount: article.wordCount, quality: article.quality, regions: article.regions });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
);

export const testExtraction = onRequest(
  { cors: true, memory: '256MiB', timeoutSeconds: 30 },
  async (req, res) => {
    const url = req.query.url as string;
    if (!url) { res.status(400).json({ error: 'Missing url' }); return; }
    
    try {
      const article = await extractFullArticle(url);
      if (!article) { 
        res.status(422).json({ 
          error: 'Extraction failed',
          reason: 'Article too short or could not extract content',
          url,
          minRequired: { chars: MIN_TEXT_LENGTH, words: MIN_WORD_COUNT }
        }); 
        return; 
      }
      
      res.json({
        title: article.title,
        source: article.source,
        reliabilityTier: article.sourceReliabilityTier,
        quality: article.quality,
        wordCount: article.wordCount,
        regions: article.regions,
        sections: article.sections?.map(s => s.header) || [],
        preview: article.cleanText.substring(0, 1000) + '...'
      });
    } catch (error: any) {
      logger.error(`[TestExtraction] Failed for ${url}:`, error);
      res.status(500).json({ error: error.message, url });
    }
  }
);

export const listSources = onRequest({ cors: true }, async (_, res) => {
  const sources = Object.entries(SOURCE_REGISTRY).map(([domain, config]) => ({
    domain, name: config.name, reliability: config.reliability,
    reliabilityTier: config.reliabilityTier, sourceType: config.sourceType,
    hasRss: !!config.rssUrl, hasSectionParsing: !!config.sectionHeaders
  }));
  res.json({ sources, minTextLength: MIN_TEXT_LENGTH, minTextLengthTier1: MIN_TEXT_LENGTH_TIER1, minWordCount: MIN_WORD_COUNT });
});

// View per-source health metrics
export const sourceHealth = onRequest({ cors: true }, async (req, res) => {
  const db = getDb();
  const source = req.query.source as string;
  
  if (source) {
    const sourceKey = source.toLowerCase().replace(/\s+/g, '_');
    const healthSnap = await db.ref(`source_health/${sourceKey}`).once('value');
    res.json({ source, health: healthSnap.val() || { message: 'No data yet' } });
  } else {
    const allHealthSnap = await db.ref('source_health').once('value');
    res.json({ sources: allHealthSnap.val() || {} });
  }
});
