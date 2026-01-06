/**
 * alerts.js - Alert System for AIE
 * 
 * Monitors for:
 * - High divergence between AIE and Polymarket
 * - Major intelligence events
 * - Source reliability changes
 * - Market resolutions
 * - System health issues
 */

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}

function getDb() {
  return admin.database();
}

function setCorsHeaders(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

// ============================================================
// ALERT CONFIGURATION
// ============================================================

const ALERT_CONFIG = {
  // Divergence thresholds
  divergence: {
    warning: 15,    // 15% difference triggers warning
    critical: 25,   // 25% difference triggers critical
    extreme: 40     // 40% difference triggers extreme
  },
  
  // Intel signal thresholds
  intel: {
    highSignal: 0.8,      // Signal strength for major intel
    multiSource: 3,       // Number of sources confirming = major
    rapidChange: 10       // % change in short period
  },
  
  // Reliability thresholds
  reliability: {
    majorDrop: 0.15,      // 15% drop in reliability
    majorRise: 0.15,      // 15% rise in reliability
    lowReliability: 0.4   // Source drops below this
  },
  
  // Rate limits (per hour)
  rateLimits: {
    divergence: 10,
    intel: 20,
    reliability: 5,
    resolution: 50
  }
};

const ALERT_TYPES = {
  DIVERGENCE_WARNING: 'divergence_warning',
  DIVERGENCE_CRITICAL: 'divergence_critical',
  DIVERGENCE_EXTREME: 'divergence_extreme',
  MAJOR_INTEL: 'major_intel',
  MULTI_SOURCE_CONFIRM: 'multi_source_confirm',
  RAPID_CHANGE: 'rapid_change',
  SOURCE_RELIABILITY_DROP: 'source_reliability_drop',
  SOURCE_RELIABILITY_RISE: 'source_reliability_rise',
  MARKET_RESOLVED: 'market_resolved',
  PREDICTION_CORRECT: 'prediction_correct',
  PREDICTION_WRONG: 'prediction_wrong',
  SYSTEM_ERROR: 'system_error',
  SCRAPER_FAILURE: 'scraper_failure'
};

const SEVERITY = {
  INFO: 'info',
  WARNING: 'warning',
  CRITICAL: 'critical',
  EXTREME: 'extreme'
};

// ============================================================
// ALERT CREATION
// ============================================================

/**
 * Create and store an alert
 */
async function createAlert(type, severity, data) {
  const db = getDb();
  
  const alert = {
    type,
    severity,
    timestamp: Date.now(),
    read: false,
    dismissed: false,
    ...data
  };
  
  // Check rate limits
  const rateLimitKey = type.split('_')[0]; // e.g., 'divergence' from 'divergence_warning'
  const isRateLimited = await checkRateLimit(rateLimitKey);
  
  if (isRateLimited) {
    logger.info(`Alert rate limited: ${type}`);
    return null;
  }
  
  // Store alert
  const alertRef = await db.ref('alerts/active').push(alert);
  alert.id = alertRef.key;
  
  // Also store in timeline for history
  await db.ref(`alerts/timeline/${Date.now()}`).set({
    id: alertRef.key,
    type,
    severity,
    summary: data.summary || data.title
  });
  
  // Update counters
  await db.ref('alerts/counts').transaction(counts => {
    counts = counts || { total: 0, unread: 0, bySeverity: {} };
    counts.total++;
    counts.unread++;
    counts.bySeverity[severity] = (counts.bySeverity[severity] || 0) + 1;
    return counts;
  });
  
  logger.info(`Alert created: ${type} (${severity})`, { alertId: alert.id });
  
  // Trigger webhooks if configured
  await triggerWebhooks(alert);
  
  return alert;
}

/**
 * Check rate limits for alert type
 */
async function checkRateLimit(category) {
  const db = getDb();
  const hourAgo = Date.now() - (60 * 60 * 1000);
  const limit = ALERT_CONFIG.rateLimits[category] || 10;
  
  const snap = await db.ref('alerts/timeline')
    .orderByKey()
    .startAt(hourAgo.toString())
    .once('value');
  
  const recentAlerts = snap.val() || {};
  const count = Object.values(recentAlerts)
    .filter(a => a.type?.startsWith(category))
    .length;
  
  return count >= limit;
}

/**
 * Trigger configured webhooks
 */
async function triggerWebhooks(alert) {
  const db = getDb();
  const snap = await db.ref('alerts/webhooks').once('value');
  const webhooks = snap.val() || {};
  
  for (const [id, webhook] of Object.entries(webhooks)) {
    if (!webhook.active) continue;
    if (webhook.severities && !webhook.severities.includes(alert.severity)) continue;
    if (webhook.types && !webhook.types.includes(alert.type)) continue;
    
    try {
      // Fire and forget - don't block on webhook response
      fetch(webhook.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alert,
          source: 'altai-intel-engine',
          timestamp: Date.now()
        })
      }).catch(e => logger.warn(`Webhook ${id} failed:`, e.message));
    } catch (e) {
      logger.warn(`Webhook ${id} error:`, e.message);
    }
  }
}

