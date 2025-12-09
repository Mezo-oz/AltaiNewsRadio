/**
 * Telegram API Module
 * 
 * Real Telegram API integration for channel scraping.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getDb, handleCors, requireAdminUser, getAxios, recordIngestionSuccess, recordIngestionError, sleep } from '../utils';
import { TelegramChannel, TelegramMessage, OSINTPacket, Region } from '../types';
import { normalizeTelegramMessage, normalizeTitle, scoreTextQuality, logNormalizationStats } from './normalization';
import { classifyIntel, shouldFilterPacket, checkDuplicate } from './classification';
import { recordIngestion } from './telemetry';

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

const DEFAULT_CHANNELS: TelegramChannel[] = [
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

async function ingestTelegramMessages(channel: TelegramChannel, messages: TelegramMessage[]): Promise<{ ingested: number; skipped: number }> {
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
      
      const packet: Partial<OSINTPacket> & { crossRegions?: string[]; classification?: any } = {
        id: packetId,
        title: normalizedTitle.substring(0, 100) + (normalizedTitle.length > 100 ? '...' : ''),
        summary: normalizedText.substring(0, 500),
        source: `Telegram: ${channel.name || channel.username}`,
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
        await db.ref(`osint_packets/${region}/packets/${packetId}`).set({
          ...packet,
          region: region
        });
      }
      
      // Log cross-region if multiple
      if (allRegions.length > 1) {
        logger.info(`Cross-region Telegram: "${normalizedTitle.substring(0, 40)}..." → [${allRegions.join(', ')}]`);
      }
      
      // Also save to legacy path for backwards compatibility
      await db.ref(`osint/${packetId}`).set(packet);
      
      // Record telemetry
      const latencyMs = Date.now() - startTime;
      recordIngestion(primaryRegion, `Telegram: ${channel.username}`, 'telegram', true, latencyMs, quality).catch(() => {});
      
      ingested++;
    } catch (err) {
      logger.error('Failed to ingest Telegram message:', err);
    }
  }
  
  return { ingested, skipped };
}

// ============================================================
// SCHEDULED INGESTION
// ============================================================

export const ingestTelegramHourly = onSchedule(
  { schedule: '15 * * * *', memory: '512MiB', timeoutSeconds: 540 },
  async () => {
    logger.info('Running hourly Telegram ingestion');
    
    const db = getDb();
    const channelsSnap = await db.ref('telegram/channels').once('value');
    let channels = channelsSnap.val() ? Object.values(channelsSnap.val()) as TelegramChannel[] : [];
    
    // Use default channels if none configured
    if (channels.length === 0) {
      logger.info('No channels in database, using defaults');
      channels = DEFAULT_CHANNELS;
    }
    
    const activeChannels = channels.filter(c => c.active !== false);
    let totalIngested = 0;
    let successCount = 0;
    let errorCount = 0;
    
    for (const channel of activeChannels) {
      try {
        logger.info(`Fetching from @${channel.username}...`);
        const messages = await fetchChannelMessages(channel.username, 10);
        
        if (messages.length > 0) {
          const { ingested } = await ingestTelegramMessages(channel, messages);
          totalIngested += ingested;
          successCount++;
          
          await db.ref(`telegram/channels/${channel.id}/lastScraped`).set(Date.now());
          await recordIngestionSuccess(`telegram-${channel.username}`, { packetCount: ingested });
          logger.info(`@${channel.username}: ${ingested} new messages`);
        } else {
          logger.warn(`@${channel.username}: No messages found (channel may be private or invalid)`);
        }
        
        await sleep(2000); // Rate limit between channels
      } catch (error) {
        errorCount++;
        logger.error(`Telegram channel ${channel.username} failed:`, (error as Error).message);
        await recordIngestionError(`telegram-${channel.username}`, error as Error);
      }
    }
    
    logger.info(`Telegram ingestion complete: ${totalIngested} messages from ${successCount}/${activeChannels.length} channels (${errorCount} errors)`);
  }
);

// ============================================================
// HTTP ENDPOINTS
// ============================================================

export const ingestTelegramNow = onRequest(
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
      const channelUsername = req.query.channel as string;
      
      let channels: TelegramChannel[];
      if (channelUsername) {
        // Look for specific channel in DB or defaults
        const snap = await db.ref(`telegram/channels`).orderByChild('username').equalTo(channelUsername).limitToFirst(1).once('value');
        channels = snap.val() ? Object.values(snap.val()) : [];
        
        // Check defaults if not in DB
        if (channels.length === 0) {
          const defaultChannel = DEFAULT_CHANNELS.find(c => c.username === channelUsername);
          if (defaultChannel) channels = [defaultChannel];
        }
      } else {
        const snap = await db.ref('telegram/channels').once('value');
        channels = snap.val() ? Object.values(snap.val()) : [];
        
        // Use defaults if DB is empty
        if (channels.length === 0) {
          channels = DEFAULT_CHANNELS;
        }
      }
      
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
  { cors: true },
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
  { cors: true },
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
  { cors: true },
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

export const getTelegramStatus = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const channelsSnap = await db.ref('telegram/channels').once('value');
      const channels = channelsSnap.val() ? Object.values(channelsSnap.val()) as TelegramChannel[] : [];
      
      const now = Date.now();
      const oneHourAgo = now - 60 * 60 * 1000;
      
      const status = channels.map(c => ({
        id: c.id,
        username: c.username,
        title: c.title,
        region: c.region,
        active: c.active !== false,
        lastScraped: c.lastScraped,
        isRecent: (c.lastScraped || 0) > oneHourAgo,
        messageCount: c.messageCount || 0
      }));
      
      res.json({
        channels: status,
        total: channels.length,
        active: channels.filter(c => c.active !== false).length
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const setupTelegramAuth = onRequest(
  { cors: true, secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH] },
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
      const updates: Record<string, TelegramChannel> = {};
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
