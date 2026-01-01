/**
 * Daily Ingestion Summary - OSINT Packets Only (MEMORY-SAFE v3)
 * 
 * Counts ONLY from osint_packets/{country}/* (canonical path)
 * 
 * MEMORY-SAFE: Uses orderByKey().limitToLast(N) — O(1) memory, no index required.
 * Time filtering done client-side on bounded result set.
 * 
 * @version 3.0.0 - orderByKey() rewrite (truly memory-safe)
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { getDb, handleCors } from '../utils';
import { sendDiscord } from './discord';

// ════════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ════════════════════════════════════════════════════════════════════════════════

const COUNTRIES = [
  'ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'syria', 'lebanon',
  'china', 'taiwan', 'northkorea', 'global'
];

// SLO thresholds (minutes)
const SLO_THRESHOLDS: Record<string, number> = {
  telegram: 60,   // Alert if no telegram packet in 60 min
  isw: 1440       // Alert if no ISW packet in 24h
};

// ════════════════════════════════════════════════════════════════════════════════
// MEMORY-SAFE BOUNDS
// ════════════════════════════════════════════════════════════════════════════════

// Maximum records to fetch per country per query (keeps memory bounded)
const MAX_RECORDS_PER_QUERY = 500;

// ════════════════════════════════════════════════════════════════════════════════
// SOURCE NORMALIZATION
// ════════════════════════════════════════════════════════════════════════════════

function normalizeSource(packet: any): string {
  const raw = packet.source || packet.sourceType || packet.origin || packet.provider || '';
  const lower = String(raw).toLowerCase();
  
  if (lower.includes('telegram') || lower.startsWith('t.me') || lower.includes('tg:')) {
    return 'telegram';
  }
  if (lower.includes('isw') || lower.includes('understandingwar') || lower.includes('institute for the study of war')) {
    return 'isw';
  }
  if (lower.includes('reuters') || lower.includes('ap news') || lower.includes('afp')) {
    return 'wire';
  }
  if (lower.includes('analysis') || lower.includes('critical threats')) {
    return 'analysis';
  }
  if (lower.includes('rss') || lower.includes('bbc') || lower.includes('guardian') || lower.includes('aljazeera')) {
    return 'news';
  }
  
  return 'other';
}

function getPacketTimestamp(packet: any): number {
  return packet.ts ?? packet.timestamp ?? packet.ingestedAt ?? packet.fetchedAt ?? packet.publishedAt ?? 0;
}

// ════════════════════════════════════════════════════════════════════════════════
// PACKET COUNTING - MEMORY-SAFE (orderByKey + client-side time filter)
// ════════════════════════════════════════════════════════════════════════════════

interface CountResult {
  total: number;
  bySource: Record<string, number>;
  byCountry: Record<string, number>;
  lastSeen: Record<string, number>;
  isBounded: boolean;
}

/**
 * Count packets from canonical path: osint_packets/{country}/*
 * MEMORY-SAFE: Uses orderByKey().limitToLast() — no index required
 * Time filtering done client-side on bounded result set
 */
async function countCanonicalPackets(since: number, until: number): Promise<CountResult> {
  const db = getDb();
  
  const result: CountResult = {
    total: 0,
    bySource: {},
    byCountry: {},
    lastSeen: {},
    isBounded: false
  };
  
  // Process countries in parallel with bounded reads
  const countPromises = COUNTRIES.map(async (country) => {
    const countryResult = {
      total: 0,
      bySource: {} as Record<string, number>,
      lastSeen: {} as Record<string, number>,
      hitLimit: false
    };
    
    try {
      // MEMORY-SAFE: orderByKey() is O(1) and needs no index
      const snap = await db.ref(`osint_packets/${country}`)
        .orderByKey()
        .limitToLast(MAX_RECORDS_PER_QUERY)
        .once('value');
      
      if (!snap.exists()) {
        return { country, result: countryResult };
      }
      
      // Check if we hit the limit (may be undercounting)
      if (snap.numChildren() >= MAX_RECORDS_PER_QUERY) {
        countryResult.hitLimit = true;
      }
      
      // Iterate using forEach — no .val() on entire snapshot
      snap.forEach((child) => {
        // Skip the "packets" subfolder (legacy nested path)
        if (child.key === 'packets') {
          return false; // continue
        }
        
        const packet = child.val();
        if (!packet || typeof packet !== 'object') {
          return false; // continue
        }
        
        const ts = getPacketTimestamp(packet);
        
        // Filter by time range
        if (ts >= since && ts <= until) {
          countryResult.total++;
          
          const source = normalizeSource(packet);
          countryResult.bySource[source] = (countryResult.bySource[source] || 0) + 1;
          
          if (ts > (countryResult.lastSeen[source] || 0)) {
            countryResult.lastSeen[source] = ts;
          }
        }
        
        return false; // continue iteration
      });
      
    } catch (error: any) {
      logger.debug(`[DailySummary] Failed to query ${country}: ${error.message}`);
    }
    
    return { country, result: countryResult };
  });
  
  // Aggregate results from all countries
  const countResults = await Promise.all(countPromises);
  
  for (const { country, result: countryResult } of countResults) {
    if (countryResult.total > 0) {
      result.total += countryResult.total;
      result.byCountry[country] = countryResult.total;
      
      for (const [source, count] of Object.entries(countryResult.bySource)) {
        result.bySource[source] = (result.bySource[source] || 0) + count;
      }
      
      for (const [source, ts] of Object.entries(countryResult.lastSeen)) {
        if (ts > (result.lastSeen[source] || 0)) {
          result.lastSeen[source] = ts;
        }
      }
    }
    
    if (countryResult.hitLimit) {
      result.isBounded = true;
    }
  }
  
  return result;
}

