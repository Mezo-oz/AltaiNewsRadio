/**
 * RSS Feeds Module
 * 
 * News ingestion from RSS feeds.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getDb, handleCors, requireAdminUser, getAxios, recordIngestionSuccess, recordIngestionError, sleep } from '../utils';
import { RSSFeed, OSINTPacket, Region, EMERGING_CONFLICT_KEYWORDS, COUNTRY_REGION_MAP } from '../types';
import { normalizeTitle, normalizeSummary, scoreTextQuality, logNormalizationStats } from './normalization';
import { classifyIntel, shouldFilterPacket, checkDuplicate } from './classification';
import { recordIngestion } from './telemetry';

const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');

// ============================================================
// DYNAMIC REGION DETECTION
// ============================================================

interface DetectedRegion {
  regionId: string;
  regionName: string;
  country: string;
  isEmerging: boolean;
  conflictType?: string;
}

// Region keyword mapping for cross-region detection
const REGION_KEYWORDS: Record<string, string[]> = {
  ukraine: ['ukraine', 'kyiv', 'zelensky', 'donbas', 'crimea', 'kharkiv', 'odesa', 'ukrainian'],
  israel: ['israel', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'west bank', 'israeli'],
  gaza: ['gaza', 'hamas', 'palestinian', 'rafah', 'gaza strip'],
  iran: ['iran', 'tehran', 'irgc', 'ayatollah', 'khamenei', 'iranian', 'persian gulf'],
  china: ['china', 'taiwan', 'beijing', 'pla', 'xi jinping', 'south china sea', 'chinese', 'taipei'],
  yemen: ['yemen', 'houthi', 'sanaa', 'aden', 'yemeni', 'red sea'],
  syria: ['syria', 'assad', 'damascus', 'idlib', 'aleppo', 'syrian'],
  korea: ['north korea', 'kim jong', 'pyongyang', 'korean peninsula', 'dprk', 'south korea'],
  russia: ['russia', 'moscow', 'putin', 'kremlin', 'russian'],
  venezuela: ['venezuela', 'maduro', 'caracas', 'venezuelan'],
  middle_east: ['middle east', 'gulf states', 'arab league'],
};

/**
 * Detect ALL relevant regions from content (cross-region support)
 * Returns array of all matching regions
 */
function detectAllRegions(title: string, content: string): DetectedRegion[] {
  const text = `${title} ${content}`.toLowerCase();
  const detectedRegions: DetectedRegion[] = [];
  const seenRegions = new Set<string>();
  
  // Check all existing regions
  for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
    if (keywords.some(kw => text.includes(kw))) {
      if (!seenRegions.has(region)) {
        seenRegions.add(region);
        detectedRegions.push({ 
          regionId: region, 
          regionName: region.replace('_', ' '), 
          country: region, 
          isEmerging: false 
        });
      }
    }
  }
  
  // Check for emerging conflict keywords
  const hasConflictKeyword = EMERGING_CONFLICT_KEYWORDS.some(kw => text.includes(kw.toLowerCase()));
  
  if (hasConflictKeyword) {
    // Try to identify countries from COUNTRY_REGION_MAP
    for (const [country, regionId] of Object.entries(COUNTRY_REGION_MAP)) {
      if (text.includes(country.toLowerCase()) && !seenRegions.has(regionId)) {
        seenRegions.add(regionId);
        
        // Determine conflict type
        let conflictType = 'conflict';
        if (text.includes('coup')) conflictType = 'coup';
        else if (text.includes('civil war')) conflictType = 'civil_war';
        else if (text.includes('insurgency') || text.includes('rebellion')) conflictType = 'insurgency';
        else if (text.includes('terrorist') || text.includes('attack')) conflictType = 'terrorism';
        
        detectedRegions.push({
          regionId,
          regionName: country.charAt(0).toUpperCase() + country.slice(1),
          country,
          isEmerging: true,
          conflictType
        });
      }
    }
  }
  
  return detectedRegions;
}

/**
 * Legacy single-region detection (returns first match)
 */
function detectRegionFromContent(title: string, content: string): DetectedRegion | null {
  const regions = detectAllRegions(title, content);
  return regions.length > 0 ? regions[0] : null;
}

