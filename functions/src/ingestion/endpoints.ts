/**
 * Ingestion HTTP Endpoints
 * 
 * Exposes source registry and intel classification via HTTP.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

import {
  getRegionSources,
  getAllSourcesForRegion,
  getAvailableRegions,
  getRegistryStats,
  getSourcesByTier,
  calculateAggregateReliability,
  SourceConfig
} from './sourceRegistry';

import {
  RawArticle,
  IntelPacket,
  createIntelPacket,
  storeIntelPacket,
  storeIntelPacketsBatch,
  getRecentIntel,
  getIntelByEntity,
  getUrgentIntel,
  getIntelSummaryForRegion,
  cleanupExpiredIntel
} from './classifyIntel';

// Secrets
const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// Get Firestore instance - use named database "anrai"
function getFirestore() {
  const { getFirestore: getFs } = require('firebase-admin/firestore');
  return getFs(admin.app(), 'anrai');
}

// CORS helper
function setCorsHeaders(req: any, res: any) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

// ============================================================================
// SOURCE REGISTRY ENDPOINTS
// ============================================================================

/**
 * Get source registry info
 * GET: /getSourceRegistry?region=ukraine
 * GET: /getSourceRegistry (returns all regions)
 */
export const getSourceRegistry = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { region, tier } = req.query;
    
    if (region) {
      // Get sources for specific region
      const sources = getAllSourcesForRegion(region as string);
      res.json({
        ok: true,
        region,
        sources,
        count: sources.length
      });
    } else if (tier) {
      // Get sources by tier
      const sources = getSourcesByTier(parseInt(tier as string) as 1 | 2 | 3 | 4);
      res.json({
        ok: true,
        tier: parseInt(tier as string),
        sources,
        count: sources.length
      });
    } else {
      // Return overview
      const regions = getAvailableRegions();
      const stats = getRegistryStats();
      
      res.json({
        ok: true,
        regions,
        stats
      });
    }
    
  } catch (error: any) {
    logger.error('getSourceRegistry error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

// ============================================================================
// INTEL CLASSIFICATION ENDPOINTS
// ============================================================================

/**
 * Classify and store a single article
 * POST: { region, sourceId, title, url, date, text }
 */
export const classifyAndStoreIntel = onRequest({
  cors: true,
  timeoutSeconds: 60,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'POST required' });
    return;
  }
  
  try {
    const { region, sourceId, title, url, date, text } = req.body;
    
    if (!region || !sourceId || !title || !text) {
      res.status(400).json({ 
        ok: false, 
        error: 'Required: region, sourceId, title, text' 
      });
      return;
    }
    
    // Create raw article
    const raw: RawArticle = {
      id: `${sourceId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      region,
      sourceId,
      title,
      url: url || '',
      date: date || new Date().toISOString(),
      text,
      scrapedAt: new Date().toISOString()
    };
    
    // Classify and create packet
    const packet = await createIntelPacket(raw);
    
    // Store to Firestore
    const db = getFirestore();
    await storeIntelPacket(packet, db);
    
    res.json({
      ok: true,
      packet: {
        id: packet.id,
        type: packet.type,
        tags: packet.tags,
        entities: packet.entities,
        urgency: packet.urgency,
        confidence: packet.confidence,
        summary: packet.summary
      }
    });
    
  } catch (error: any) {
    logger.error('classifyAndStoreIntel error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Batch classify and store multiple articles
 * POST: { articles: [{ region, sourceId, title, url, date, text }, ...] }
 */
export const classifyAndStoreBatch = onRequest({
  cors: true,
  timeoutSeconds: 300,
  memory: '1GiB',
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'POST required' });
    return;
  }
  
  try {
    const { articles } = req.body;
    
    if (!articles || !Array.isArray(articles)) {
      res.status(400).json({ ok: false, error: 'Required: articles[]' });
      return;
    }
    
    logger.info(`Processing batch of ${articles.length} articles`);
    
    const packets: IntelPacket[] = [];
    const errors: string[] = [];
    
    // Process in parallel with concurrency limit
    const concurrency = 5;
    for (let i = 0; i < articles.length; i += concurrency) {
      const batch = articles.slice(i, i + concurrency);
      
      const results = await Promise.allSettled(
        batch.map(async (article: any) => {
          const raw: RawArticle = {
            id: `${article.sourceId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            region: article.region,
            sourceId: article.sourceId,
            title: article.title,
            url: article.url || '',
            date: article.date || new Date().toISOString(),
            text: article.text,
            scrapedAt: new Date().toISOString()
          };
          
          return createIntelPacket(raw);
        })
      );
      
      for (const result of results) {
        if (result.status === 'fulfilled') {
          packets.push(result.value);
        } else {
          errors.push(result.reason?.message || 'Unknown error');
        }
      }
    }
    
    // Store all packets
    const db = getFirestore();
    const storeResult = await storeIntelPacketsBatch(packets, db);
    
    res.json({
      ok: true,
      processed: articles.length,
      classified: packets.length,
      stored: storeResult.success,
      failed: storeResult.failed + errors.length,
      errors: errors.slice(0, 10) // Return first 10 errors
    });
    
  } catch (error: any) {
    logger.error('classifyAndStoreBatch error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get recent intel for a region
 * GET: /getIntel?region=ukraine&limit=20&type=military&since=2024-01-01
 */
export const getIntel = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { region, limit, type, minTier, since, tags, entity, entityType } = req.query;
    
    if (!region) {
      res.status(400).json({ ok: false, error: 'Required: region' });
      return;
    }
    
    const db = getFirestore();
    
    // Entity search
    if (entity && entityType) {
      const packets = await getIntelByEntity(
        region as string,
        entityType as 'countries' | 'organizations' | 'persons',
        entity as string,
        db,
        parseInt(limit as string) || 20
      );
      
      res.json({ ok: true, packets, count: packets.length });
      return;
    }
    
    // Standard search
    const packets = await getRecentIntel(region as string, db, {
      limit: parseInt(limit as string) || 20,
      type: type as any,
      minTier: minTier ? parseInt(minTier as string) : undefined,
      since: since as string,
      tags: tags ? (tags as string).split(',') : undefined
    });
    
    res.json({ ok: true, packets, count: packets.length });
    
  } catch (error: any) {
    logger.error('getIntel error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get urgent intel across regions
 * GET: /getUrgentIntel?regions=ukraine,taiwan&minUrgency=high
 */
export const getUrgentIntelEndpoint = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { regions, minUrgency } = req.query;
    
    const regionList = regions 
      ? (regions as string).split(',') 
      : getAvailableRegions();
    
    const db = getFirestore();
    const packets = await getUrgentIntel(
      db, 
      regionList,
      (minUrgency as 'medium' | 'high' | 'critical') || 'high'
    );
    
    res.json({ ok: true, packets, count: packets.length });
    
  } catch (error: any) {
    logger.error('getUrgentIntel error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get intel summary for assessment generation
 * GET: /getIntelSummary?region=ukraine&days=7
 */
export const getIntelSummary = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { region, days } = req.query;
    
    if (!region) {
      res.status(400).json({ ok: false, error: 'Required: region' });
      return;
    }
    
    const db = getFirestore();
    const summary = await getIntelSummaryForRegion(
      region as string,
      db,
      parseInt(days as string) || 7
    );
    
    res.json({ ok: true, summary });
    
  } catch (error: any) {
    logger.error('getIntelSummary error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Cleanup expired intel packets
 * POST: { region } or { regions: [...] }
 */
export const cleanupIntel = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { region, regions } = req.body || req.query;
    
    const regionList = regions 
      ? (Array.isArray(regions) ? regions : (regions as string).split(','))
      : region 
        ? [region] 
        : getAvailableRegions();
    
    const db = getFirestore();
    let totalCleaned = 0;
    
    for (const r of regionList) {
      const cleaned = await cleanupExpiredIntel(db, r as string);
      totalCleaned += cleaned;
    }
    
    res.json({ ok: true, cleaned: totalCleaned, regions: regionList });
    
  } catch (error: any) {
    logger.error('cleanupIntel error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Calculate aggregate reliability for sources
 * POST: { sourceIds: [...] }
 */
export const calculateReliability = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { sourceIds } = req.body || {};
    
    if (!sourceIds || !Array.isArray(sourceIds)) {
      res.status(400).json({ ok: false, error: 'Required: sourceIds[]' });
      return;
    }
    
    const result = calculateAggregateReliability(sourceIds);
    
    res.json({ ok: true, ...result });
    
  } catch (error: any) {
    logger.error('calculateReliability error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});