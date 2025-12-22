/**
 * FIREBASE MARKET DATA PROVIDER
 * =============================
 * 
 * Firebase Realtime Database implementation of MarketDataProvider.
 * Provides data for the Assessment Trigger Engine.
 * 
 * DB PATHS USED:
 * - polymarketMarkets/{region}/{marketId}/deepAssessment/timestamp
 * - polymarketMarkets/{region}/{marketId}/deepAssessment/probability
 * - polymarketMarkets/{region}/{marketId}/currentProbability
 * - polymarketMarkets/{region}/{marketId}/priceHistory/{timestamp}
 * - polymarketMarkets/{region}/{marketId}/resolution
 * - normalizedRecords/{region}/{recordId} (or market-specific path)
 */

import type { Database, Reference } from 'firebase-admin/database';
import type { MarketDataProvider } from './assessmentTrigger';

// ============================================================
// TYPES
// ============================================================

interface DeepAssessment {
  timestamp?: number;
  probability?: number;
  // ... other assessment fields
}

interface PriceHistoryEntry {
  timestamp: number;
  price: number;
}

interface MarketData {
  deepAssessment?: DeepAssessment;
  currentProbability?: number;
  priceHistory?: Record<string, PriceHistoryEntry>;
  resolution?: {
    resolved: boolean;
    outcome?: 'YES' | 'NO';
    resolvedAt?: number;
  };
}

// ============================================================
// FIREBASE MARKET DATA PROVIDER
// ============================================================

export class FirebaseMarketDataProvider implements MarketDataProvider {
  private db: Database;
  private region: string;
  
  /**
   * Create a Firebase-backed data provider.
   * 
   * @param db - Firebase Realtime Database instance
   * @param region - Region for market lookups (e.g., 'ukraine', 'taiwan', 'global')
   */
  constructor(db: Database, region: string) {
    this.db = db;
    this.region = region;
  }
  
  /**
   * Get the base reference for a market.
   */
  private marketRef(marketId: string): Reference {
    return this.db.ref(`polymarketMarkets/${this.region}/${marketId}`);
  }
  
  /**
   * Get timestamp of last assessment for a market.
   * 
   * Path: polymarketMarkets/{region}/{marketId}/deepAssessment/timestamp
   */
  async getLastAssessmentTimestamp(marketId: string): Promise<number | null> {
    try {
      const snapshot = await this.marketRef(marketId)
        .child('deepAssessment/timestamp')
        .once('value');
      
      const value = snapshot.val();
      return typeof value === 'number' ? value : null;
    } catch (error) {
      console.error(`Error getting last assessment timestamp for ${marketId}:`, error);
      return null;
    }
  }
  
  /**
   * Count normalized records relevant to this market since a timestamp.
   * 
   * This counts records that:
   * 1. Were ingested after sinceTimestamp
   * 2. Are relevant to this market's region/topic
   * 
   * Path: normalizedRecords/{region} (filtered by ingestedAt)
   * 
   * NOTE: In production, you may want to:
   * - Use a market-specific record count stored on the market itself
   * - Query by market tags/topics
   * - Use a Cloud Function to maintain counts
   */
  async countNewRecords(marketId: string, sinceTimestamp: number): Promise<number> {
    try {
      // Option 1: Check market-specific record count (recommended for production)
      const countSnapshot = await this.marketRef(marketId)
        .child('recordCount')
        .once('value');
      
      const recordCount = countSnapshot.val();
      if (typeof recordCount === 'object' && recordCount !== null) {
        // If we store { total, lastChecked }, compute delta
        const lastChecked = recordCount.lastCheckedAt || 0;
        if (lastChecked >= sinceTimestamp) {
          return recordCount.countSince || 0;
        }
      }
      
      // Option 2: Query normalized records by region and timestamp
      // This is more expensive but works as fallback
      // IMPORTANT: Cap at 200 to prevent unbounded scans on high-volume days
      // Triggers need directional signals, not exact counts
      const recordsRef = this.db.ref(`normalizedRecords/${this.region}`);
      const snapshot = await recordsRef
        .orderByChild('ingestedAt')
        .startAt(sinceTimestamp)
        .limitToFirst(200)  // Cap to prevent runaway scans
        .once('value');
      
      if (!snapshot.exists()) {
        return 0;
      }
      
      // Count records (could filter by market relevance here)
      let count = 0;
      snapshot.forEach(() => {
        count++;
        return false; // Continue iteration
      });
      
      return count;
    } catch (error) {
      console.error(`Error counting new records for ${marketId}:`, error);
      return 0;
    }
  }
  
