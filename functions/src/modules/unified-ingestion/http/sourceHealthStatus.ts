import { onRequest } from "firebase-functions/v2/https";
import { logger, getDb, handleCors } from "../context";

import type { IngestionRun } from "../core/types";
import { SOURCE_REGISTRY } from "../sources/sourceRegistry";
import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";


/**
 * Source health status - shows circuit breaker state for all sources
 */
export const sourceHealthStatus = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const db = getDb();
    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];
    
    try {
      // Get all source health states
      const healthSnap = await db.ref('source_health').once('value');
      const healthData = healthSnap.val() || {};
      
      const sources: Record<string, any> = {};
      
      // Check each registered source
      for (const [domain, config] of Object.entries(SOURCE_REGISTRY)) {
        const domainKey = domain.replace(/\./g, '_');
        const health = healthData[domainKey]?.state || {};
        const dailyStats = healthData[domainKey]?.daily?.[today] || {};
        
        const isPaused = health.pausedUntil && health.pausedUntil > now;
        
        sources[domain] = {
          name: config.name,
          tier: config.reliabilityTier,
          type: config.sourceType,
          status: isPaused ? 'paused' : health.consecutiveFailures > 0 ? 'degraded' : 'healthy',
          consecutiveFailures: health.consecutiveFailures || 0,
          pausedUntil: isPaused ? new Date(health.pausedUntil).toISOString() : null,
          lastSuccess: health.lastSuccess ? new Date(health.lastSuccess).toISOString() : null,
          lastError: health.lastError || null,
          lastErrorTime: health.lastErrorTime ? new Date(health.lastErrorTime).toISOString() : null,
          today: {
            successes: dailyStats.successes || 0,
            failures: dailyStats.failures || 0,
            quarantined: dailyStats.quarantined || 0,
          }
        };
      }
      
      // Calculate summary
      const pausedSources = Object.values(sources).filter((s: any) => s.status === 'paused');
      const degradedSources = Object.values(sources).filter((s: any) => s.status === 'degraded');
      
      res.json({
        timestamp: now,
        summary: {
          totalSources: Object.keys(sources).length,
          healthy: Object.values(sources).filter((s: any) => s.status === 'healthy').length,
          degraded: degradedSources.length,
          paused: pausedSources.length,
        },
        pausedSources: pausedSources.map((s: any) => ({
          name: s.name,
          pausedUntil: s.pausedUntil,
          reason: s.lastError
        })),
        sources
      });
      
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
);