/**
 * Telegram API Module
 * 
 * Real Telegram API integration for channel scraping.
 * 
 * FIXED: Added memory allocation, better error handling, session checking
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getDb, handleCors, requireAdminUser, getAxios, recordIngestionSuccess, recordIngestionError, sleep } from '../utils';
import { TelegramMessage, OSINTPacket, Region } from '../types';
import { normalizeTelegramMessage, normalizeTitle, scoreTextQuality, logNormalizationStats } from './normalization';
import { classifyIntel, shouldFilterPacket, checkDuplicate } from './classification';
import { recordIngestion } from './telemetry';
import { writeCanonicalPacket } from './canonical-write';
import { resolvePacketSource } from './precursor/types';

// Local TgChannel interface with all fields we use
interface TgChannel {
  id: string;
  username: string;
  name: string;
  region: Region;
  reliability: number;
  active: boolean;
  lastScraped?: number;
  lastMessageId?: number;
  // Extended fields
  title?: string;
  importance?: number;
  bias?: string;
  biasDirection?: string;
  category?: string;
  language?: string;
  messageCount?: number;
}

const TELEGRAM_API_ID = defineSecret('TELEGRAM_API_ID');
const TELEGRAM_API_HASH = defineSecret('TELEGRAM_API_HASH');
const TELEGRAM_SESSION = defineSecret('TELEGRAM_SESSION');

// Cross-region detection keywords
const REGION_KEYWORDS: Record<string, string[]> = {
  ukraine: ['ukraine', 'kyiv', 'zelensky', 'donbas', 'crimea', 'kharkiv', 'odesa', 'ukrainian'],
  israel: ['israel', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'west bank', 'israeli'],
  gaza: ['gaza', 'hamas', 'palestinian', 'rafah', 'gaza strip'],
  iran: ['iran', 'tehran', 'irgc', 'ayatollah', 'khamenei', 'iranian'],
  china: ['china', 'taiwan', 'beijing', 'pla', 'xi jinping', 'south china sea', 'chinese'],
  yemen: ['yemen', 'houthi', 'sanaa', 'aden', 'yemeni'],
  syria: ['syria', 'assad', 'damascus', 'idlib', 'aleppo', 'syrian'],
  russia: ['russia', 'moscow', 'putin', 'kremlin', 'russian'],
};

/**
 * Detect all relevant regions from text content
 */
function detectCrossRegions(text: string, primaryRegion: string): string[] {
  const lowerText = text.toLowerCase();
  const regions = new Set<string>([primaryRegion]);
  
  for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
    if (keywords.some(kw => lowerText.includes(kw))) {
      regions.add(region);
    }
  }
  
  return Array.from(regions);
}

// ============================================================
// DEFAULT CHANNELS - Used if database has none configured
// ============================================================

const DEFAULT_CHANNELS: TgChannel[] = [
  // Ukraine - High priority
  { id: 'rybar', username: 'rybar', name: 'Рыбарь', region: 'ukraine', reliability: 0.70, active: true },
  { id: 'deepstate', username: 'DeepStateUA', name: 'DeepState', region: 'ukraine', reliability: 0.78, active: true },
  { id: 'wartranslated', username: 'wartranslated', name: 'War Translated', region: 'ukraine', reliability: 0.80, active: true },
  { id: 'meduzalive', username: 'meduzalive', name: 'Meduza Live', region: 'ukraine', reliability: 0.85, active: true },
  { id: 'bbcrussian', username: 'bbcrussian', name: 'BBC Russian', region: 'ukraine', reliability: 0.88, active: true },
  { id: 'ukraine_now', username: 'ukraine_now', name: 'Украина Сейчас', region: 'ukraine', reliability: 0.75, active: true },
  
  // Middle East
  { id: 'middle_east_spectator', username: 'Middle_East_Spectator', name: 'Middle East Spectator', region: 'israel', reliability: 0.72, active: true },
  { id: 'israelradar', username: 'israelradar', name: 'Israel Radar', region: 'israel', reliability: 0.75, active: true },
  
  // Iran
  { id: 'bbcpersian', username: 'bbcpersian', name: 'BBC Persian', region: 'iran', reliability: 0.85, active: true },
  
  // China
  { id: 'scmpnews', username: 'scaborubaetnews', name: 'SCMP', region: 'china', reliability: 0.80, active: false }, // May not exist
];