  /**
   * Get current Polymarket price (0-1).
   * 
   * Path: polymarketMarkets/{region}/{marketId}/currentProbability
   * 
   * NOTE: Normalizes to 0-1 scale. If value > 1, assumes 0-100 scale.
   */
  async getCurrentMarketPrice(marketId: string): Promise<number | null> {
    try {
      const snapshot = await this.marketRef(marketId)
        .child('currentProbability')
        .once('value');
      
      const value = snapshot.val();
      if (typeof value === 'number') {
        // Normalize to 0-1 scale
        // If value > 1, assume it's 0-100 scale
        return value > 1 ? value / 100 : value;
      }
      return null;
    } catch (error) {
      console.error(`Error getting current market price for ${marketId}:`, error);
      return null;
    }
  }
  
  /**
   * Get Polymarket price at or before a specific timestamp.
   * 
   * Path: polymarketMarkets/{region}/{marketId}/priceHistory
   * 
   * Price history is stored as:
   * {
   *   "1234567890000": { timestamp: 1234567890000, price: 0.55 },
   *   "1234567900000": { timestamp: 1234567900000, price: 0.58 },
   *   ...
   * }
   * 
   * We find the closest entry at or before the target timestamp.
   */
  async getMarketPriceAt(marketId: string, timestamp: number): Promise<number | null> {
    try {
      // Query price history entries at or before target timestamp
      const snapshot = await this.marketRef(marketId)
        .child('priceHistory')
        .orderByKey()
        .endAt(String(timestamp))
        .limitToLast(1)
        .once('value');
      
      if (!snapshot.exists()) {
        // No historical data, try current price as fallback
        return this.getCurrentMarketPrice(marketId);
      }
      
      let price: number | null = null;
      snapshot.forEach((child) => {
        const entry = child.val() as PriceHistoryEntry;
        if (typeof entry?.price === 'number') {
          price = entry.price;
        }
        return false;
      });
      
      return price;
    } catch (error) {
      console.error(`Error getting market price at ${timestamp} for ${marketId}:`, error);
      return null;
    }
  }
  
  /**
   * Get last model-generated probability (0-1).
   * 
   * Path: polymarketMarkets/{region}/{marketId}/deepAssessment/probability
   * 
   * CRITICAL: deepAssessment.probability is stored as 0-100 in the DB.
   * We normalize to 0-1 for consistent trigger calculations.
   */
  async getLastModelProbability(marketId: string): Promise<number | null> {
    try {
      const snapshot = await this.marketRef(marketId)
        .child('deepAssessment/probability')
        .once('value');
      
      const value = snapshot.val();
      if (typeof value === 'number') {
        // Normalize to 0-1 scale
        // deepAssessment.probability is stored as 0-100
        return value > 1 ? value / 100 : value;
      }
      return null;
    } catch (error) {
      console.error(`Error getting last model probability for ${marketId}:`, error);
      return null;
    }
  }
  
