/**
 * DATA HYGIENE ENDPOINTS
 * 
 * HTTP endpoints for running data hygiene tasks:
 * - Market timestamp population
 * - OSINT source normalization backfill
 * 
 * These are ONE-TIME or periodic maintenance tasks.
 * They do NOT change model logic.
 * 
 * @version 1.0
 */

import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { getDb, setCorsHeaders } from '../../utils';
import { resolvePacketSource, SOURCE_REGISTRY } from './types';

// ============================================================
// CONFIGURATION
// ============================================================

/** Market timestamps to set (region -> marketId -> endDate) */
const MARKET_TIMESTAMPS: Record<string, Record<string, string>> = {
  ukraine: {
    'russia-x-ukraine-ceasefire-before-2027': '2027-01-01T00:00:00Z',
    'russia-ukraine-ceasefire-before-2026': '2026-01-01T00:00:00Z',
    'russia-ukraine-peace-deal-before-2027': '2027-01-01T00:00:00Z',
    'russia-ukraine-war-end-before-2027': '2027-01-01T00:00:00Z',
    'ukraine-ceasefire-2025': '2025-12-31T23:59:59Z',
  },
  russia: {
    'putin-out-of-power-before-2027': '2027-01-01T00:00:00Z',
    'putin-leaves-power-before-2026': '2026-01-01T00:00:00Z',
    'regime-change-russia-before-2027': '2027-01-01T00:00:00Z',
  },
  israel: {
    'israel-hamas-ceasefire-before-2026': '2026-01-01T00:00:00Z',
    'gaza-ceasefire-before-2026': '2026-01-01T00:00:00Z',
    'israel-hezbollah-ceasefire-before-2026': '2026-01-01T00:00:00Z',
  },
  iran: {
    'iran-nuclear-deal-before-2027': '2027-01-01T00:00:00Z',
  },
  china: {
    'china-taiwan-invasion-before-2027': '2027-01-01T00:00:00Z',
    'taiwan-conflict-before-2030': '2030-01-01T00:00:00Z',
  },
};

/** Regions to process for source hygiene */
const OSINT_REGIONS = [
  'ukraine', 'russia', 'eastern_europe', 'nato', 'europe',
  'israel', 'gaza', 'iran', 'middle_east',
  'china', 'taiwan',
  'yemen',
  'venezuela', 'latin_america'
];

/** Days of OSINT data to backfill */
const BACKFILL_DAYS = 14;

// ============================================================
// MARKET TIMESTAMP HYGIENE
// ============================================================

/**
 * Set endDate on markets that are missing it.
 * 
 * POST /hygieneMarketTimestamps
 * Body: { dryRun?: boolean }
 */