// ============================================================
// DIVERGENCE MONITORING
// ============================================================

/**
 * Check all markets for divergence alerts
 */
async function checkDivergenceAlerts() {
  const db = getDb();
  const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 'yemen', 'korea', 'venezuela'];
  
  const alerts = [];
  
  for (const region of regions) {
    const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = snap.val() || {};
    
    for (const [id, market] of Object.entries(markets)) {
      if (!market.outcomes || market.resolution) continue;
      
      const polyPrice = (market.outcomes[0]?.price || 0.5) * 100;
      const aiePrice = market.deepAssessment?.probability || 
                       market.assessment?.probability || 
                       market.assessment?.assessedProbability;
      
      if (!aiePrice) continue;
      
      const divergence = Math.abs(polyPrice - aiePrice);
      
      let alertType = null;
      let severity = null;
      
      if (divergence >= ALERT_CONFIG.divergence.extreme) {
        alertType = ALERT_TYPES.DIVERGENCE_EXTREME;
        severity = SEVERITY.EXTREME;
      } else if (divergence >= ALERT_CONFIG.divergence.critical) {
        alertType = ALERT_TYPES.DIVERGENCE_CRITICAL;
        severity = SEVERITY.CRITICAL;
      } else if (divergence >= ALERT_CONFIG.divergence.warning) {
        alertType = ALERT_TYPES.DIVERGENCE_WARNING;
        severity = SEVERITY.WARNING;
      }
      
      if (alertType) {
        // Check if we already have a recent alert for this market
        const existingSnap = await db.ref('alerts/active')
          .orderByChild('marketId')
          .equalTo(id)
          .limitToLast(1)
          .once('value');
        
        const existing = existingSnap.val();
        if (existing) {
          const lastAlert = Object.values(existing)[0];
          // Skip if alert within last 6 hours
          if (Date.now() - lastAlert.timestamp < 6 * 60 * 60 * 1000) {
            continue;
          }
        }
        
        const alert = await createAlert(alertType, severity, {
          marketId: id,
          region,
          question: market.question,
          polyPrice: Math.round(polyPrice),
          aiePrice: Math.round(aiePrice),
          divergence: Math.round(divergence),
          summary: `${Math.round(divergence)}% divergence on "${market.question?.substring(0, 50)}..."`,
          title: `${severity.toUpperCase()}: ${region} market divergence`,
          url: market.url || `https://polymarket.com/event/${market.slug}`
        });
        
        if (alert) alerts.push(alert);
      }
    }
  }
  
  return alerts;
}

// ============================================================
// INTEL MONITORING
// ============================================================

/**
 * Check for major intel events
 */
