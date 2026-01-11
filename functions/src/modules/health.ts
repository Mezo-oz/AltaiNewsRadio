/**
 * Health Module
 * 
 * System health monitoring and diagnostics.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { getDb, setCorsHeaders, handleCors } from '../utils';
import { SystemHealth, ScraperHealth, Region, REGIONS } from '../types';

/**
 * Get overall system health
 */
export const getSystemHealth = onRequest(
  { cors: true, memory: '512MiB', minInstances: 1 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const db = getDb();
      const now = Date.now();
      const oneDayAgo = now - 24 * 60 * 60 * 1000;

      // Get market count
      const marketsSnap = await db.ref('polymarketMarkets').once('value');
      const marketsData = marketsSnap.val() || {};
      let totalMarkets = 0;
      let activeMarkets = 0;

      Object.values(marketsData).forEach((region: any) => {
        if (typeof region === 'object') {
          Object.values(region).forEach((market: any) => {
            totalMarkets++;
            if (!market.resolved) activeMarkets++;
          });
        }
      });

      // Get intel count (last 24h)
      const intelSnap = await db.ref('osint')
        .orderByChild('timestamp')
        .startAt(oneDayAgo)
        .once('value');
      const intelCount = intelSnap.numChildren();

      // Get forecast count
      const forecastsSnap = await db.ref('ensemble/predictions').once('value');
      let totalForecasts = 0;
      let recentForecasts = 0;

      forecastsSnap.forEach(market => {
        market.forEach(prediction => {
          totalForecasts++;
          const timestamp = prediction.val()?.timestamp || 0;
          if (timestamp > oneDayAgo) recentForecasts++;
          return false;
        });
        return false;
      });

      // Determine overall health
      let overallHealth: 'healthy' | 'degraded' | 'critical' = 'healthy';
      let overallReason = 'All systems operational';

      if (recentForecasts === 0) {
        overallHealth = 'degraded';
        overallReason = 'No forecasts in last 24h';
      }

      if (intelCount < 10) {
        overallHealth = 'degraded';
        overallReason = 'Low intel ingestion';
      }

      if (activeMarkets === 0) {
        overallHealth = 'critical';
        overallReason = 'No active markets';
      }

      const health: SystemHealth = {
        overallHealth,
        overallReason,
        markets: {
          total: totalMarkets,
          active: activeMarkets
        },
        intel: {
          last24h: intelCount
        },
        forecasts: {
          total: totalForecasts,
          last24h: recentForecasts
        },
        scrapers: [],
        timestamp: now
      };

      res.json(health);
    } catch (error) {
      logger.error('getSystemHealth error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Get pipeline audit information
 */
export const getPipelineAudit = onRequest(
  { cors: true, memory: '512MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const db = getDb();
      const now = Date.now();

      // Get scraper logs
      const logsSnap = await db.ref('scraper_logs')
        .orderByKey()
        .limitToLast(7)
        .once('value');

      const scraperLogs: Record<string, any> = {};
      logsSnap.forEach(daySnap => {
        scraperLogs[daySnap.key!] = daySnap.val();
        return false;
      });

      // Get scheduled job status
      const jobsSnap = await db.ref('scheduled_jobs').once('value');
      const jobs = jobsSnap.val() || {};

      // Get ingestion metrics
      const metricsSnap = await db.ref('metrics/ingestion')
        .orderByChild('timestamp')
        .startAt(now - 24 * 60 * 60 * 1000)
        .once('value');

      const metrics: Record<string, any[]> = {};
      metricsSnap.forEach(sourceSnap => {
        const source = sourceSnap.key!;
        metrics[source] = [];
        sourceSnap.forEach(entry => {
          metrics[source].push(entry.val());
          return false;
        });
        return false;
      });

      res.json({
        scraperLogs,
        scheduledJobs: jobs,
        ingestionMetrics: metrics,
        generatedAt: now
      });
    } catch (error) {
      logger.error('getPipelineAudit error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Record heartbeat for monitoring
 */
export const recordHeartbeat = onRequest(
  { cors: true, memory: '128MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const { service, status } = req.body || {};
      
      if (!service) {
        res.status(400).json({ error: 'Service name required' });
        return;
      }

      const db = getDb();
      await db.ref(`heartbeats/${service}`).set({
        status: status || 'alive',
        timestamp: Date.now()
      });

      res.json({ success: true });
    } catch (error) {
      logger.error('recordHeartbeat error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);