export const hygieneMarketTimestamps = onRequest({
  region: 'us-central1',
  memory: '256MiB',
  timeoutSeconds: 120
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  
  const db = getDb();
  const dryRun = req.body?.dryRun === true;
  
  logger.info('[Hygiene] Starting market timestamp hygiene', { dryRun });
  
  const results: { region: string; marketId: string; action: string; endDate?: string }[] = [];
  
  for (const [region, markets] of Object.entries(MARKET_TIMESTAMPS)) {
    for (const [marketId, endDate] of Object.entries(markets)) {
      const marketRef = db.ref(`polymarketMarkets/${region}/${marketId}`);
      const snap = await marketRef.once('value');
      
      if (!snap.exists()) {
        results.push({ region, marketId, action: 'NOT_FOUND' });
        continue;
      }
      
      const market = snap.val();
      
      if (market.endDate) {
        results.push({ region, marketId, action: 'SKIPPED_HAS_ENDDATE', endDate: market.endDate });
        continue;
      }
      
      if (!dryRun) {
        await marketRef.update({
          endDate,
          _timestampHygiene: {
            setAt: new Date().toISOString(),
            source: 'hygieneMarketTimestamps'
          }
        });
      }
      
      results.push({ region, marketId, action: dryRun ? 'WOULD_SET' : 'SET', endDate });
    }
  }
  
  // Scan for other markets that might need timestamps
  const suggestions: { region: string; marketId: string; question: string; suggestedDate?: string }[] = [];
  
  for (const region of Object.keys(MARKET_TIMESTAMPS)) {
    const regionSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    if (!regionSnap.exists()) continue;
    
    const markets = regionSnap.val();
    for (const [marketId, market] of Object.entries(markets)) {
      const m = market as any;
      if (m.endDate || m.deadline) continue;
      
      const question = (m.question || m.title || '').toLowerCase();
      
      // Check if it looks like a long-horizon market
      if (question.includes('ceasefire') || 
          question.includes('peace') || 
          question.includes('out of power') ||
          question.includes('regime change')) {
        
        const yearMatch = question.match(/before[- ](\d{4})/i) || question.match(/by[- ](\d{4})/i);
        suggestions.push({
          region,
          marketId,
          question: m.question?.substring(0, 100),
          suggestedDate: yearMatch ? `${yearMatch[1]}-01-01T00:00:00Z` : undefined
        });
      }
    }
  }
  
  const summary = {
    dryRun,
    processed: results.length,
    set: results.filter(r => r.action === 'SET' || r.action === 'WOULD_SET').length,
    skipped: results.filter(r => r.action === 'SKIPPED_HAS_ENDDATE').length,
    notFound: results.filter(r => r.action === 'NOT_FOUND').length,
  };
  
  logger.info('[Hygiene] Market timestamp hygiene complete', summary);
  
  res.json({
    success: true,
    summary,
    results,
    suggestions: suggestions.slice(0, 20)
  });
});

// ============================================================
// OSINT SOURCE HYGIENE
// ============================================================

/**
 * Backfill source resolution on recent OSINT packets.
 * 
 * POST /hygieneOsintSources
 * Body: { dryRun?: boolean, region?: string, days?: number }
 */
export const hygieneOsintSources = onRequest({
  region: 'us-central1',
  memory: '1GiB',
  timeoutSeconds: 300
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  
  const db = getDb();
  const dryRun = req.body?.dryRun === true;
  const targetRegion = req.body?.region;
  const days = req.body?.days || BACKFILL_DAYS;
  
  const regionsToProcess = targetRegion ? [targetRegion] : OSINT_REGIONS;
  
  logger.info('[Hygiene] Starting OSINT source hygiene', { 
    dryRun, 
    regions: regionsToProcess.length,
    days 
  });
  
  const now = Date.now();
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  
  let totalProcessed = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalStillUnknown = 0;
  
  const sourceStats: Record<string, number> = {};
  const regionStats: Record<string, { processed: number; updated: number }> = {};
  
  for (const region of regionsToProcess) {
    let regionProcessed = 0;
    let regionUpdated = 0;
    
    const paths = [
      `osint_packets/${region}`,
      `osint_packets/${region}/packets`
    ];
    
    for (const basePath of paths) {
      try {
        const snap = await db.ref(basePath)
          .orderByChild('timestamp')
          .startAt(cutoff)
          .limitToLast(500)  // Cap per path to avoid OOM
          .once('value');
        
        if (!snap.exists()) continue;
        
        const packets = snap.val();
        const updates: Record<string, any> = {};
        
        for (const [packetId, packet] of Object.entries(packets)) {
          if (packetId === 'packets') continue;
          
          const p = packet as any;
          regionProcessed++;
          totalProcessed++;
          
          const currentSource = p.source || 'unknown';
          const resolvedSource = resolvePacketSource(p);
          
          sourceStats[resolvedSource] = (sourceStats[resolvedSource] || 0) + 1;
          
          // Skip if already resolved correctly
          if (currentSource !== 'unknown' && currentSource === resolvedSource) {
            totalSkipped++;
            continue;
          }
          
          // Skip if couldn't resolve
          if (resolvedSource === 'unknown') {
            if (currentSource === 'unknown') {
              totalStillUnknown++;
            }
            continue;
          }
          
          // Need to update
          if (!dryRun) {
            updates[`${packetId}/source`] = resolvedSource;
            updates[`${packetId}/_sourceHygiene`] = {
              previousSource: currentSource,
              resolvedAt: new Date().toISOString()
            };
          }
          
          regionUpdated++;
          totalUpdated++;
        }
        
        // Apply updates
        if (!dryRun && Object.keys(updates).length > 0) {
          await db.ref(basePath).update(updates);
        }
        
      } catch (error: any) {
        logger.warn(`[Hygiene] Error processing ${basePath}: ${error.message}`);
      }
    }
    
    regionStats[region] = { processed: regionProcessed, updated: regionUpdated };
  }
  
  const summary = {
    dryRun,
    days,
    regionsProcessed: regionsToProcess.length,
    totalProcessed,
    totalUpdated,
    totalSkipped,
    totalStillUnknown
  };
  
  logger.info('[Hygiene] OSINT source hygiene complete', summary);
  
  // Sort sources by count
  const topSources = Object.entries(sourceStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([source, count]) => ({ source, count }));
  
  res.json({
    success: true,
    summary,
    regionStats,
    topSources,
    registrySize: Object.keys(SOURCE_REGISTRY).length
  });
});

