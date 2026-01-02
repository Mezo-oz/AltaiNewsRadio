/**
 * ValyuProvider - Tier C provider for optional context
 * NEVER used for quantitative or authoritative facts
 * @module narrative/multi-provider-retrieval/providers/valyu
 */

import { logger } from 'firebase-functions';
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
import { valyuApiKey, VALYU_ALLOWED_ARTIFACTS, VALYU_FORBIDDEN_ARTIFACTS, VALYU_RATE_LIMIT_HOURLY, VALYU_RATE_LIMIT_DAILY } from '../config';
import { getDb } from '../../../utils';
import { stripUndefinedDeep } from '../../rtdb-utils';

// ═══════════════════════════════════════════════════════════════════════════════
// RATE LIMITING (RTDB-backed for stateless functions)
// ═══════════════════════════════════════════════════════════════════════════════

function getHourlyKey(): string {
  const now = new Date();
  return now.toISOString().slice(0, 13); // YYYY-MM-DDTHH
}

function getDailyKey(): string {
  const now = new Date();
  return now.toISOString().slice(0, 10); // YYYY-MM-DD
}

async function checkValyuRateLimit(): Promise<{ allowed: boolean; reason?: string }> {
  try {
    const db = getDb();
    const hourlyKey = getHourlyKey();
    const dailyKey = getDailyKey();
    
    const hourlyRef = db.ref(`system/rate_limits/valyu/hourly/${hourlyKey}/count`);
    const hourlySnap = await hourlyRef.once('value');
    const hourlyCount = hourlySnap.val() || 0;
    
    if (hourlyCount >= VALYU_RATE_LIMIT_HOURLY) {
      return { allowed: false, reason: `hourly limit (${VALYU_RATE_LIMIT_HOURLY})` };
    }
    
    const dailyRef = db.ref(`system/rate_limits/valyu/daily/${dailyKey}/count`);
    const dailySnap = await dailyRef.once('value');
    const dailyCount = dailySnap.val() || 0;
    
    if (dailyCount >= VALYU_RATE_LIMIT_DAILY) {
      return { allowed: false, reason: `daily limit (${VALYU_RATE_LIMIT_DAILY})` };
    }
    
    await hourlyRef.transaction((current: number | null) => (current || 0) + 1);
    await dailyRef.transaction((current: number | null) => (current || 0) + 1);
    
    return { allowed: true };
  } catch (error) {
    logger.warn('[ValyuProvider] Rate limit check failed, allowing request:', error);
    return { allowed: true };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALYU ENABLED CHECK
// ═══════════════════════════════════════════════════════════════════════════════

export function isValyuEnabled(): boolean {
  try {
    const config = process.env.FIREBASE_CONFIG ? JSON.parse(process.env.FIREBASE_CONFIG) : {};
    if (config.valyu?.enabled === false || config.valyu?.enabled === 'false') {
      return false;
    }
  } catch { /* ignore */ }
  
  const envEnabled = process.env.VALYU_ENABLED;
  if (envEnabled === 'false' || envEnabled === '0') {
    return false;
  }
  
  try {
    const key = valyuApiKey.value();
    if (!key || key.trim() === '') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// USAGE LOGGING
// ═══════════════════════════════════════════════════════════════════════════════

export async function logValyuUsage(
  context: MarketContext,
  artifactType: string,
  success: boolean,
  durationMs: number
): Promise<void> {
  try {
    const db = getDb();
    const logId = `valyu_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    
    await db.ref(`narratives/valyu_usage/${logId}`).set(stripUndefinedDeep({
      timestamp: new Date().toISOString(),
      marketId: context.marketId,
      region: context.region,
      artifactType,
      success,
      durationMs,
      hourlyKey: getHourlyKey(),
      dailyKey: getDailyKey()
    }));
  } catch (error) {
    logger.warn('[ValyuProvider] Failed to log usage:', error);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER CLASS
// ═══════════════════════════════════════════════════════════════════════════════

export class ValyuProvider implements RetrievalProvider {
  name = 'ValyuProvider';
  tier: SourceTierType = 'C';
  supports: GlobalFullSetArtifactTypeEnum[] = VALYU_ALLOWED_ARTIFACTS;
  
  isAvailable(): boolean {
    return isValyuEnabled();
  }
  
  async retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult> {
    const startTime = Date.now();
    const artifactType = task.artifactType as GlobalFullSetArtifactTypeEnum;
    
    if (VALYU_FORBIDDEN_ARTIFACTS.includes(artifactType)) {
      return { success: false, error: `Valyu forbidden for ${artifactType}`, providerName: this.name, durationMs: Date.now() - startTime };
    }
    
    if (!this.isAvailable()) {
      return { success: false, error: 'Valyu disabled or not configured', providerName: this.name, durationMs: Date.now() - startTime };
    }
    
    const rateCheck = await checkValyuRateLimit();
    if (!rateCheck.allowed) {
      return { success: false, error: `Valyu rate limited: ${rateCheck.reason}`, providerName: this.name, durationMs: Date.now() - startTime };
    }
    
    // TODO: Implement actual Valyu API call
    const result: ProviderResult = { 
      success: false, 
      error: 'Valyu API not yet implemented', 
      providerName: this.name, 
      durationMs: Date.now() - startTime 
    };
    
    await logValyuUsage(context, artifactType, result.success, result.durationMs);
    
    return result;
  }
}