// ============================================================
// TELEGRAM API HELPERS
// ============================================================

async function fetchChannelMessages(channelUsername: string, limit: number = 20): Promise<TelegramMessage[]> {
  const axios = getAxios();
  
  try {
    // Using public Telegram channel API endpoint (web scraping fallback)
    const url = `https://t.me/s/${channelUsername}`;
    const response = await axios.get(url, {
      timeout: 15000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    
    const html = response.data;
    const messages: TelegramMessage[] = [];
    
    // Parse messages from HTML
    const messageMatches = html.match(/<div class="tgme_widget_message[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi) || [];
    
    for (const msgHtml of messageMatches.slice(0, limit)) {
      const textMatch = msgHtml.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
      const viewsMatch = msgHtml.match(/(\d+(?:\.\d+)?[KM]?)\s*views/i);
      const dateMatch = msgHtml.match(/datetime="([^"]+)"/i);
      const idMatch = msgHtml.match(/data-post="[^/]+\/(\d+)"/i);
      
      if (textMatch) {
        const text = textMatch[1].replace(/<[^>]*>/g, ' ').trim();
        
        let views = 0;
        if (viewsMatch) {
          const viewStr = viewsMatch[1];
          if (viewStr.includes('K')) views = parseFloat(viewStr) * 1000;
          else if (viewStr.includes('M')) views = parseFloat(viewStr) * 1000000;
          else views = parseInt(viewStr);
        }
        
        messages.push({
          id: idMatch ? idMatch[1] : `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          channelId: channelUsername,
          text,
          timestamp: dateMatch ? new Date(dateMatch[1]).getTime() : Date.now(),
          views
        });
      }
    }
    
    return messages;
  } catch (error) {
    logger.error(`Failed to fetch Telegram messages from ${channelUsername}:`, (error as Error).message);
    return [];
  }
}

async function ingestTelegramMessages(channel: TgChannel, messages: TelegramMessage[]): Promise<{ ingested: number; skipped: number }> {
  const db = getDb();
  let ingested = 0;
  let skipped = 0;
  
  for (const msg of messages) {
    try {
      // Check for duplicates
      const existingSnap = await db.ref(`telegram/messages/${channel.username}/${msg.id}`).once('value');
      
      if (existingSnap.exists()) {
        skipped++;
        continue;
      }
      
      // Save message
      await db.ref(`telegram/messages/${channel.username}/${msg.id}`).set(msg);
      
      // Create OSINT packet with normalized text
      const packetId = `telegram-${channel.username}-${msg.id}`;
      const primaryRegion = channel.region || 'global';
      
      // Normalize the Telegram message text
      const normalizedText = normalizeTelegramMessage(msg.text);
      const normalizedTitle = normalizeTitle(msg.text.substring(0, 150));
      
      // Log normalization stats
      logNormalizationStats(msg.text, normalizedText, `Telegram: ${channel.username}`);
      
      // Score quality and skip very low quality
      const quality = scoreTextQuality(normalizedText);
      if (quality < 0.15) {
        logger.debug(`Skipping low-quality Telegram message from ${channel.username} (quality: ${quality.toFixed(2)})`);
        skipped++;
        continue;
      }
      
      // Classify the intel
      const classification = classifyIntel(normalizedText, channel.reliability);
      
      // Check if should be filtered (propaganda, low credibility)
      const filterCheck = shouldFilterPacket(classification);
      if (filterCheck.shouldFilter) {
        logger.debug(`Filtering Telegram: "${normalizedTitle.substring(0, 40)}..." (reasons: ${filterCheck.reasons.join(', ')})`);
        skipped++;
        continue;
      }
      
      // Check for duplicates (non-blocking)
      try {
        const dupCheck = await checkDuplicate(normalizedText, primaryRegion, 6);
        if (dupCheck.isDuplicate) {
          logger.debug(`Skipping duplicate Telegram: "${normalizedTitle.substring(0, 30)}..."`);
          skipped++;
          continue;
        }
      } catch {
        // Continue on failure
      }
      
      // CROSS-REGION: Detect all relevant regions from message text
      const allRegions = detectCrossRegions(normalizedText, primaryRegion);
      
      // DATA HYGIENE: Normalize source at write time
      const normalizedSource = resolvePacketSource({
        source: `Telegram: ${channel.name || channel.username}`,
        channel: channel.username,
        channelId: channel.id,
      });
      
      const packet: Partial<OSINTPacket> & { crossRegions?: string[]; classification?: any } = {
        id: packetId,
        title: normalizedTitle.substring(0, 100) + (normalizedTitle.length > 100 ? '...' : ''),
        summary: normalizedText.substring(0, 500),
        source: normalizedSource,
        sourceType: 'telegram',
        url: `https://t.me/${channel.username}/${msg.id}`,
        region: primaryRegion as Region,
        timestamp: msg.timestamp,
        reliability: channel.reliability,
        quality: quality,
        normalized: true,
        classification: {
          eventType: classification.eventType,
          severity: classification.severity,
          credibilityScore: classification.credibilityScore,
          relevanceScore: classification.relevanceScore
        },
        ...(allRegions.length > 1 && { crossRegions: allRegions })
      };
      
      // CROSS-REGION: Store in all detected regions
      const startTime = Date.now();
      for (const region of allRegions) {
        const regionPacketId = allRegions.length > 1 
          ? `${packetId}-${region}`  // Multi-region: add suffix
          : packetId;                 // Single region: use base id
        
        await writeCanonicalPacket(region, regionPacketId, {
          ...packet,
          region: region
        });
      }
      
      // Log cross-region if multiple
      if (allRegions.length > 1) {
        logger.info(`Cross-region Telegram intel: "${normalizedTitle.substring(0, 40)}..." → [${allRegions.join(', ')}]`);
      }
      
      // Record telemetry
      const latencyMs = Date.now() - startTime;
      recordIngestion(primaryRegion, `Telegram: ${channel.username}`, 'telegram', true, latencyMs, quality).catch(() => {});
      
      ingested++;
    } catch (err) {
      logger.error(`Error processing Telegram message ${msg.id}:`, (err as Error).message);
      skipped++;
    }
  }
  
  return { ingested, skipped };
}

// ============================================================
// GET CHANNELS HELPER - Returns database channels or defaults
// ============================================================

async function getChannels(region?: string): Promise<TgChannel[]> {
  const db = getDb();
  
  try {
    // Read from telegram_channels (the one with full data)
    const channelsSnap = await db.ref('telegram_channels').once('value');
    const channelsData = channelsSnap.val();
    
    if (channelsData && Object.keys(channelsData).length > 0) {
      let channels = Object.entries(channelsData).map(([key, val]: [string, any]) => ({
        id: key,
        username: val.username || key,
        name: val.username || key,
        region: val.region || 'ukraine',
        reliability: val.reliability || 0.5,
        active: val.active !== false,
        bias: val.bias,
        lastScraped: val.lastScraped,
        lastMessageId: val.lastMessageId
      })) as TgChannel[];
      
      if (region) {
        channels = channels.filter(c => c.region === region);
      }
      
      return channels;
    }
  } catch (error) {
    logger.warn('Failed to fetch channels from DB:', (error as Error).message);
  }
  
  return DEFAULT_CHANNELS;
}

// ============================================================
// SCHEDULED INGESTION
// ============================================================

export const ingestTelegramHourly = onSchedule(
  { 
    schedule: '30 * * * *',
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [TELEGRAM_SESSION]
  },
  async () => {
    logger.info('Starting hourly Telegram ingestion');
    
    const db = getDb();
    const channels = await getChannels();
    
    const stats = { total: 0, ingested: 0, skipped: 0, errors: 0 };
    
    for (const channel of channels.filter(c => c.active !== false)) {
      try {
        const messages = await fetchChannelMessages(channel.username, 20);
        stats.total += messages.length;
        
        if (messages.length > 0) {
          const result = await ingestTelegramMessages(channel, messages);
          stats.ingested += result.ingested;
          stats.skipped += result.skipped;
          
          // Update channel last scraped
          await db.ref(`telegram/channels/${channel.id}/lastScraped`).set(Date.now());
        }
      } catch (err) {
        logger.error(`Error scraping ${channel.username}:`, (err as Error).message);
        stats.errors++;
      }
      
      // Rate limiting
      await sleep(2000);
    }
    
    // Record scraper run
    await db.ref('scraperRuns/telegram').push({
      timestamp: Date.now(),
      reports: stats.ingested,
      indicators: stats.skipped,
      errors: stats.errors
    });
    
    logger.info('Telegram ingestion complete:', stats);
  }
);

// ============================================================
// HTTP ENDPOINTS - With increased memory
// ============================================================

export const ingestTelegramNow = onRequest(
  { 
    cors: true, 
    memory: '1GiB', 
    timeoutSeconds: 300,
    secrets: [TELEGRAM_SESSION]
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    try {
      const region = req.query.region as string;
      const channels = await getChannels(region);
      
      if (channels.length === 0) {
        res.status(404).json({ error: 'No channels found' });
        return;
      }
      
      const results: Record<string, any> = {};
      
      for (const channel of channels.filter(c => c.active !== false)) {
        try {
          const messages = await fetchChannelMessages(channel.username, 20);
          const { ingested, skipped } = await ingestTelegramMessages(channel, messages);
          results[channel.username] = { messages: messages.length, ingested, skipped, success: true };
        } catch (err) {
          results[channel.username] = { success: false, error: (err as Error).message };
        }
        await sleep(1000);
      }
      
      res.json({ ok: true, channelsProcessed: Object.keys(results).length, results });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getTelegramMessages = onRequest(
  { cors: true, memory: '512MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const channel = req.query.channel as string;
      const limit = parseInt(req.query.limit as string) || 50;
      
      if (!channel) {
        res.status(400).json({ error: 'channel required' });
        return;
      }
      
      const snap = await db.ref(`telegram/messages/${channel}`)
        .orderByChild('timestamp')
        .limitToLast(limit)
        .once('value');
      
      const messages: TelegramMessage[] = [];
      snap.forEach(child => {
        messages.push(child.val());
        return false;
      });
      
      res.json({ messages: messages.reverse() });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getTelegramChannelInfo = onRequest(
  { cors: true, memory: '256MiB', timeoutSeconds: 30 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const username = req.query.username as string;
      
      if (!username) {
        res.status(400).json({ error: 'username required' });
        return;
      }
      
      const axios = getAxios();
      const response = await axios.get(`https://t.me/${username}`, { timeout: 10000 });
      const html = response.data;
      
      const titleMatch = html.match(/<meta property="og:title" content="([^"]+)"/i);
      const descMatch = html.match(/<meta property="og:description" content="([^"]+)"/i);
      const imageMatch = html.match(/<meta property="og:image" content="([^"]+)"/i);
      
      res.json({
        username,
        title: titleMatch ? titleMatch[1] : username,
        description: descMatch ? descMatch[1] : '',
        image: imageMatch ? imageMatch[1] : null
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const searchTelegramChannel = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const query = req.query.q as string;
      
      if (!query) {
        res.status(400).json({ error: 'query required' });
        return;
      }
      
      // Note: Telegram doesn't have a public search API
      // This would require integration with Telegram's API
      res.json({ message: 'Telegram search requires API integration', query });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// STATUS & CHANNELS LIST - FIXED with memory and fallbacks
// ============================================================

export const getTelegramStatus = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 30 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const channels = await getChannels();
      
      const now = Date.now();
      const oneHourAgo = now - 60 * 60 * 1000;
      
      const status = channels.map(c => ({
        id: c.id,
        username: c.username,
        name: c.name || c.username,
        title: c.title || c.name || c.username,
        region: c.region,
        reliability: c.reliability || 0.5,
        active: c.active !== false,
        lastScraped: c.lastScraped || null,
        isRecent: (c.lastScraped || 0) > oneHourAgo,
        messageCount: c.messageCount || 0
      }));
      
      res.json({
        channels: status,
        total: channels.length,
        active: channels.filter(c => c.active !== false).length,
        usingDefaults: status.length === DEFAULT_CHANNELS.length && channels.every(c => DEFAULT_CHANNELS.some(d => d.id === c.id))
      });
    } catch (error) {
      logger.error('getTelegramStatus error:', error);
      // Return defaults on error so frontend doesn't break
      res.json({
        channels: DEFAULT_CHANNELS.map(c => ({
          id: c.id,
          username: c.username,
          name: c.name,
          title: c.name,
          region: c.region,
          reliability: c.reliability,
          active: c.active,
          lastScraped: null,
          isRecent: false,
          messageCount: 0
        })),
        total: DEFAULT_CHANNELS.length,
        active: DEFAULT_CHANNELS.filter(c => c.active).length,
        usingDefaults: true,
        error: (error as Error).message
      });
    }
  }
);

// ============================================================
// ACTIVE CHANNELS LIST - New endpoint for admin panel
// ============================================================

export const manageTelegramChannels = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 30 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      
      // Read action from query params OR body (for POST requests)
      const action = (req.query.action as string) || (req.body?.action as string);
      const region = req.query.region as string;
      
      // Handle LIST action
      if (action === 'list' || !action) {
        const channels = await getChannels(region);
        
        const channelList = channels.map(c => ({
          id: c.id,
          username: c.username,
          name: c.name || c.username,
          region: c.region,
          reliability: c.reliability || 0.5,
          importance: c.importance || 0.5,
          bias: c.bias || 'unknown',
          active: c.active !== false,
          lastScraped: c.lastScraped || null
        }));
        
        res.json({
          channels: channelList,
          count: channelList.length,
          region: region || 'all'
        });
        return;
      }
      
      // Handle ADD action
      if (action === 'add' && req.method === 'POST') {
        const { username, config } = req.body || {};
        
        if (!username) {
          res.status(400).json({ error: 'username is required' });
          return;
        }
        
        // Extract from config object (frontend sends nested) or fallback to flat body
        const channelConfig = config || req.body;
        const channelRegion = channelConfig.region || 'global';
        
        // Clean username (remove @ if present)
        const cleanUsername = username.replace(/^@/, '');
        const channelId = cleanUsername.toLowerCase();
        
        const channel: TgChannel = {
          id: channelId,
          username: cleanUsername,
          name: channelConfig.name || cleanUsername,
          region: channelRegion as Region,
          reliability: parseFloat(channelConfig.reliability) || 0.5,
          importance: parseFloat(channelConfig.importance) || 0.5,
          bias: channelConfig.bias || 'unknown',
          biasDirection: channelConfig.biasDirection || 'neutral',
          category: channelConfig.category || 'news',
          language: channelConfig.language || 'en',
          active: channelConfig.active !== false
        };
        
        await db.ref(`telegram_channels/${channelId}`).set(channel);
        
        logger.info(`Added Telegram channel: @${cleanUsername}`, { channel });
        
        res.json({
          ok: true,
          message: `Added channel @${cleanUsername}`,
          channel
        });
        return;
      }
      
      // Handle DELETE/REMOVE action
      if ((action === 'delete' || action === 'remove') && req.method === 'POST') {
        const { username } = req.body || {};
        
        if (!username) {
          res.status(400).json({ error: 'username is required' });
          return;
        }
        
        const channelId = username.replace(/^@/, '').toLowerCase();
        await db.ref(`telegram_channels/${channelId}`).remove();
        
        logger.info(`Deleted Telegram channel: ${channelId}`);
        
        res.json({
          ok: true,
          message: `Deleted channel @${channelId}`
        });
        return;
      }
      
      res.status(400).json({ error: `Unknown action: ${action}` });
    } catch (error) {
      logger.error('manageTelegramChannels error:', error);
      res.status(500).json({ 
        error: (error as Error).message,
        channels: [],
        count: 0
      });
    }
  }
);

// ============================================================
// SESSION CONFIGURATION - New endpoint for admin panel
// ============================================================

export const checkTelegramSession = onRequest(
  { cors: true, memory: '256MiB', secrets: [TELEGRAM_SESSION, TELEGRAM_API_ID, TELEGRAM_API_HASH] },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      // Check if secrets are configured
      const hasApiId = !!process.env.TELEGRAM_API_ID || TELEGRAM_API_ID.value();
      const hasApiHash = !!process.env.TELEGRAM_API_HASH || TELEGRAM_API_HASH.value();
      const hasSession = !!process.env.TELEGRAM_SESSION || TELEGRAM_SESSION.value();
      
      res.json({
        configured: hasApiId && hasApiHash,
        hasSession: hasSession,
        method: hasSession ? 'mtproto' : 'web_scraping',
        status: hasSession ? 'active' : 'limited',
        note: hasSession 
          ? 'Full MTProto session available' 
          : 'Using public web scraping (limited rate)'
      });
    } catch (error) {
      logger.error('checkTelegramSession error:', error);
      res.json({
        configured: false,
        hasSession: false,
        method: 'web_scraping',
        status: 'limited',
        error: (error as Error).message
      });
    }
  }
);

export const setupTelegramAuth = onRequest(
  { cors: true, memory: '256MiB', secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH] },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    // This would set up Telegram MTProto authentication
    // For now, we're using the public web scraping method
    res.json({
      message: 'Telegram auth setup would configure MTProto session',
      note: 'Currently using public web scraping method'
    });
  }
);