  /**
   * Check if market is still open for trading.
   * 
   * A market is open if:
   * - It has no resolution record, OR
   * - resolution.resolved === false
   * 
   * Path: polymarketMarkets/{region}/{marketId}/resolution
   */
  async isMarketOpen(marketId: string): Promise<boolean> {
    try {
      const snapshot = await this.marketRef(marketId)
        .child('resolution')
        .once('value');
      
      if (!snapshot.exists()) {
        // No resolution record = market is open
        return true;
      }
      
      const resolution = snapshot.val();
      if (typeof resolution === 'object' && resolution !== null) {
        return resolution.resolved !== true;
      }
      
      return true;
    } catch (error) {
      console.error(`Error checking market status for ${marketId}:`, error);
      // Default to open on error (safer for triggering assessments)
      return true;
    }
  }
}

// ============================================================
// MULTI-REGION PROVIDER
// ============================================================

/**
 * A provider that can handle multiple regions.
 * Useful when you don't know the region upfront.
 */
export class MultiRegionMarketDataProvider implements MarketDataProvider {
  private db: Database;
  private providers: Map<string, FirebaseMarketDataProvider> = new Map();
  private marketRegionCache: Map<string, string> = new Map();
  
  constructor(db: Database) {
    this.db = db;
  }
  
  /**
   * Get or create a provider for a specific region.
   */
  private getRegionProvider(region: string): FirebaseMarketDataProvider {
    if (!this.providers.has(region)) {
      this.providers.set(region, new FirebaseMarketDataProvider(this.db, region));
    }
    return this.providers.get(region)!;
  }
  
  /**
   * Find the region for a market by checking all known regions.
   */
  private async findMarketRegion(marketId: string): Promise<string | null> {
    // Check cache first
    if (this.marketRegionCache.has(marketId)) {
      return this.marketRegionCache.get(marketId)!;
    }
    
    // Known regions to check
    const regions = ['ukraine', 'taiwan', 'middle-east', 'global', 'us'];
    
    for (const region of regions) {
      const snapshot = await this.db
        .ref(`polymarketMarkets/${region}/${marketId}`)
        .once('value');
      
      if (snapshot.exists()) {
        this.marketRegionCache.set(marketId, region);
        return region;
      }
    }
    
    return null;
  }
  
  async getLastAssessmentTimestamp(marketId: string): Promise<number | null> {
    const region = await this.findMarketRegion(marketId);
    if (!region) return null;
    return this.getRegionProvider(region).getLastAssessmentTimestamp(marketId);
  }
  
  async countNewRecords(marketId: string, sinceTimestamp: number): Promise<number> {
    const region = await this.findMarketRegion(marketId);
    if (!region) return 0;
    return this.getRegionProvider(region).countNewRecords(marketId, sinceTimestamp);
  }
  
  async getCurrentMarketPrice(marketId: string): Promise<number | null> {
    const region = await this.findMarketRegion(marketId);
    if (!region) return null;
    return this.getRegionProvider(region).getCurrentMarketPrice(marketId);
  }
  
  async getMarketPriceAt(marketId: string, timestamp: number): Promise<number | null> {
    const region = await this.findMarketRegion(marketId);
    if (!region) return null;
    return this.getRegionProvider(region).getMarketPriceAt(marketId, timestamp);
  }
  
  async getLastModelProbability(marketId: string): Promise<number | null> {
    const region = await this.findMarketRegion(marketId);
    if (!region) return null;
    return this.getRegionProvider(region).getLastModelProbability(marketId);
  }
  
  async isMarketOpen(marketId: string): Promise<boolean> {
    const region = await this.findMarketRegion(marketId);
    if (!region) return true; // Default to open if market not found
    return this.getRegionProvider(region).isMarketOpen(marketId);
  }
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Create a data provider for a specific region.
 */
export function createMarketDataProvider(
  db: Database,
  region: string
): MarketDataProvider {
  return new FirebaseMarketDataProvider(db, region);
}

/**
 * Create a multi-region data provider.
 */
export function createMultiRegionProvider(db: Database): MarketDataProvider {
  return new MultiRegionMarketDataProvider(db);
}