// ════════════════════════════════════════════════════════════════════════════════
// SLO FRESHNESS CHECK (MEMORY-SAFE)
// ════════════════════════════════════════════════════════════════════════════════

interface SLOStatus {
  source: string;
  threshold: number;
  lastSeen: number | null;
  minutesSince: number | null;
  breached: boolean;
}

/**
 * Check SLO freshness using bounded lookback
 */
async function checkSLOFreshness(): Promise<SLOStatus[]> {
  const now = Date.now();
  const lookback = now - (48 * 60 * 60 * 1000); // 48h lookback to find last packet
  
  const counts = await countCanonicalPackets(lookback, now);
  const statuses: SLOStatus[] = [];
  
  for (const [source, thresholdMinutes] of Object.entries(SLO_THRESHOLDS)) {
    const lastSeen = counts.lastSeen[source] || null;
    const minutesSince = lastSeen ? Math.round((now - lastSeen) / 60000) : null;
    const breached = lastSeen === null || minutesSince! > thresholdMinutes;
    
    statuses.push({
      source,
      threshold: thresholdMinutes,
      lastSeen,
      minutesSince,
      breached
    });
  }
  
  return statuses;
}

// ════════════════════════════════════════════════════════════════════════════════
// DISCORD FORMATTING
// ════════════════════════════════════════════════════════════════════════════════

function formatSummaryForDiscord(counts: CountResult, sloStatuses: SLOStatus[], date: string): string {
  const lines: string[] = [
    '📊 **Daily Ingestion Summary**',
    `Date: **${date}**`,
    `Total Packets (24h): **${counts.total}**${counts.isBounded ? '+' : ''}`,
    ''
  ];
  
  // Source breakdown
  lines.push('**By Source:**');
  const sources = Object.entries(counts.bySource).sort((a, b) => b[1] - a[1]);
  
  if (sources.length === 0) {
    lines.push('• ⚠️ No packets in last 24h');
  } else {
    for (const [source, count] of sources) {
      const emoji = source === 'telegram' ? '📱' : source === 'isw' ? '🔍' : '📄';
      lines.push(`• ${emoji} **${source}**: ${count}`);
    }
  }
  
  // SLO Status
  lines.push('', '**Freshness SLO:**');
  for (const slo of sloStatuses) {
    if (slo.breached) {
      const since = slo.minutesSince !== null ? `${slo.minutesSince}m ago` : 'NEVER';
      lines.push(`• 🚨 **${slo.source}**: BREACH (last: ${since}, SLO: ${slo.threshold}m)`);
    } else {
      lines.push(`• ✅ **${slo.source}**: OK (${slo.minutesSince}m ago)`);
    }
  }
  
  // Top countries
  lines.push('', '**Top Countries:**');
  const countries = Object.entries(counts.byCountry)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  
  for (const [country, count] of countries) {
    lines.push(`• ${country}: ${count}`);
  }
  
  if (counts.isBounded) {
    lines.push('', `_(Counts may be approximate due to sampling limit of ${MAX_RECORDS_PER_QUERY} per region)_`);
  }
  
  return lines.join('\n');
}

// ════════════════════════════════════════════════════════════════════════════════
// SCHEDULED JOBS
// ════════════════════════════════════════════════════════════════════════════════

/**
 * Daily summary at 09:00 UTC
 */
export const dailyIngestionSummary = onSchedule(
  {
    schedule: '0 9 * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 120
  },
  async () => {
    logger.info('[DailySummary] Starting (orderByKey, memory-safe)...');
    
    const db = getDb();
    const now = Date.now();
    const yesterday = now - (24 * 60 * 60 * 1000);
    const date = new Date().toISOString().split('T')[0];
    
    try {
      const counts = await countCanonicalPackets(yesterday, now);
      const sloStatuses = await checkSLOFreshness();
      
      logger.info(`[DailySummary] Total: ${counts.total}${counts.isBounded ? '+' : ''}, bySource: ${JSON.stringify(counts.bySource)}`);
      
      // Store summary
      await db.ref(`system/ingestion/dailySummary/${date}`).set({
        ...counts,
        generatedAt: now
      });
      await db.ref('system/ingestion/dailySummary/latest').set({
        ...counts,
        date,
        generatedAt: now
      });
      
      // Update attestations (backward compat)
      await db.ref(`system/attestations/telegram/${date}`).set({
        status: (counts.bySource.telegram || 0) > 0 ? 'OK' : 'MISSING',
        articlesIngested: counts.bySource.telegram || 0,
        timestamp: now
      });
      await db.ref(`system/attestations/isw/${date}`).set({
        status: (counts.bySource.isw || 0) > 0 ? 'OK' : 'MISSING',
        articlesIngested: counts.bySource.isw || 0,
        timestamp: now
      });
      
      // Send to Discord
      const cfgSnap = await db.ref('system/alerts/discord').once('value');
      const cfg = cfgSnap.val();
      
      if (cfg?.enabled && cfg.webhookUrl) {
        const message = formatSummaryForDiscord(counts, sloStatuses, date);
        await sendDiscord(cfg.webhookUrl, message);
      }
      
      logger.info('[DailySummary] Complete');
      
    } catch (error: any) {
      logger.error('[DailySummary] Error:', error);
    }
  }
);