async function checkIntelAlerts(region) {
  const db = getDb();
  const alerts = [];
  
  // Get recent intel
  const hourAgo = Date.now() - (60 * 60 * 1000);
  const snap = await db.ref(`intel/raw/${region}`)
    .orderByChild('timestamp')
    .startAt(hourAgo)
    .once('value');
  
  const packets = snap.val() || {};
  const packetList = Object.entries(packets).map(([id, p]) => ({ id, ...p }));
  
  if (packetList.length === 0) return alerts;
  
  // Check for high signal strength
  const highSignalPackets = packetList.filter(
    p => Math.abs(p.signalStrength || 0) >= ALERT_CONFIG.intel.highSignal
  );
  
  for (const packet of highSignalPackets) {
    const alert = await createAlert(ALERT_TYPES.MAJOR_INTEL, SEVERITY.WARNING, {
      region,
      packetId: packet.id,
      source: packet.sourceName,
      summary: packet.summary?.substring(0, 200),
      signalStrength: packet.signalStrength,
      title: `Major intel from ${packet.sourceName}`
    });
    if (alert) alerts.push(alert);
  }
  
  // Check for multi-source confirmation
  const topicCounts = {};
  for (const packet of packetList) {
    const keywords = extractKeywords(packet.summary || '');
    for (const keyword of keywords) {
      topicCounts[keyword] = topicCounts[keyword] || [];
      topicCounts[keyword].push(packet.sourceName);
    }
  }
  
  for (const [topic, sources] of Object.entries(topicCounts)) {
    const uniqueSources = [...new Set(sources)];
    if (uniqueSources.length >= ALERT_CONFIG.intel.multiSource) {
      const alert = await createAlert(ALERT_TYPES.MULTI_SOURCE_CONFIRM, SEVERITY.INFO, {
        region,
        topic,
        sources: uniqueSources,
        count: uniqueSources.length,
        summary: `${uniqueSources.length} sources reporting on "${topic}"`,
        title: `Multi-source confirmation: ${topic}`
      });
      if (alert) alerts.push(alert);
    }
  }
  
  return alerts;
}

/**
 * Extract keywords from text for topic matching
 */
function extractKeywords(text) {
  const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'has', 'have', 'had', 'been', 'will', 'would', 'could', 'should', 'may', 'might', 'that', 'this', 'these', 'those', 'from', 'says', 'said']);
  
  return text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 4 && !stopWords.has(w))
    .slice(0, 10);
}

// ============================================================
// RESOLUTION ALERTS
// ============================================================

/**
 * Create alert for market resolution
 */
async function createResolutionAlert(marketId, region, market, outcome, wasCorrect, brierScore) {
  const severity = wasCorrect ? SEVERITY.INFO : SEVERITY.WARNING;
  const type = wasCorrect ? ALERT_TYPES.PREDICTION_CORRECT : ALERT_TYPES.PREDICTION_WRONG;
  
  return createAlert(type, severity, {
    marketId,
    region,
    question: market.question,
    outcome,
    wasCorrect,
    brierScore: brierScore?.toFixed(3),
    aiePrice: market.deepAssessment?.probability || market.assessment?.probability,
    summary: `${wasCorrect ? '✓' : '✗'} "${market.question?.substring(0, 50)}..." resolved ${outcome}`,
    title: `Market resolved: ${wasCorrect ? 'Correct' : 'Incorrect'} prediction`
  });
}

// ============================================================
// RELIABILITY ALERTS
// ============================================================

/**
 * Check for significant reliability changes
 */
async function checkReliabilityAlerts() {
  const db = getDb();
  const alerts = [];
  
  // Get source reliabilities
  const snap = await db.ref('system/reliability/sources').once('value');
  const sources = snap.val() || {};
  
  for (const [id, source] of Object.entries(sources)) {
    if (!source.history || source.history.length < 2) continue;
    
    const recent = source.history.slice(-5);
    const older = source.history.slice(-10, -5);
    
    if (older.length === 0) continue;
    
    const recentAccuracy = recent.filter(h => h.wasCorrect).length / recent.length;
    const olderAccuracy = older.filter(h => h.wasCorrect).length / older.length;
    
    const change = recentAccuracy - olderAccuracy;
    
    if (change <= -ALERT_CONFIG.reliability.majorDrop) {
      const alert = await createAlert(ALERT_TYPES.SOURCE_RELIABILITY_DROP, SEVERITY.WARNING, {
        sourceId: id,
        sourceName: source.sourceName,
        previousAccuracy: Math.round(olderAccuracy * 100),
        currentAccuracy: Math.round(recentAccuracy * 100),
        change: Math.round(change * 100),
        summary: `${source.sourceName} reliability dropped ${Math.abs(Math.round(change * 100))}%`,
        title: `Source reliability drop: ${source.sourceName}`
      });
      if (alert) alerts.push(alert);
    } else if (change >= ALERT_CONFIG.reliability.majorRise) {
      const alert = await createAlert(ALERT_TYPES.SOURCE_RELIABILITY_RISE, SEVERITY.INFO, {
        sourceId: id,
        sourceName: source.sourceName,
        previousAccuracy: Math.round(olderAccuracy * 100),
        currentAccuracy: Math.round(recentAccuracy * 100),
        change: Math.round(change * 100),
        summary: `${source.sourceName} reliability improved ${Math.round(change * 100)}%`,
        title: `Source reliability rise: ${source.sourceName}`
      });
      if (alert) alerts.push(alert);
    }
  }
  
  return alerts;
}

