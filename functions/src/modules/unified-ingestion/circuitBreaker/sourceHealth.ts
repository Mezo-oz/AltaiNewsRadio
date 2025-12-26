import { logger, getDb } from "../context";
import type { SourceHealth } from "../core/types";
import { alertIngestionFailure } from "../shared/logging";  // Fixed: was ../index (circular)
import { CIRCUIT_BREAKER_CONFIG } from "../core/constants";


/**
 * Get source health state from DB
 */
export async function getSourceHealth(domain: string): Promise<SourceHealth> {
  const db = getDb();
  const snap = await db.ref(`source_health/${domain.replace(/\./g, '_')}/state`).once('value');
  
  if (snap.exists()) {
    return snap.val();
  }
  
  return {
    domain,
    consecutiveFailures: 0,
    pausedUntil: null,
    lastSuccess: null,
    lastError: null,
    lastErrorTime: null,
    totalFailures24h: 0,
    totalSuccesses24h: 0,
  };
}

/**
 * Check if source is paused (circuit breaker open)
 */
export async function isSourcePaused(domain: string): Promise<{ paused: boolean; reason?: string; resumesAt?: number }> {
  const health = await getSourceHealth(domain);
  const now = Date.now();
  
  if (health.pausedUntil && health.pausedUntil > now) {
    return {
      paused: true,
      reason: `Paused after ${health.consecutiveFailures} consecutive failures: ${health.lastError}`,
      resumesAt: health.pausedUntil
    };
  }
  
  return { paused: false };
}

/**
 * Record source fetch success - resets circuit breaker
 */
export async function recordSourceSuccess(domain: string): Promise<void> {
  const db = getDb();
  const path = `source_health/${domain.replace(/\./g, '_')}/state`;
  
  await db.ref(path).update({
    consecutiveFailures: 0,
    pausedUntil: null,
    lastSuccess: Date.now(),
  });
  
  // Increment 24h success counter
  const today = new Date().toISOString().split('T')[0];
  await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/successes`)
    .transaction((current: number | null) => (current || 0) + 1);
}

/**
 * Record source fetch failure - may trip circuit breaker
 */
export async function recordSourceFailure(domain: string, error: string): Promise<{ tripped: boolean; pausedUntil?: number }> {
  const db = getDb();
  const path = `source_health/${domain.replace(/\./g, '_')}/state`;
  const health = await getSourceHealth(domain);
  
  const newFailures = health.consecutiveFailures + 1;
  const now = Date.now();
  
  const updates: Partial<SourceHealth> = {
    consecutiveFailures: newFailures,
    lastError: error,
    lastErrorTime: now,
  };
  
  // Trip circuit breaker if too many failures
  let tripped = false;
  let pausedUntil: number | undefined;
  
  if (newFailures >= CIRCUIT_BREAKER_CONFIG.maxConsecutiveFailures) {
    pausedUntil = now + CIRCUIT_BREAKER_CONFIG.pauseDurationMs;
    updates.pausedUntil = pausedUntil;
    tripped = true;
    
    logger.error(`[CircuitBreaker] TRIPPED for ${domain}: ${newFailures} consecutive failures. Paused until ${new Date(pausedUntil).toISOString()}`);
    
    // Alert on circuit breaker trip
    await alertIngestionFailure('circuit_breaker', 'source_paused', {
      domain,
      consecutiveFailures: newFailures,
      lastError: error,
      pausedUntil: new Date(pausedUntil).toISOString()
    });
  }
  
  await db.ref(path).update(updates);
  
  // Increment 24h failure counter
  const today = new Date().toISOString().split('T')[0];
  await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/failures`)
    .transaction((current: number | null) => (current || 0) + 1);
  
  return { tripped, pausedUntil };
}

/**
 * Record quarantine event for monitoring
 */
export async function recordQuarantine(domain: string, reason: string): Promise<void> {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];
  
  await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/quarantined`)
    .transaction((current: number | null) => (current || 0) + 1);
  
  logger.warn(`[Quarantine] Article from ${domain} quarantined: ${reason}`);
}