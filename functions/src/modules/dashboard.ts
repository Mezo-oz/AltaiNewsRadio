/**
 * Dashboard Module
 * 
 * Overview and monitoring endpoints.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { getDb, handleCors } from '../utils';
import { Region, REGIONS } from '../types';

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

/**
 * Get dashboard overview
 */
export const getDashboardOverview = onRequest(
  { cors: true, memory: '512MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const db = getDb();
      const now = Date.now();
      const oneDayAgo = now - 24 * 60 * 60 * 1000;

      // Get market counts
      const marketsSnap = await db.ref('polymarketMarkets').once('value');
      const marketsData = marketsSnap.val() || {};
      
      let totalMarkets = 0;
      let activeMarkets = 0;
      const marketsByRegion: Record<string, number> = {};

      for (const region of REGIONS) {
        const regionMarkets = marketsData[region] || {};
        const count = Object.keys(regionMarkets).length;
        marketsByRegion[region] = count;
        
        Object.values(regionMarkets).forEach((market: any) => {
          totalMarkets++;
          if (!market.resolved) activeMarkets++;
        });
      }

      // Get intel count (last 24h)
      const intelSnap = await db.ref('osint')
        .orderByChild('timestamp')
        .startAt(oneDayAgo)
        .once('value');
      const intelCount = intelSnap.numChildren();

      // Get alerts count
      const alertsSnap = await db.ref('alerts')
        .orderByChild('timestamp')
        .startAt(oneDayAgo)
        .once('value');
      const alertsCount = alertsSnap.numChildren();

      // Get ensemble predictions count
      const ensembleSnap = await db.ref('ensemble/predictions').once('value');
      let ensembleCount = 0;
      ensembleSnap.forEach(() => {
        ensembleCount++;
        return false;
      });

      res.json({
        markets: {
          total: totalMarkets,
          active: activeMarkets,
          byRegion: marketsByRegion
        },
        intel: {
          last24h: intelCount
        },
        alerts: {
          last24h: alertsCount
        },
        ensemble: {
          marketsTracked: ensembleCount
        },
        timestamp: now
      });
    } catch (error) {
      logger.error('getDashboardOverview error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Get intel feed
 */
export const getIntelFeed = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const region = req.query.region as string;

      const db = getDb();
      let query = db.ref('osint').orderByChild('timestamp').limitToLast(limit);

      const snap = await query.once('value');
      
      const intel: any[] = [];
      snap.forEach(child => {
        const item = child.val();
        if (!region || item.region === region) {
          intel.push({ id: child.key, ...item });
        }
        return false;
      });

      // Sort by timestamp descending
      intel.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      res.json({
        intel: intel.slice(0, limit),
        count: intel.length
      });
    } catch (error) {
      logger.error('getIntelFeed error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Get alerts
 */
export const getAlerts = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const unreadOnly = req.query.unreadOnly === 'true';

      const db = getDb();
      const snap = await db.ref('alerts')
        .orderByChild('timestamp')
        .limitToLast(limit)
        .once('value');

      const alerts: any[] = [];
      snap.forEach(child => {
        const alert = child.val();
        if (!unreadOnly || !alert.read) {
          alerts.push({ id: child.key, ...alert });
        }
        return false;
      });

      // Sort by timestamp descending
      alerts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      res.json({
        alerts,
        count: alerts.length
      });
    } catch (error) {
      logger.error('getAlerts error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Dismiss alerts
 */
export const dismissAlerts = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const { alertId, alertIds } = req.body;

      const db = getDb();
      const ids = alertIds || (alertId ? [alertId] : []);

      if (ids.length === 0) {
        res.status(400).json({ error: 'alertId or alertIds required' });
        return;
      }

      const updates: Record<string, any> = {};
      for (const id of ids) {
        updates[`alerts/${id}/dismissed`] = true;
        updates[`alerts/${id}/dismissedAt`] = Date.now();
      }

      await db.ref().update(updates);

      res.json({ success: true, dismissed: ids.length });
    } catch (error) {
      logger.error('dismissAlerts error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * Get source reliability rankings
 */
export const getSourceRankings = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const db = getDb();
      const snap = await db.ref('sourceReliability').once('value');
      const sources = snap.val() || {};

      const rankings = Object.entries(sources)
        .map(([source, data]: [string, any]) => ({
          source,
          reliability: data.reliability || 0.5,
          articleCount: data.articleCount || 0,
          accuracyScore: data.accuracyScore || 0.5,
          lastUpdated: data.lastUpdated
        }))
        .sort((a, b) => b.reliability - a.reliability);

      res.json({
        sources: rankings,
        count: rankings.length
      });
    } catch (error) {
      logger.error('getSourceRankings error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);