// ============================================================
// SCHEDULED MONITORING
// ============================================================

/**
 * Hourly alert check
 */
exports.checkAlertsHourly = onSchedule({
  schedule: "30 * * * *", // Every hour at :30
  timeZone: "UTC",
  memory: "512MiB",
  timeoutSeconds: 300
}, async (event) => {
  logger.info("Running hourly alert check");
  
  const results = {
    divergence: [],
    intel: [],
    reliability: []
  };
  
  try {
    // Check divergence
    results.divergence = await checkDivergenceAlerts();
    logger.info(`Divergence alerts: ${results.divergence.length}`);
    
    // Check intel for active regions
    const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china'];
    for (const region of regions) {
      const intelAlerts = await checkIntelAlerts(region);
      results.intel.push(...intelAlerts);
    }
    logger.info(`Intel alerts: ${results.intel.length}`);
    
  } catch (error) {
    logger.error("Alert check failed:", error);
    await createAlert(ALERT_TYPES.SYSTEM_ERROR, SEVERITY.CRITICAL, {
      error: error.message,
      context: 'hourly_alert_check',
      summary: `Alert system error: ${error.message}`,
      title: 'System error in alert check'
    });
  }
  
  logger.info(`Hourly check complete: ${results.divergence.length + results.intel.length} alerts`);
});

/**
 * Daily reliability check
 */
