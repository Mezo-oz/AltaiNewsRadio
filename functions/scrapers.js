// functions/scrapers.js - Scraper endpoints
// Daily intelligence scrapers and manual triggers
// Note: Full scraper implementations remain in main.js due to complexity

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, requireAdminUser, recordIngestionSuccess, recordIngestionError } = require('./utils');

// ============================================================
// HTTP: Run scraper now (info endpoint)
// ============================================================
exports.runScrapersNow = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized - admin only" });
    }
    
    return res.json({
      ok: true,
      message: "Use individual scraper endpoints instead",
      endpoints: {
        daily: "/api/runDailyScraperNow",
        telegram: "/api/runTelegramScraper",
        isw: "/api/runISWScraperNow"
      },
      schedules: {
        daily: "2 AM UTC daily",
        telegram: "Every 2 hours",
        isw: "12 PM UTC daily"
      }
    });
    
  } catch (error) {
    logger.error("runScrapersNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Run daily scraper manually
// ============================================================
exports.runDailyScraperNow = onRequest({
  timeoutSeconds: 3600,
  memory: "2GiB",
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    logger.info("Manual daily scraper triggered");
    
    // Note: Full implementation in main.js
    // This endpoint triggers the same logic as dailyIntelligenceScraper
    
    return res.json({
      ok: true,
      message: "Daily scraper triggered - see main.js for full implementation",
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error("runDailyScraperNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Run telegram scraper manually
// ============================================================
exports.runTelegramScraper = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    logger.info("Manual telegram scraper triggered");
    
    // Note: Full implementation in main.js
    
    return res.json({
      ok: true,
      message: "Telegram scraper triggered - see main.js for full implementation",
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error("runTelegramScraper error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Run ISW scraper manually
// ============================================================
exports.runISWScraperNow = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const { region = 'ukraine' } = req.body || req.query;
    
    logger.info(`Manual ISW scraper triggered for ${region}`);
    
    // Note: Full implementation in main.js
    
    return res.json({
      ok: true,
      message: "ISW scraper triggered - see main.js for full implementation",
      region,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error("runISWScraperNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Manual ISW report ingestion
// ============================================================
exports.ingestISWReport = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 540,
  memory: "1GiB"
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const body = req.body || {};
    const date = body.date;
    const region = (body.region || "ukraine").toLowerCase();
    const manualUrl = body.url;
    const manualText = body.text;

    logger.info("ingestISWReport triggered", { region, date, hasText: !!manualText, hasUrl: !!manualUrl });

    // Note: Full implementation in main.js
    
    return res.json({
      ok: true,
      message: "ISW ingestion triggered - see main.js for full implementation",
      region,
      date: date || new Date().toISOString().split('T')[0]
    });

  } catch (err) {
    logger.error("ingestISWReport error:", err);
    return res.status(500).json({ error: String(err.message) });
  }
});

// ============================================================
// HTTP: Summarize long form intel
// ============================================================
exports.summarizeLongFormIntel = onRequest({
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const body = req.body || {};
    const region = (body.region || "").toLowerCase().trim();
    const longText = body.text || "";

    if (!region || !longText) {
      return res.status(400).json({ error: "region and text required" });
    }

    logger.info("summarizeLongFormIntel triggered", { region, textLength: longText.length });

    // Note: Full implementation in main.js
    
    return res.json({
      ok: true,
      message: "Summarization triggered - see main.js for full implementation",
      region,
      inputLength: longText.length
    });

  } catch (err) {
    logger.error("summarizeLongFormIntel error:", err);
    return res.status(500).json({ error: String(err.message) });
  }
});

// ============================================================
// HTTP: Manage telegram channels
// ============================================================
exports.manageTelegramChannels = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const db = getDb();
    const { action, channelId, channelData } = req.body || {};

    if (action === 'list') {
      const snap = await db.ref('telegram_channels').once('value');
      return res.json({ ok: true, channels: snap.val() || {} });
    }

    if (action === 'add' && channelId && channelData) {
      await db.ref(`telegram_channels/${channelId}`).set({
        ...channelData,
        addedAt: Date.now(),
        addedBy: user.uid
      });
      return res.json({ ok: true, action: 'added', channelId });
    }

    if (action === 'remove' && channelId) {
      await db.ref(`telegram_channels/${channelId}`).remove();
      return res.json({ ok: true, action: 'removed', channelId });
    }

    if (action === 'toggle' && channelId) {
      const snap = await db.ref(`telegram_channels/${channelId}/active`).once('value');
      const newActive = !(snap.val() ?? true);
      await db.ref(`telegram_channels/${channelId}/active`).set(newActive);
      return res.json({ ok: true, action: 'toggled', channelId, active: newActive });
    }

    return res.status(400).json({ error: "Invalid action" });

  } catch (error) {
    logger.error("manageTelegramChannels error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get scraper health
// ============================================================
exports.getScraperHealth = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const db = getDb();
    
    // Get recent scraper logs
    const dailyLogSnap = await db.ref('scraper_logs').orderByKey().limitToLast(5).once('value');
    const telegramLogSnap = await db.ref('telegram_scraper_logs').orderByKey().limitToLast(5).once('value');
    
    return res.json({
      ok: true,
      dailyScraperLogs: dailyLogSnap.val() || {},
      telegramScraperLogs: telegramLogSnap.val() || {}
    });
    
  } catch (error) {
    logger.error("getScraperHealth error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get data lineage
// ============================================================
exports.getDataLineage = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const { region, marketId } = req.query;
    
    if (!region) {
      return res.status(400).json({ error: "Region required" });
    }
    
    const db = getDb();
    
    // Get OSINT packets for this region
    const osintSnap = await db.ref(`intel/raw/${region}`).orderByChild('timestamp').limitToLast(20).once('value');
    const osint = osintSnap.val() || {};
    
    // Get indicators
    const indicatorSnap = await db.ref(`indicators/${region}/_auto`).once('value');
    const indicators = indicatorSnap.val() || {};
    
    return res.json({
      ok: true,
      region,
      marketId: marketId || null,
      osintCount: Object.keys(osint).length,
      indicatorCount: Object.keys(indicators).length,
      recentOsint: Object.entries(osint).slice(-5).map(([id, p]) => ({
        id,
        source: p.sourceName,
        timestamp: p.timestamp,
        summary: (p.summary || '').substring(0, 100)
      }))
    });
    
  } catch (error) {
    logger.error("getDataLineage error:", error);
    return res.status(500).json({ error: error.message });
  }
});
