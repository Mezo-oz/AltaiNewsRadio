/**
 * Polymarket Module
 * 
 * Handles fetching and updating prediction market data from Polymarket.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { getDb, handleCors, sleep } from '../utils';
import { Region, REGIONS, PolymarketMarket } from '../types';
import { 
  classifyPricing, 
  PRICING_EPSILON,
  formatPricingForAPI 
} from './pricing';

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// Region to Polymarket tag mapping
const REGION_TAGS: Record<string, string[]> = {
  ukraine: ['ukraine', 'russia', 'zelensky', 'putin', 'nato'],
  gaza: ['gaza', 'hamas', 'palestinian'],
  israel: ['israel', 'netanyahu', 'idf'],
  iran: ['iran', 'tehran', 'khamenei'],
  china: ['china', 'taiwan', 'xi jinping', 'beijing'],
  syria: ['syria', 'assad', 'damascus'],
  yemen: ['yemen', 'houthi'],
  korea: ['korea', 'kim jong', 'pyongyang'],
  venezuela: ['venezuela', 'maduro'],
  middle_east: ['middle east', 'saudi', 'gulf'],
  global: []
};

/**
 * Fetch markets from Polymarket API
 */
async function fetchPolymarketMarkets(): Promise<any[]> {
  try {
    const response = await fetch('https://gamma-api.polymarket.com/markets?closed=false&limit=100', {
      headers: {
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`Polymarket API error: ${response.status}`);
    }

    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    logger.error('fetchPolymarketMarkets error:', error);
    return [];
  }
}

/**
 * Categorize market by region based on question/description
 */
function categorizeMarket(market: any): Region | null {
  const text = `${market.question || ''} ${market.description || ''}`.toLowerCase();

  for (const [region, tags] of Object.entries(REGION_TAGS)) {
    if (tags.length === 0) continue;
    
    for (const tag of tags) {
      if (text.includes(tag.toLowerCase())) {
        return region as Region;
      }
    }
  }

  return null;
}

/**
 * Transform Polymarket API response to our format
 */
function transformMarket(market: any, region: Region): Partial<PolymarketMarket> {
  // Get YES probability
  let probability = 0.5;
  if (market.outcomePrices) {
    try {
      const prices = JSON.parse(market.outcomePrices);
      probability = parseFloat(prices[0]) || 0.5;
    } catch {
      probability = 0.5;
    }
  }

  // Try multiple fields for the question/title
  const question = market.question || market.title || market.groupItemTitle || '';
  
  // Skip markets without a proper question
  if (!question) {
    logger.warn(`Market ${market.id || market.conditionId} has no question/title`);
  }

  const result: Partial<PolymarketMarket> = {
    id: market.id || market.conditionId || '',
    slug: market.slug || market.id || '',
    question,
    description: market.description || '',
    probability,
    volume: parseFloat(market.volume) || 0,
    liquidity: parseFloat(market.liquidity) || 0,
    endDate: market.endDate || null,
    resolved: market.closed === true,
    region,
    lastUpdated: Date.now()
  };

  // Only add resolution if it exists (avoid undefined)
  if (market.resolution !== undefined) {
    result.resolution = market.resolution;
  }

  return result;
}

/**
 * Refresh Polymarket markets - Scheduled
 */
export const refreshPolymarketMarkets = onSchedule(
  {
    schedule: 'every 30 minutes',
    memory: '512MiB',
    timeoutSeconds: 300
  },
  async (event) => {
    logger.info('Starting Polymarket refresh');
    const db = getDb();

    try {
      const markets = await fetchPolymarketMarkets();
      logger.info(`Fetched ${markets.length} markets from Polymarket`);

      let updated = 0;
      let skipped = 0;

      for (const market of markets) {
        const region = categorizeMarket(market);
        
        if (!region) {
          skipped++;
          continue;
        }

        const transformed = transformMarket(market, region);
        const marketId = transformed.slug || transformed.id;

        // Skip markets without an ID or question
        if (!marketId || !transformed.question) {
          skipped++;
          continue;
        }

        // Check if market exists and preserve assessment
        const existingSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/assessment`).once('value');
        const existingAssessment = existingSnap.val();

        // Update market data
        await db.ref(`polymarketMarkets/${region}/${marketId}`).update({
          ...transformed,
          ...(existingAssessment && { assessment: existingAssessment })
        });

        // Store price history
        await db.ref(`marketHistory/${marketId}`).push({
          probability: transformed.probability,
          volume: transformed.volume,
          timestamp: Date.now()
        });

        updated++;
      }

      logger.info(`Polymarket refresh complete: ${updated} updated, ${skipped} skipped`);

      // Update last refresh timestamp
      await db.ref('system/lastPolymarketRefresh').set(Date.now());
    } catch (error) {
      logger.error('refreshPolymarketMarkets error:', error);
    }
  }
);

/**
 * Manual trigger for Polymarket refresh
 */
export const refreshPolymarketMarkets_manual = onRequest(
  {
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 300
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const db = getDb();
      const markets = await fetchPolymarketMarkets();

      let updated = 0;

      for (const market of markets) {
        const region = categorizeMarket(market);
        if (!region) continue;

        const transformed = transformMarket(market, region);
        const marketId = transformed.slug || transformed.id;
        
        // Skip markets without an ID or question
        if (!marketId || !transformed.question) continue;

        await db.ref(`polymarketMarkets/${region}/${marketId}`).update(transformed);
        updated++;
      }

      await db.ref('system/lastPolymarketRefresh').set(Date.now());

      res.json({
        success: true,
        fetched: markets.length,
        updated,
        timestamp: Date.now()
      });
    } catch (error) {
      logger.error('refreshPolymarketMarkets_manual error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * List markets for a region
 */
export const listMarketsForRegion = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const region = (req.query.region || req.body?.region) as string;

      if (!region) {
        res.status(400).json({ error: 'region required' });
        return;
      }

      const db = getDb();
      const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const markets = snap.val() || {};

      const marketList = Object.entries(markets).map(([id, data]) => ({
        id,
        ...(data as any)
      }));

      // Sort by volume
      marketList.sort((a, b) => (b.volume || 0) - (a.volume || 0));

      res.json({
        region,
        markets: marketList,
        count: marketList.length
      });
    } catch (error) {
      logger.error('listMarketsForRegion error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Get single market detail
 */
export const getMarketDetail = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const region = (req.query.region || req.body?.region) as string;
      const marketId = (req.query.marketId || req.body?.marketId) as string;

      if (!region || !marketId) {
        res.status(400).json({ error: 'region and marketId required' });
        return;
      }

      const db = getDb();
      const snap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
      const market = snap.val();

      if (!market) {
        res.status(404).json({ error: 'Market not found' });
        return;
      }

      // Get price history
      const historySnap = await db.ref(`marketHistory/${marketId}`)
        .orderByChild('timestamp')
        .limitToLast(100)
        .once('value');

      const history: any[] = [];
      historySnap.forEach(child => {
        history.push(child.val());
        return false;
      });

      res.json({
        id: marketId,
        region,
        ...market,
        priceHistory: history
      });
    } catch (error) {
      logger.error('getMarketDetail error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Get markets with high divergence between AIE and Polymarket
 */

export const getMarketsWithDivergence = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const threshold = parseFloat(req.query.threshold as string) || 0.1;
      const db = getDb();
      const snap = await db.ref('polymarketMarkets').once('value');
      const allMarkets = snap.val() || {};

      const divergentMarkets: any[] = [];

      for (const region of REGIONS) {
        const regionMarkets = allMarkets[region] || {};

        for (const [id, market] of Object.entries(regionMarkets)) {
          const m = market as any;
          if (!m.assessment || m.resolved) continue;

          // Get raw values
          const aieRaw = m.assessment.probability;  // 0-100
          const marketRaw = m.probability || 0.5;   // 0-1
          
          // Use pricing utility for proper classification
          const pricing = classifyPricing(aieRaw, marketRaw);
          
          // Only include if above threshold AND not FAIR
          if (Math.abs(pricing.deltaDecimal) >= threshold && pricing.isMaterialDivergence) {
            divergentMarkets.push({
              id,
              region,
              question: m.question,
              // FIXED: All probabilities in 0-1 decimal format
              probabilityMarket: pricing.marketDecimal,
              probabilityAIE: pricing.aieDecimal,
              divergence: pricing.deltaDecimal,
              // NEW: Pricing classification
              pricing: pricing.signal,
              pricingExplanation: pricing.explanation,
              // Legacy fields (for backwards compatibility)
              confidence: m.assessment.confidence,
              volume: m.volume
            });
          }
        }
      }

      // Sort by absolute divergence
      divergentMarkets.sort((a, b) => Math.abs(b.divergence) - Math.abs(a.divergence));

      res.json({
        markets: divergentMarkets,
        count: divergentMarkets.length,
        threshold,
        // NEW: Meta information
        meta: {
          probabilityUnit: 'decimal',
          note: 'All probabilities are 0-1 decimals. Markets with FAIR pricing are excluded.'
        }
      });
    } catch (error) {
      logger.error('getMarketsWithDivergence error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);