exports.checkAlertsDaily = onSchedule({
  schedule: "0 7 * * *", // 7 AM UTC daily
  timeZone: "UTC",
  memory: "256MiB",
  timeoutSeconds: 120
}, async (event) => {
  logger.info("Running daily reliability check");
  
  try {
    const alerts = await checkReliabilityAlerts();
    logger.info(`Reliability alerts: ${alerts.length}`);
  } catch (error) {
    logger.error("Daily alert check failed:", error);
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get active alerts
 */
exports.getAlerts = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { severity, type, limit = 50, unreadOnly } = req.query;
    const db = getDb();
    
    let query = db.ref('alerts/active').orderByChild('timestamp');
    
    const snap = await query.limitToLast(parseInt(limit)).once('value');
    let alerts = [];
    
    snap.forEach(child => {
      alerts.push({ id: child.key, ...child.val() });
    });
    
    // Reverse for newest first
    alerts.reverse();
    
    // Filter
    if (severity) {
      alerts = alerts.filter(a => a.severity === severity);
    }
    if (type) {
      alerts = alerts.filter(a => a.type === type);
    }
    if (unreadOnly === 'true') {
      alerts = alerts.filter(a => !a.read);
    }
    
    // Get counts
    const countsSnap = await db.ref('alerts/counts').once('value');
    const counts = countsSnap.val() || { total: 0, unread: 0 };
    
    return res.json({
      ok: true,
      alerts,
      counts
    });
    
  } catch (error) {
    logger.error("getAlerts error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Mark alerts as read
 */
exports.markAlertsRead = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { alertIds, all } = req.body;
    const db = getDb();
    
    if (all) {
      // Mark all as read
      const snap = await db.ref('alerts/active')
        .orderByChild('read')
        .equalTo(false)
        .once('value');
      
      const updates = {};
      snap.forEach(child => {
        updates[`alerts/active/${child.key}/read`] = true;
      });
      
      await db.ref().update(updates);
      await db.ref('alerts/counts/unread').set(0);
      
      return res.json({ ok: true, marked: Object.keys(updates).length });
    }
    
    if (!alertIds || !Array.isArray(alertIds)) {
      return res.status(400).json({ error: "alertIds array required" });
    }
    
    const updates = {};
    for (const id of alertIds) {
      updates[`alerts/active/${id}/read`] = true;
    }
    
    await db.ref().update(updates);
    
    // Update unread count
    await db.ref('alerts/counts/unread').transaction(count => {
      return Math.max(0, (count || 0) - alertIds.length);
    });
    
    return res.json({ ok: true, marked: alertIds.length });
    
  } catch (error) {
    logger.error("markAlertsRead error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Dismiss/delete alerts
 */
exports.dismissAlerts = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { alertIds, olderThan } = req.body;
    const db = getDb();
    
    if (olderThan) {
      // Delete alerts older than X days
      const cutoff = Date.now() - (parseInt(olderThan) * 24 * 60 * 60 * 1000);
      const snap = await db.ref('alerts/active')
        .orderByChild('timestamp')
        .endAt(cutoff)
        .once('value');
      
      const updates = {};
      snap.forEach(child => {
        updates[`alerts/active/${child.key}`] = null;
      });
      
      await db.ref().update(updates);
      return res.json({ ok: true, deleted: Object.keys(updates).length });
    }
    
    if (!alertIds || !Array.isArray(alertIds)) {
      return res.status(400).json({ error: "alertIds array or olderThan required" });
    }
    
    const updates = {};
    for (const id of alertIds) {
      updates[`alerts/active/${id}`] = null;
    }
    
    await db.ref().update(updates);
    return res.json({ ok: true, deleted: alertIds.length });
    
  } catch (error) {
    logger.error("dismissAlerts error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Configure webhook
 */
exports.configureWebhook = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { id, url, active, severities, types } = req.body;
    const db = getDb();
    
    if (!id || !url) {
      return res.status(400).json({ error: "id and url required" });
    }
    
    await db.ref(`alerts/webhooks/${id}`).set({
      url,
      active: active !== false,
      severities: severities || null,
      types: types || null,
      createdAt: Date.now()
    });
    
    return res.json({ ok: true, webhookId: id });
    
  } catch (error) {
    logger.error("configureWebhook error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Manual trigger for alert checks
 */
exports.checkAlertsNow = onRequest({
  timeoutSeconds: 120,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { type } = req.query;
    const results = {
      divergence: [],
      intel: [],
      reliability: []
    };
    
    if (!type || type === 'divergence') {
      results.divergence = await checkDivergenceAlerts();
    }
    
    if (!type || type === 'intel') {
      const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china'];
      for (const region of regions) {
        const alerts = await checkIntelAlerts(region);
        results.intel.push(...alerts);
      }
    }
    
    if (!type || type === 'reliability') {
      results.reliability = await checkReliabilityAlerts();
    }
    
    const total = results.divergence.length + results.intel.length + results.reliability.length;
    
    return res.json({
      ok: true,
      message: `Created ${total} alerts`,
      results: {
        divergence: results.divergence.length,
        intel: results.intel.length,
        reliability: results.reliability.length
      }
    });
    
  } catch (error) {
    logger.error("checkAlertsNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get alert statistics
 */
exports.getAlertStats = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const db = getDb();
    
    // Get counts
    const countsSnap = await db.ref('alerts/counts').once('value');
    const counts = countsSnap.val() || {};
    
    // Get recent timeline
    const dayAgo = Date.now() - (24 * 60 * 60 * 1000);
    const timelineSnap = await db.ref('alerts/timeline')
      .orderByKey()
      .startAt(dayAgo.toString())
      .once('value');
    
    const timeline = timelineSnap.val() || {};
    const last24h = Object.values(timeline);
    
    // Count by type
    const byType = {};
    for (const alert of last24h) {
      byType[alert.type] = (byType[alert.type] || 0) + 1;
    }
    
    // Get webhooks status
    const webhooksSnap = await db.ref('alerts/webhooks').once('value');
    const webhooks = webhooksSnap.val() || {};
    const activeWebhooks = Object.values(webhooks).filter(w => w.active).length;
    
    return res.json({
      ok: true,
      counts,
      last24h: {
        total: last24h.length,
        byType
      },
      webhooks: {
        total: Object.keys(webhooks).length,
        active: activeWebhooks
      }
    });
    
  } catch (error) {
    logger.error("getAlertStats error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  checkAlertsHourly: exports.checkAlertsHourly,
  checkAlertsDaily: exports.checkAlertsDaily,
  
  // HTTP
  getAlerts: exports.getAlerts,
  markAlertsRead: exports.markAlertsRead,
  dismissAlerts: exports.dismissAlerts,
  configureWebhook: exports.configureWebhook,
  checkAlertsNow: exports.checkAlertsNow,
  getAlertStats: exports.getAlertStats,
  
  // Functions for use by other modules
  createAlert,
  createResolutionAlert,
  ALERT_TYPES,
  SEVERITY,
  ALERT_CONFIG
};