/**
 * SLO check every 15 minutes (state-change alerts only)
 */
export const sloFreshnessCheck = onSchedule(
  {
    schedule: '*/15 * * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60
  },
  async () => {
    const db = getDb();
    
    try {
      const sloStatuses = await checkSLOFreshness();
      
      // Get previous state
      const prevSnap = await db.ref('system/slo/lastState').once('value');
      const prevState = prevSnap.val() || {};
      
      // Check for state changes
      const alerts: string[] = [];
      const newState: Record<string, boolean> = {};
      
      for (const slo of sloStatuses) {
        newState[slo.source] = slo.breached;
        const wasBreached = prevState[slo.source] === true;
        
        if (slo.breached && !wasBreached) {
          const since = slo.minutesSince !== null ? `${slo.minutesSince}m ago` : 'NEVER';
          alerts.push(`🚨 **${slo.source.toUpperCase()} SLO BREACH**: Last packet ${since} (threshold: ${slo.threshold}m)`);
        } else if (!slo.breached && wasBreached) {
          alerts.push(`✅ **${slo.source.toUpperCase()} RECOVERED**: Last packet ${slo.minutesSince}m ago`);
        }
      }
      
      // Save new state
      await db.ref('system/slo/lastState').set(newState);
      await db.ref('system/slo/lastCheck').set({
        timestamp: Date.now(),
        statuses: sloStatuses
      });
      
      // Send alerts on state change only
      if (alerts.length > 0) {
        const cfgSnap = await db.ref('system/alerts/discord').once('value');
        const cfg = cfgSnap.val();
        
        if (cfg?.enabled && cfg.webhookUrl) {
          await sendDiscord(cfg.webhookUrl, alerts.join('\n\n'));
        }
        
        logger.warn(`[SLO] State changes: ${alerts.join(' | ')}`);
      }
      
    } catch (error: any) {
      logger.error('[SLO] Error:', error);
    }
  }
);

// ════════════════════════════════════════════════════════════════════════════════
// HTTP ENDPOINTS
// ════════════════════════════════════════════════════════════════════════════════

/**
 * GET /ingestionStats?hours=24
 * MEMORY-SAFE: Uses orderByKey().limitToLast() — no index required
 */
export const ingestionStats = onRequest(
  { cors: true, memory: '256MiB', timeoutSeconds: 60 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const hours = Math.min(parseInt(req.query.hours as string) || 24, 168);  // Max 7 days
      const now = Date.now();
      const since = now - (hours * 60 * 60 * 1000);
      
      const counts = await countCanonicalPackets(since, now);
      const sloStatuses = await checkSLOFreshness();
      
      res.json({
        memorySafe: true,
        queryMethod: 'orderByKey',
        maxRecordsPerCountry: MAX_RECORDS_PER_QUERY,
        isApproximate: counts.isBounded,
        hours,
        since: new Date(since).toISOString(),
        until: new Date(now).toISOString(),
        ...counts,
        slo: sloStatuses,
        note: counts.isBounded 
          ? `Counts may be approximate (sampled max ${MAX_RECORDS_PER_QUERY} per region)`
          : 'Counts are exact within the time window'
      });
      
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
);

/**
 * Manual trigger
 */
export const triggerDailySummary = onRequest(
  { cors: true, memory: '256MiB', timeoutSeconds: 120 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const now = Date.now();
      const yesterday = now - (24 * 60 * 60 * 1000);
      const date = new Date().toISOString().split('T')[0];
      
      const counts = await countCanonicalPackets(yesterday, now);
      const sloStatuses = await checkSLOFreshness();
      
      if (req.query.discord === 'true') {
        const db = getDb();
        const cfgSnap = await db.ref('system/alerts/discord').once('value');
        const cfg = cfgSnap.val();
        
        if (cfg?.enabled && cfg.webhookUrl) {
          const message = formatSummaryForDiscord(counts, sloStatuses, date);
          await sendDiscord(cfg.webhookUrl, message);
        }
      }
      
      res.json({
        memorySafe: true,
        queryMethod: 'orderByKey',
        isApproximate: counts.isBounded,
        date,
        ...counts,
        slo: sloStatuses
      });
      
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
);