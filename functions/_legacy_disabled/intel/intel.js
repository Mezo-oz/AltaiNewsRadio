// functions/intel.js - Intel generation endpoints
// HTTP endpoints for generating market, region, and global intel

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, requireAdminUser } = require('./utils');

const REGIONS = [
  "ukraine", "gaza", "israel", "china", "thailand_cambodia", "venezuela",
  "middle_east", "india_pakistan", "iran", "south_korea", "yemen", "syria",
  "turkey", "sudan", "myanmar", "mali"
];

// ============================================================
// HTTP: Generate region intel
// ============================================================
exports.generateRegionIntel = onRequest({
  cors: true,
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const regionId = (req.query.region || req.body?.region || "").toLowerCase();
    if (!regionId || !REGIONS.includes(regionId)) {
      return res.status(400).json({ error: "Invalid or missing region" });
    }

    // Note: runRegionIntel should be imported from main.js
    // For now, return placeholder
    logger.info(`generateRegionIntel called for ${regionId}`);
    
    return res.json({ 
      ok: true, 
      regionId, 
      message: "Region intel generation triggered - see main.js for full implementation"
    });
  } catch (err) {
    logger.error("generateRegionIntel error:", err);
    return res.status(500).json({ error: "generateRegionIntel failed" });
  }
});

// ============================================================
// HTTP: Generate market intel
// ============================================================
exports.generateMarketIntel = onRequest({
  cors: true,
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const regionId = (req.query.region || req.body?.region || "").toLowerCase();
    const marketSlug = req.query.market || req.body?.market;
    
    if (!regionId || !REGIONS.includes(regionId) || !marketSlug) {
      return res.status(400).json({ error: "Missing or invalid region/market" });
    }

    logger.info(`generateMarketIntel called for ${regionId}/${marketSlug}`);
    
    return res.json({ 
      ok: true, 
      regionId, 
      marketSlug,
      message: "Market intel generation triggered - see main.js for full implementation"
    });
  } catch (err) {
    logger.error("generateMarketIntel error:", err);
    return res.status(500).json({ error: "generateMarketIntel failed" });
  }
});

// ============================================================
// HTTP: Backfill all intel
// ============================================================
exports.backfillAllIntel = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 540,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const user = await requireAdminUser(req);
  if (!user) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    logger.info("backfillAllIntel: starting");
    
    // This is a placeholder - the full implementation needs the intel generation functions
    // from main.js which are complex and interdependent
    
    return res.json({
      ok: true,
      message: "Backfill triggered - see main.js for full implementation",
      regions: REGIONS
    });
  } catch (err) {
    logger.error("backfillAllIntel error:", err);
    return res.status(500).json({ error: "backfillAllIntel failed" });
  }
});

// ============================================================
// HTTP: Start backfill job
// ============================================================
exports.startBackfillJob = onRequest({
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const user = await requireAdminUser(req);
  if (!user) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const db = getDb();
    const jobId = `job_${Date.now()}`;
    
    await db.ref(`backfill_jobs/${jobId}`).set({
      status: "pending",
      createdAt: Date.now(),
      createdBy: user.uid
    });

    return res.json({
      ok: true,
      jobId,
      message: "Backfill job created"
    });
  } catch (err) {
    logger.error("startBackfillJob error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// ============================================================
// HTTP: Generate global intel
// ============================================================
exports.generateGlobalIntel = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 120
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

    logger.info("generateGlobalIntel called");
    
    return res.json({
      ok: true,
      message: "Global intel generation triggered - see main.js for full implementation"
    });
  } catch (err) {
    logger.error("generateGlobalIntel error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// ============================================================
// SCHEDULED: Generate all intel daily
// ============================================================
exports.generateAllIntel = onSchedule({
  schedule: "0 4 * * *", // 4 AM UTC daily
  timeZone: "UTC",
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 3600,
  memory: "1GiB"
}, async (event) => {
  logger.info("generateAllIntel scheduled job starting");
  
  // This is a placeholder - full implementation in main.js
  // Would iterate through regions and generate intel for each
  
  logger.info("generateAllIntel scheduled job complete");
});

module.exports.REGIONS = REGIONS;
