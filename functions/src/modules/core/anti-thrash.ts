/**
 * ANTI-THRASH GUARDS
 * 
 * FIX #3: Debounce proposal emission and skip retries.
 * Prevents OSINT bursts from spiking costs.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import { getConfig } from '../core/config';

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

export interface ThrottleConfig {
  maxProposalsPerPacket: number;
  skipRetryDebounceMinutes: number;
  proposalEmissionDebounceSeconds: number;
}

const DEFAULT_THROTTLE: ThrottleConfig = {
  maxProposalsPerPacket: 3,
  skipRetryDebounceMinutes: 15,
  proposalEmissionDebounceSeconds: 5
};

async function getThrottleConfig(): Promise<ThrottleConfig> {
  try {
    const config = await getConfig();
    return {
      maxProposalsPerPacket: (config as any).maxProposalsPerPacket ?? DEFAULT_THROTTLE.maxProposalsPerPacket,
      skipRetryDebounceMinutes: (config as any).skipRetryDebounceMinutes ?? DEFAULT_THROTTLE.skipRetryDebounceMinutes,
      proposalEmissionDebounceSeconds: (config as any).proposalEmissionDebounceSeconds ?? DEFAULT_THROTTLE.proposalEmissionDebounceSeconds
    };
  } catch {
    return DEFAULT_THROTTLE;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL EMISSION CAP
// ═══════════════════════════════════════════════════════════════════════════════

interface PacketEmissionTracker {
  packetId: string;
  proposalCount: number;
  firstEmissionAt: string;
}

const packetEmissionCache = new Map<string, PacketEmissionTracker>();

/**
 * Check if we can emit another proposal for this packet.
 * Returns false if cap reached.
 */
export async function canEmitProposal(packetId: string): Promise<boolean> {
  const config = await getThrottleConfig();
  
  const tracker = packetEmissionCache.get(packetId);
  
  if (!tracker) {
    // First proposal for this packet
    packetEmissionCache.set(packetId, {
      packetId,
      proposalCount: 0,
      firstEmissionAt: new Date().toISOString()
    });
    return true;
  }
  
  if (tracker.proposalCount >= config.maxProposalsPerPacket) {
    logger.warn(`[AntiThrash] Proposal cap reached for packet ${packetId}: ${tracker.proposalCount}/${config.maxProposalsPerPacket}`);
    return false;
  }
  
  return true;
}

/**
 * Record that a proposal was emitted for this packet.
 */
export function recordProposalEmission(packetId: string): void {
  const tracker = packetEmissionCache.get(packetId);
  
  if (tracker) {
    tracker.proposalCount++;
  } else {
    packetEmissionCache.set(packetId, {
      packetId,
      proposalCount: 1,
      firstEmissionAt: new Date().toISOString()
    });
  }
  
  // Clean old entries (older than 1 hour)
  const oneHourAgo = Date.now() - (60 * 60 * 1000);
  for (const [id, t] of packetEmissionCache.entries()) {
    if (new Date(t.firstEmissionAt).getTime() < oneHourAgo) {
      packetEmissionCache.delete(id);
    }
  }
}

/**
 * Get emission stats for a packet.
 */
export function getPacketEmissionStats(packetId: string): { count: number; capped: boolean } {
  const tracker = packetEmissionCache.get(packetId);
  const count = tracker?.proposalCount ?? 0;
  return {
    count,
    capped: count >= DEFAULT_THROTTLE.maxProposalsPerPacket
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// SKIP RETRY DEBOUNCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if skip retry is allowed for this country.
 * Uses RTDB lock with TTL.
 */
export async function canTriggerSkipRetry(country: string): Promise<boolean> {
  const config = await getThrottleConfig();
  const db = getDb();
  const lockRef = db.ref(`skip_retry_locks/${country}`);
  
  try {
    const snap = await lockRef.once('value');
    
    if (snap.exists()) {
      const lastTrigger = snap.val().triggeredAt;
      const elapsed = Date.now() - new Date(lastTrigger).getTime();
      const debounceMs = config.skipRetryDebounceMinutes * 60 * 1000;
      
      if (elapsed < debounceMs) {
        const remainingMinutes = Math.ceil((debounceMs - elapsed) / 60000);
        logger.info(`[AntiThrash] Skip retry debounced for ${country}: ${remainingMinutes}m remaining`);
        return false;
      }
    }
    
    return true;
    
  } catch (error: any) {
    logger.error(`[AntiThrash] Lock check failed: ${error.message}`);
    return true; // Allow on error to avoid blocking
  }
}

/**
 * Record that skip retry was triggered for this country.
 */
export async function recordSkipRetryTrigger(country: string): Promise<void> {
  const db = getDb();
  
  try {
    await db.ref(`skip_retry_locks/${country}`).set({
      triggeredAt: new Date().toISOString(),
      country
    });
  } catch (error: any) {
    logger.error(`[AntiThrash] Lock write failed: ${error.message}`);
  }
}

/**
 * Clear skip retry lock (for testing or manual override).
 */
export async function clearSkipRetryLock(country: string): Promise<void> {
  const db = getDb();
  await db.ref(`skip_retry_locks/${country}`).remove();
}

// ═══════════════════════════════════════════════════════════════════════════════
// BURST DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

interface BurstWindow {
  country: string;
  packetCount: number;
  windowStart: number;
}

const burstWindows = new Map<string, BurstWindow>();
const burstWarningLog = new Map<string, number>();  // Last warning timestamp per country
const BURST_WINDOW_MS = 60 * 1000; // 1 minute
const BURST_THRESHOLD = 50; // packets per minute
const BURST_WARNING_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes between warnings

/**
 * Detect if we're in a burst for this country.
 * Warnings are rate-limited to prevent log/Slack spam.
 */
export function detectBurst(country: string): boolean {
  const now = Date.now();
  const window = burstWindows.get(country);
  
  if (!window || (now - window.windowStart) > BURST_WINDOW_MS) {
    // New window
    burstWindows.set(country, {
      country,
      packetCount: 1,
      windowStart: now
    });
    return false;
  }
  
  window.packetCount++;
  
  if (window.packetCount > BURST_THRESHOLD) {
    // Rate-limit warnings
    const lastWarning = burstWarningLog.get(country) || 0;
    if (now - lastWarning > BURST_WARNING_COOLDOWN_MS) {
      logger.warn(`[AntiThrash] Burst detected for ${country}: ${window.packetCount} packets/minute`);
      burstWarningLog.set(country, now);
    }
    return true;
  }
  
  return false;
}

/**
 * Get current burst stats.
 */
export function getBurstStats(): Array<{ country: string; rate: number }> {
  const now = Date.now();
  const stats: Array<{ country: string; rate: number }> = [];
  
  for (const [country, window] of burstWindows.entries()) {
    const elapsed = (now - window.windowStart) / 1000;
    const rate = elapsed > 0 ? (window.packetCount / elapsed) * 60 : 0;
    stats.push({ country, rate: Math.round(rate) });
  }
  
  return stats.sort((a, b) => b.rate - a.rate);
}
