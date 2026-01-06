/**
 * RUNTIME CONFIG - TUNABLE CONSTANTS
 * 
 * All tunable constants in one place.
 * Supports Firebase Remote Config override.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';

// ═══════════════════════════════════════════════════════════════════════════════
// DEFAULT CONFIG
// ═══════════════════════════════════════════════════════════════════════════════

export interface AltaiConfig {
  // Evidence scoring
  evidenceMassNormalization: number;
  tierWeights: { tier1: number; tier2: number; tier3: number };
  recencyWeights: { veryFresh: number; fresh: number; recent: number; aging: number; stale: number };
  
  // Eligibility thresholds
  minEvidenceMassToAssess: number;
  minEvidenceMassForTriage: number;
  minSourceDiversity: number;
  maxDaysStale: number;
  minRecentPackets: number;
  recentWindowHours: number;
  
  // Fallback limits
  maxFallbackPerMarketPerWeek: number;
  minHoursBetweenAssessments: number;
  
  // Source attribution
  maxSourcesDisplayed: number;
  minSourcesDisplayed: number;
  
  // Cost estimates (USD)
  costDeepAssessment: number;
  costTriageAssessment: number;
  costFallbackAssessment: number;
  
  // Freshness SLO
  freshnessSLOWindowHours: number;
  
  // Alerting
  alertOnStaleCountries: boolean;
  alertOnAnomalies: boolean;
  slackWebhookUrl?: string;
}

export const DEFAULT_CONFIG: AltaiConfig = {
  // Evidence scoring
  evidenceMassNormalization: 5.0,
  tierWeights: { tier1: 1.0, tier2: 0.7, tier3: 0.4 },
  recencyWeights: { veryFresh: 1.0, fresh: 0.8, recent: 0.5, aging: 0.3, stale: 0.1 },
  
  // Eligibility thresholds
  minEvidenceMassToAssess: 0.25,
  minEvidenceMassForTriage: 0.10,
  minSourceDiversity: 0.2,
  maxDaysStale: 7,
  minRecentPackets: 2,
  recentWindowHours: 72,
  
  // Fallback limits
  maxFallbackPerMarketPerWeek: 1,
  minHoursBetweenAssessments: 6,
  
  // Source attribution
  maxSourcesDisplayed: 8,
  minSourcesDisplayed: 2,
  
  // Cost estimates
  costDeepAssessment: 0.08,
  costTriageAssessment: 0.02,
  costFallbackAssessment: 0.05,
  
  // Freshness SLO
  freshnessSLOWindowHours: 24,
  
  // Alerting
  alertOnStaleCountries: true,
  alertOnAnomalies: true,
  slackWebhookUrl: undefined
};

// ═══════════════════════════════════════════════════════════════════════════════
// RUNTIME CONFIG CACHE
// ═══════════════════════════════════════════════════════════════════════════════

let cachedConfig: AltaiConfig | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function getConfig(): Promise<AltaiConfig> {
  const now = Date.now();
  
  if (cachedConfig && (now - cacheTimestamp) < CACHE_TTL_MS) {
    return cachedConfig;
  }
  
  try {
    const db = getDb();
    const snapshot = await db.ref('config/runtime').once('value');
    
    if (snapshot.exists()) {
      const remoteConfig = snapshot.val();
      cachedConfig = { ...DEFAULT_CONFIG, ...remoteConfig };
    } else {
      cachedConfig = DEFAULT_CONFIG;
    }
    
    cacheTimestamp = now;
    return cachedConfig;
    
  } catch (error: any) {
    logger.warn(`[Config] Failed to load remote config: ${error.message}`);
    return DEFAULT_CONFIG;
  }
}

export function getConfigSync(): AltaiConfig {
  return cachedConfig || DEFAULT_CONFIG;
}

export async function updateConfig(updates: Partial<AltaiConfig>): Promise<void> {
  try {
    const db = getDb();
    await db.ref('config/runtime').update({
      ...updates,
      updatedAt: new Date().toISOString()
    });
    
    cachedConfig = null; // Invalidate cache
    logger.info(`[Config] Updated: ${Object.keys(updates).join(', ')}`);
    
  } catch (error: any) {
    logger.error(`[Config] Update failed: ${error.message}`);
    throw error;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONVENIENCE GETTERS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getEvidenceMassNormalization(): Promise<number> {
  const config = await getConfig();
  return config.evidenceMassNormalization;
}

export async function getTierWeight(tier: 1 | 2 | 3): Promise<number> {
  const config = await getConfig();
  const key = `tier${tier}` as keyof typeof config.tierWeights;
  return config.tierWeights[key];
}

export async function getSlackWebhookUrl(): Promise<string | undefined> {
  const config = await getConfig();
  return config.slackWebhookUrl;
}