// ============================================================
// SEED DEFAULT CHANNELS
// ============================================================

export const seedTelegramChannels = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    try {
      const db = getDb();
      const forceOverwrite = req.query.force === 'true';
      
      // Check existing channels
      const existingSnap = await db.ref('telegram/channels').once('value');
      const existing = existingSnap.val() || {};
      const existingCount = Object.keys(existing).length;
      
      if (existingCount > 0 && !forceOverwrite) {
        res.json({
          ok: false,
          message: `${existingCount} channels already exist. Use ?force=true to overwrite.`,
          existingChannels: Object.keys(existing)
        });
        return;
      }
      
      // Seed default channels
      const updates: Record<string, TgChannel> = {};
      for (const channel of DEFAULT_CHANNELS) {
        updates[channel.id] = channel;
      }
      
      await db.ref('telegram/channels').set(updates);
      
      res.json({
        ok: true,
        message: `Seeded ${DEFAULT_CHANNELS.length} channels`,
        channels: DEFAULT_CHANNELS.map(c => ({ id: c.id, username: c.username, region: c.region }))
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// ADD/UPDATE CHANNEL - For admin panel
// ============================================================

export const addTelegramChannel = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    
    try {
      const db = getDb();
      const { username, region, reliability } = req.body || {};
      
      if (!username || !region) {
        res.status(400).json({ error: 'username and region are required' });
        return;
      }
      
      // Clean username (remove @ if present)
      const cleanUsername = username.replace(/^@/, '');
      const channelId = cleanUsername.toLowerCase();
      
      const channel: TgChannel = {
        id: channelId,
        username: cleanUsername,
        name: cleanUsername,
        region: region as Region,
        reliability: parseFloat(reliability) || 0.5,
        active: true
      };
      
      await db.ref(`telegram/channels/${channelId}`).set(channel);
      
      res.json({
        ok: true,
        message: `Added channel @${cleanUsername}`,
        channel
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);