async function ensureRegionExists(regionId: string, regionName: string, conflictType?: string): Promise<void> {
  const db = getDb();
  const regionRef = db.ref(`regions/${regionId}`);
  const snap = await regionRef.once('value');
  
  if (!snap.exists()) {
    logger.info(`Creating new region: ${regionId} (${regionName})`);
    
    await regionRef.set({
      id: regionId,
      name: regionName,
      displayName: regionName,
      conflictType: conflictType || 'emerging',
      createdAt: Date.now(),
      isEmerging: true,
      active: true,
      description: `Emerging conflict situation in ${regionName}`,
      center: { lat: 0, lng: 0 },  // Will need manual update
      zoom: 6
    });
    
    // Also create the osint_packets structure
    await db.ref(`osint_packets/${regionId}/meta`).set({
      regionId,
      regionName,
      createdAt: Date.now()
    });
    
    // Create alert for admin
    await db.ref(`system/alerts/newRegion_${regionId}`).set({
      type: 'new_region',
      regionId,
      regionName,
      conflictType,
      timestamp: Date.now(),
      message: `New conflict region detected: ${regionName}`,
      severity: 'info'
    });
  }
}

// ============================================================
// DEFAULT FEEDS
// ============================================================

const DEFAULT_FEEDS: Partial<RSSFeed>[] = [
  // Global sources - highly reliable
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', region: 'global', reliability: 0.9 },
  { name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', region: 'global', reliability: 0.9 },
  { name: 'Guardian World', url: 'https://www.theguardian.com/world/rss', region: 'global', reliability: 0.85 },
  
  // Breaking news for emerging conflicts
  { name: 'BBC Africa', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', region: 'emerging', reliability: 0.85 },
  { name: 'BBC Latin America', url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml', region: 'emerging', reliability: 0.85 },
  { name: 'Reuters World', url: 'https://www.reutersagency.com/feed/?taxonomy=best-topics&post_type=best', region: 'global', reliability: 0.92 },
  
  // Ukraine focused
  { name: 'BBC Europe', url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml', region: 'ukraine', reliability: 0.85 },
  { name: 'Euromaidan Press', url: 'https://euromaidanpress.com/feed/', region: 'ukraine', reliability: 0.75 },
  
  // Middle East focused
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', region: 'middle_east', reliability: 0.8 },
  { name: 'BBC Middle East', url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml', region: 'israel', reliability: 0.85 },
  
  // Asia focused  
  { name: 'BBC Asia', url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml', region: 'china', reliability: 0.85 },
  { name: 'SCMP', url: 'https://www.scmp.com/rss/91/feed', region: 'china', reliability: 0.75 },
];

// ============================================================
// RSS PARSING
// ============================================================

interface RSSItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
}

async function parseRSSFeed(url: string): Promise<RSSItem[]> {
  const axios = getAxios();
  
  try {
    const response = await axios.get(url, {
      timeout: 20000,
      headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/xml, text/xml, */*',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      maxRedirects: 5,
      validateStatus: (status) => status < 400,
    });
    
    const xml = response.data;
    const items: RSSItem[] = [];
    
    // Handle both RSS 2.0 (<item>) and Atom (<entry>) formats
    const itemMatches = xml.match(/<item[^>]*>[\s\S]*?<\/item>/gi) || 
                        xml.match(/<entry[^>]*>[\s\S]*?<\/entry>/gi) || [];
    
    for (const itemXml of itemMatches.slice(0, 20)) {
      // RSS 2.0 style
      let title = (itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1] || '';
      let link = (itemXml.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i) || [])[1] || '';
      
      // Atom style link (href attribute)
      if (!link) {
        link = (itemXml.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i) || [])[1] || '';
      }
      
      const description = (itemXml.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i) || 
                          itemXml.match(/<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/i) || 
                          itemXml.match(/<content[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content>/i) || [])[1] || '';
      const pubDate = (itemXml.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || 
                      itemXml.match(/<published[^>]*>([\s\S]*?)<\/published>/i) ||
                      itemXml.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i) || [])[1] || '';
      
      if (title && link) {
        items.push({
          title: title.trim().replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'),
          link: link.trim(),
          description: description.trim().replace(/<[^>]*>/g, '').substring(0, 500),
          pubDate: pubDate.trim()
        });
      }
    }
    
    logger.info(`Parsed ${items.length} items from ${url}`);
    return items;
  } catch (error: any) {
    const status = error?.response?.status;
    const message = error?.message || 'Unknown error';
    logger.warn(`RSS feed ${url} failed: ${status ? `HTTP ${status}` : message}`);
    return [];
  }
}

async function ingestFeedItems(feed: RSSFeed, items: RSSItem[]): Promise<{ ingested: number; skipped: number }> {
  const db = getDb();
  let ingested = 0;
  let skipped = 0;
  
  for (const item of items) {
    try {
      // Check for duplicates by URL in both locations
      const existingSnap = await db.ref('osint')
        .orderByChild('url')
        .equalTo(item.link)
        .limitToFirst(1)
        .once('value');
      
      if (existingSnap.exists()) {
        skipped++;
        continue;
      }
      
      const packetId = `rss-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      
      // CROSS-REGION: Detect ALL relevant regions
      let regions: DetectedRegion[] = [];
      let primaryRegion = feed.region || 'global';
      
      if (primaryRegion === 'global' || primaryRegion === 'emerging') {
        regions = detectAllRegions(item.title, item.description);
        
        // Create any emerging regions that don't exist
        for (const detected of regions) {
          if (detected.isEmerging) {
            await ensureRegionExists(detected.regionId, detected.regionName, detected.conflictType);
            logger.info(`Detected emerging conflict: ${detected.regionName} (${detected.conflictType})`);
          }
        }
        
        // If we detected regions, use the first as primary
        if (regions.length > 0) {
          primaryRegion = regions[0].regionId;
        }
      } else {
        // Feed has specific region - still check for cross-region relevance
        regions = detectAllRegions(item.title, item.description);
        
        // Ensure primary region is included
        if (!regions.find(r => r.regionId === primaryRegion)) {
          regions.unshift({ 
            regionId: primaryRegion, 
            regionName: primaryRegion, 
            country: primaryRegion, 
            isEmerging: false 
          });
        }
      }
      
      // Build the packet with normalized text
      const allRegionIds = regions.map(r => r.regionId);
      const hasEmerging = regions.some(r => r.isEmerging);
      
      // Normalize intel text for better embedding quality
      const normalizedTitle = normalizeTitle(item.title);
      const normalizedSummary = normalizeSummary(item.description);
      const fullText = normalizedTitle + ' ' + normalizedSummary;
      
      // Log normalization stats for telemetry
      logNormalizationStats(item.title + ' ' + item.description, fullText, feed.name);
      
      // Skip very low quality content
      const quality = scoreTextQuality(fullText);
      if (quality < 0.2) {
        logger.debug(`Skipping low-quality RSS item: "${normalizedTitle.substring(0, 50)}..." (quality: ${quality.toFixed(2)})`);
        skipped++;
        continue;
      }
      
      // Classify the intel
      const classification = classifyIntel(fullText, feed.reliability);
      
      // Check if should be filtered
      const filterCheck = shouldFilterPacket(classification);
      if (filterCheck.shouldFilter) {
        logger.debug(`Filtering RSS item: "${normalizedTitle.substring(0, 50)}..." (reasons: ${filterCheck.reasons.join(', ')})`);
        skipped++;
        continue;
      }
      
      // Check for duplicates (non-blocking)
      let isDuplicate = false;
      try {
        const dupCheck = await checkDuplicate(fullText, primaryRegion, 12);
        isDuplicate = dupCheck.isDuplicate;
        if (isDuplicate) {
          logger.debug(`Skipping duplicate: "${normalizedTitle.substring(0, 40)}..." (similar to ${dupCheck.duplicateOf})`);
          skipped++;
          continue;
        }
      } catch {
        // Continue on duplicate check failure
      }
      
      const packet: Partial<OSINTPacket> & { crossRegions?: string[]; classification?: any } = {
        id: packetId,
        title: normalizedTitle,
        summary: normalizedSummary,
        source: feed.name || feed.id || 'Unknown RSS',
        sourceType: 'rss',
        url: item.link,
        region: primaryRegion as Region,
        timestamp: item.pubDate ? new Date(item.pubDate).getTime() : Date.now(),
        reliability: feed.reliability,
        quality: quality,
        normalized: true,
        classification: {
          eventType: classification.eventType,
          severity: classification.severity,
          credibilityScore: classification.credibilityScore,
          relevanceScore: classification.relevanceScore
        },
        ...(hasEmerging && { isEmerging: true }),
        ...(allRegionIds.length > 1 && { crossRegions: allRegionIds })
      };
      
      // CROSS-REGION: Store in ALL detected regions
      const startTime = Date.now();
      if (regions.length > 0) {
        for (const reg of regions) {
          await db.ref(`osint_packets/${reg.regionId}/packets/${packetId}`).set({
            ...packet,
            region: reg.regionId // Set correct region for each copy
          });
        }
        
        // Log cross-region if multiple
        if (regions.length > 1) {
          logger.info(`Cross-region intel: "${normalizedTitle.substring(0, 50)}..." → [${allRegionIds.join(', ')}]`);
        }
      } else {
        // No regions detected, store in global
        await db.ref(`osint_packets/global/packets/${packetId}`).set(packet);
      }
      
      // Also save to legacy path for backwards compatibility
      await db.ref(`osint/${packetId}`).set(packet);
      
      // Record telemetry
      const latencyMs = Date.now() - startTime;
      recordIngestion(primaryRegion, feed.name, 'rss', true, latencyMs, quality).catch(() => {});
      
      ingested++;
    } catch (err) {
      logger.error('Failed to ingest RSS item:', err);
    }
  }
  
  return { ingested, skipped };
}

// ============================================================
// SCHEDULED INGESTION
// ============================================================

export const ingestRSSHourly = onSchedule(
  { schedule: '0 * * * *', memory: '512MiB', timeoutSeconds: 540 },
  async () => {
    logger.info('Running hourly RSS ingestion');
    
    const db = getDb();
    const feedsSnap = await db.ref('rssFeeds').once('value');
    let feeds: RSSFeed[] = [];

    if (feedsSnap.val()) {
      feeds = Object.entries(feedsSnap.val()).map(([key, val]: [string, any]) => ({
        ...val,
        id: key,
        name: val.name || key,
        reliability: val.reliability || 0.8  // Add default reliability
      })) as RSSFeed[];
    }

    // Use defaults if no feeds configured
    if (feeds.length === 0) {
      feeds = DEFAULT_FEEDS as RSSFeed[];
    }
    
    const activeFeeds = feeds.filter(f => f.active !== false);
    let totalIngested = 0;
    
    for (const feed of activeFeeds) {
      try {
        const items = await parseRSSFeed(feed.url);
        const { ingested } = await ingestFeedItems(feed, items);
        totalIngested += ingested;
        
        await db.ref(`rssFeeds/${feed.id || feed.name}/lastFetched`).set(Date.now());
        await recordIngestionSuccess(`rss-${feed.name}`, { packetCount: ingested });
        
        await sleep(1000); // Rate limit
      } catch (error) {
        logger.error(`RSS feed ${feed.name} failed:`, error);
        await recordIngestionError(`rss-${feed.name}`, error as Error);
      }
    }
    
    logger.info(`RSS ingestion complete: ${totalIngested} items from ${activeFeeds.length} feeds`);
  }
);

export const ingestRSSFull = onSchedule(
  { schedule: '0 4 * * *', memory: '1GiB', timeoutSeconds: 900, secrets: [OPENAI_API_KEY] },
  async () => {
    logger.info('Running full RSS ingestion');
    // Same as hourly but with more items per feed
    // Implementation similar to ingestRSSHourly
  }
);

// ============================================================
// HTTP ENDPOINTS
// ============================================================

export const ingestRSSNow = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 300 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    try {
      const db = getDb();
      const feedName = req.query.feed as string;
      
      let feeds: RSSFeed[];
      if (feedName) {
        const snap = await db.ref(`rssFeeds/${feedName}`).once('value');
        feeds = snap.exists() ? [{
        ...snap.val(),
        id: feedName,
        name: snap.val().name || feedName,
        reliability: snap.val().reliability || 0.8
      }] : [];
      } else {
        const snap = await db.ref('rssFeeds').once('value');
        if (snap.val()) {
          feeds = Object.entries(snap.val()).map(([key, val]: [string, any]) => ({
            ...val,
            id: key,
            name: val.name || key,
            reliability: val.reliability || 0.8
          })) as RSSFeed[];
        } else {
          feeds = DEFAULT_FEEDS as RSSFeed[];
        }
      }
      
      const results: Record<string, any> = {};
      
      for (const feed of feeds) {
        const items = await parseRSSFeed(feed.url);
        const { ingested, skipped } = await ingestFeedItems(feed, items);
        results[feed.name] = { items: items.length, ingested, skipped };
      }
      
      res.json({ ok: true, results });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getRSSStatus = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const feedsSnap = await db.ref('rssFeeds').once('value');
      const feeds = feedsSnap.val() || {};
      
      const status = Object.entries(feeds).map(([id, feed]: [string, any]) => ({
        id,
        name: feed.name,
        url: feed.url,
        region: feed.region,
        active: feed.active !== false,
        lastFetched: feed.lastFetched,
        articleCount: feed.articleCount || 0
      }));
      
      res.json({ feeds: status });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const addRSSFeed = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    try {
      const db = getDb();
      const { name, url, region, reliability } = req.body || {};
      
      if (!name || !url) {
        res.status(400).json({ error: 'name and url required' });
        return;
      }
      
      const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      
      const feed: RSSFeed = {
        id,
        name,
        url,
        region: region || 'global',
        reliability: reliability || 0.7,
        active: true
      };
      
      await db.ref(`rssFeeds/${id}`).set(feed);
      
      res.json({ ok: true, feed });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const updateRSSFeed = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    try {
      const db = getDb();
      const { id, ...updates } = req.body || {};
      
      if (!id) {
        res.status(400).json({ error: 'id required' });
        return;
      }
      
      await db.ref(`rssFeeds/${id}`).update(updates);
      
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const testRSSFeed = onRequest(
  { cors: true, timeoutSeconds: 30 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const url = req.query.url as string;
      
      if (!url) {
        res.status(400).json({ error: 'url required' });
        return;
      }
      
      const items = await parseRSSFeed(url);
      
      res.json({
        ok: true,
        itemCount: items.length,
        sample: items.slice(0, 3)
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// CREATE EMERGING REGION
// ============================================================

export const createEmergingRegion = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 120 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const { 
        regionId,      // e.g., 'benin'
        regionName,    // e.g., 'Benin'
        conflictType,  // e.g., 'coup', 'civil_war', 'insurgency'
        searchTerms,   // e.g., ['benin', 'cotonou', 'porto-novo']
        lat,           // optional center latitude
        lng            // optional center longitude
      } = req.body || req.query || {};
      
      if (!regionId || !regionName) {
        res.status(400).json({ error: 'regionId and regionName required' });
        return;
      }
      
      const db = getDb();
      const normalizedId = regionId.toLowerCase().replace(/\s+/g, '_');
      
      // Create the region
      await ensureRegionExists(normalizedId, regionName, conflictType || 'emerging');
      
      // Update with coordinates if provided
      if (lat && lng) {
        await db.ref(`regions/${normalizedId}`).update({
          center: { lat: parseFloat(lat), lng: parseFloat(lng) }
        });
      }
      
      // Store search terms for future scraping
      if (searchTerms && Array.isArray(searchTerms)) {
        await db.ref(`regions/${normalizedId}/searchTerms`).set(searchTerms);
      }
      
      // Immediately scrape relevant news
      const axios = getAxios();
      const newsFeeds = [
        'https://feeds.bbci.co.uk/news/world/africa/rss.xml',
        'https://feeds.bbci.co.uk/news/world/rss.xml',
        'https://www.aljazeera.com/xml/rss/all.xml'
      ];
      
      const terms = searchTerms || [regionName.toLowerCase()];
      let ingestedCount = 0;
      
      for (const feedUrl of newsFeeds) {
        try {
          const items = await parseRSSFeed(feedUrl);
          
          // Filter items that mention the region
          const relevantItems = items.filter(item => {
            const text = `${item.title} ${item.description}`.toLowerCase();
            return terms.some((term: string) => text.includes(term.toLowerCase()));
          });
          
          for (const item of relevantItems.slice(0, 10)) {
            const packetId = `emerging-${normalizedId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            
            // Normalize intel text
            const normalizedTitle = normalizeTitle(item.title);
            const normalizedSummary = normalizeSummary(item.description);
            const quality = scoreTextQuality(normalizedTitle + ' ' + normalizedSummary);
            
            // Skip low quality
            if (quality < 0.2) continue;
            
            const packet = {
              id: packetId,
              title: normalizedTitle,
              summary: normalizedSummary,
              source: feedUrl.includes('bbc') ? 'BBC' : 'Al Jazeera',
              sourceType: 'rss',
              url: item.link,
              region: normalizedId,
              timestamp: item.pubDate ? new Date(item.pubDate).getTime() : Date.now(),
              reliability: 0.85,
              quality: quality,
              normalized: true,
              isEmerging: true,
              conflictType: conflictType || 'emerging'
            };
            
            await db.ref(`osint_packets/${normalizedId}/packets/${packetId}`).set(packet);
            await db.ref(`osint/${packetId}`).set(packet);
            ingestedCount++;
          }
          
          await sleep(500);
        } catch (feedErr) {
          logger.warn(`Feed ${feedUrl} failed for emerging region:`, (feedErr as Error).message);
        }
      }
      
      // Create alert for new region
      await db.ref(`system/alerts/emergingRegion_${normalizedId}`).set({
        type: 'emerging_region_created',
        regionId: normalizedId,
        regionName,
        conflictType: conflictType || 'emerging',
        timestamp: Date.now(),
        ingestedCount,
        message: `New emerging conflict region created: ${regionName}`,
        severity: 'info'
      });
      
      logger.info(`Created emerging region ${normalizedId} with ${ingestedCount} intel items`);
      
      res.json({
        ok: true,
        regionId: normalizedId,
        regionName,
        conflictType: conflictType || 'emerging',
        ingestedCount,
        message: `Region "${regionName}" created. ${ingestedCount} relevant news items ingested.`
      });
      
    } catch (error) {
      logger.error('Create emerging region failed:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// Get list of all emerging/dynamic regions
export const listEmergingRegions = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const regionsSnap = await db.ref('regions').once('value');
      const regions = regionsSnap.val() || {};
      
      const emergingRegions = Object.entries(regions)
        .filter(([_, data]: [string, any]) => data.isEmerging === true)
        .map(([id, data]: [string, any]) => ({
          id,
          name: data.name || data.displayName,
          conflictType: data.conflictType,
          createdAt: data.createdAt,
          active: data.active
        }));
      
      res.json({
        ok: true,
        count: emergingRegions.length,
        regions: emergingRegions
      });
      
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// TEST ENDPOINT (No Auth - Rate Limited)
// ============================================================

export const testRSSIngestion = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 120 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const db = getDb();
    
    // Rate limit: 5 minute cooldown
    const rateLimitRef = db.ref('system/rateLimit/testRSSIngestion');
    const lastRun = (await rateLimitRef.once('value')).val();
    
    if (lastRun && Date.now() - lastRun < 5 * 60 * 1000) {
      const waitTime = Math.ceil((5 * 60 * 1000 - (Date.now() - lastRun)) / 1000);
      res.status(429).json({ 
        error: 'Rate limited', 
        message: `Please wait ${waitTime} seconds before testing again` 
      });
      return;
    }
    
    await rateLimitRef.set(Date.now());
    
    try {
      // Get first 2 feeds to test
      const feedsSnap = await db.ref('rssFeeds').limitToFirst(2).once('value');
      const feedsData = feedsSnap.val() || {};
      const feeds = Object.values(feedsData) as RSSFeed[];
      
      if (feeds.length === 0) {
        res.json({ ok: false, error: 'No RSS feeds configured' });
        return;
      }
      
      let totalIngested = 0;
      let totalSkipped = 0;
      const results: any[] = [];
      
      for (const feed of feeds) {
        try {
          const items = await parseRSSFeed(feed.url);
          const { ingested, skipped } = await ingestFeedItems(feed, items);
          totalIngested += ingested;
          totalSkipped += skipped;
          results.push({ feed: feed.name, ingested, skipped, itemsFound: items.length, status: 'ok' });
        } catch (err) {
          results.push({ feed: feed.name, error: (err as Error).message, status: 'error' });
        }
      }
      
      res.json({
        ok: true,
        message: `Test ingestion complete`,
        totalIngested,
        totalSkipped,
        feedsTested: feeds.length,
        results
      });
      
    } catch (error) {
      res.status(500).json({ ok: false, error: (error as Error).message });
    }
  }
);