// ============================================================
// COMBINED HYGIENE (convenience endpoint)
// ============================================================

/**
 * Run both hygiene tasks.
 * 
 * POST /runDataHygiene
 * Body: { dryRun?: boolean }
 */
export const runDataHygiene = onRequest({
  region: 'us-central1',
  memory: '1GiB',
  timeoutSeconds: 540
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  
  const dryRun = req.body?.dryRun === true;
  
  logger.info('[Hygiene] Starting combined data hygiene', { dryRun });
  
  const db = getDb();
  const results: any = {
    dryRun,
    timestamp: new Date().toISOString(),
    marketTimestamps: { processed: 0, set: 0 },
    osintSources: { processed: 0, updated: 0 }
  };
  
  // Part 1: Market timestamps
  logger.info('[Hygiene] Phase 1: Market timestamps');
  
  for (const [region, markets] of Object.entries(MARKET_TIMESTAMPS)) {
    for (const [marketId, endDate] of Object.entries(markets)) {
      results.marketTimestamps.processed++;
      
      const marketRef = db.ref(`polymarketMarkets/${region}/${marketId}`);
      const snap = await marketRef.once('value');
      
      if (!snap.exists()) continue;
      
      const market = snap.val();
      if (market.endDate) continue;
      
      if (!dryRun) {
        await marketRef.update({
          endDate,
          _timestampHygiene: {
            setAt: new Date().toISOString(),
            source: 'runDataHygiene'
          }
        });
      }
      
      results.marketTimestamps.set++;
    }
  }
  
  // Part 2: OSINT sources (limited to avoid timeout)
  logger.info('[Hygiene] Phase 2: OSINT sources');
  
  const now = Date.now();
  const cutoff = now - 7 * 24 * 60 * 60 * 1000;  // 7 days only for combined
  
  for (const region of OSINT_REGIONS.slice(0, 5)) {  // Limit regions in combined
    try {
      const snap = await db.ref(`osint_packets/${region}`)
        .orderByChild('timestamp')
        .startAt(cutoff)
        .limitToLast(200)
        .once('value');
      
      if (!snap.exists()) continue;
      
      const packets = snap.val();
      const updates: Record<string, any> = {};
      
      for (const [packetId, packet] of Object.entries(packets)) {
        if (packetId === 'packets') continue;
        
        const p = packet as any;
        results.osintSources.processed++;
        
        const currentSource = p.source || 'unknown';
        const resolvedSource = resolvePacketSource(p);
        
        if (currentSource === 'unknown' && resolvedSource !== 'unknown') {
          if (!dryRun) {
            updates[`${packetId}/source`] = resolvedSource;
          }
          results.osintSources.updated++;
        }
      }
      
      if (!dryRun && Object.keys(updates).length > 0) {
        await db.ref(`osint_packets/${region}`).update(updates);
      }
      
    } catch (error: any) {
      logger.warn(`[Hygiene] Error on ${region}: ${error.message}`);
    }
  }
  
  logger.info('[Hygiene] Combined data hygiene complete', results);
  
  res.json({
    success: true,
    ...results
  });
});
