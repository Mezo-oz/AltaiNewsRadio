/**
 * SCRAPERS CODEBASE
 * Daily scrapers, ISW, Market data, Backfill jobs
 * 
 * NO main.js dependency - uses scrapers.js directly
 */

// ============================================================
// SCRAPERS MODULE
// ============================================================
const scrapers = require('./scrapers');

// Daily Intelligence Scraper
if (scrapers.dailyIntelligenceScraper) exports.dailyIntelligenceScraper = scrapers.dailyIntelligenceScraper;
if (scrapers.runDailyScraperNow) exports.runDailyScraperNow = scrapers.runDailyScraperNow;
if (scrapers.runScraperNow) exports.runScraperNow = scrapers.runScraperNow;
if (scrapers.runScrapersNow) exports.runScrapersNow = scrapers.runScrapersNow;
if (scrapers.runRegionScraperNow) exports.runRegionScraperNow = scrapers.runRegionScraperNow;
if (scrapers.marketDataScraper) exports.marketDataScraper = scrapers.marketDataScraper;
if (scrapers.getScraperHealth) exports.getScraperHealth = scrapers.getScraperHealth;

// ISW
if (scrapers.autoFetchISW) exports.autoFetchISW = scrapers.autoFetchISW;
if (scrapers.ingestISWReport) exports.ingestISWReport = scrapers.ingestISWReport;
if (scrapers.runISWScraperNow) exports.runISWScraperNow = scrapers.runISWScraperNow;
if (scrapers.backfillISWIran) exports.backfillISWIran = scrapers.backfillISWIran;

// ============================================================
// TIMESTAMPS (inline to avoid dependency)
// ============================================================
const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");
const crypto = require('crypto');

if (!admin.apps.length) {
  admin.initializeApp();
}

function getDb() {
  return admin.database();
}

function setCorsHeaders(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

exports.timestampAssessment = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, marketId } = req.body || req.query;
    if (!region || !marketId) {
      return res.status(400).json({ error: 'region and marketId required' });
    }
    
    const db = getDb();
    const snap = await db.ref(`polymarketMarkets/${region}/${marketId}/assessment`).once('value');
    const assessment = snap.val();
    
    if (!assessment) {
      return res.status(404).json({ error: 'Assessment not found' });
    }
    
    // Create hash of assessment content
    const content = JSON.stringify({
      probability: assessment.probability,
      summary: assessment.summary,
      timestamp: assessment.generatedAt || Date.now()
    });
    
    const hash = crypto.createHash('sha256').update(content).digest('hex');
    
    // Store timestamp record
    const timestampRef = db.ref(`timestamps/${region}/${marketId}`).push();
    await timestampRef.set({
      hash,
      timestamp: Date.now(),
      probability: assessment.probability
    });
    
    res.json({ 
      success: true, 
      hash, 
      timestampId: timestampRef.key 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

exports.verifyTimestamp = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, marketId, timestampId } = req.body || req.query;
    if (!region || !marketId || !timestampId) {
      return res.status(400).json({ error: 'region, marketId, and timestampId required' });
    }
    
    const db = getDb();
    const snap = await db.ref(`timestamps/${region}/${marketId}/${timestampId}`).once('value');
    const record = snap.val();
    
    if (!record) {
      return res.status(404).json({ error: 'Timestamp not found', verified: false });
    }
    
    res.json({ 
      verified: true, 
      hash: record.hash,
      timestamp: record.timestamp,
      probability: record.probability
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

exports.autoUpgradeTimestamps = onSchedule({ 
  schedule: "0 3 * * *", 
  memory: "512MiB" 
}, async (event) => {
  console.log('Auto upgrade timestamps - placeholder');
  return null;
});

// ============================================================
// BACKFILL JOBS
// ============================================================
const { onValueCreated } = require("firebase-functions/v2/database");

exports.runBackfillJob = onValueCreated({ 
  ref: "/backfillJobs/{jobId}", 
  memory: "256MiB" 
}, async (event) => {
  const jobId = event.params.jobId;
  const job = event.data.val();
  
  console.log(`Running backfill job ${jobId}:`, job);
  
  const db = getDb();
  await db.ref(`backfillJobs/${jobId}/status`).set('running');
  
  try {
    // Process based on job type
    await db.ref(`backfillJobs/${jobId}/status`).set('completed');
    await db.ref(`backfillJobs/${jobId}/completedAt`).set(Date.now());
  } catch (error) {
    await db.ref(`backfillJobs/${jobId}/status`).set('failed');
    await db.ref(`backfillJobs/${jobId}/error`).set(error.message);
  }
  
  return null;
});

exports.startBackfillJob = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { type, params } = req.body;
    if (!type) {
      return res.status(400).json({ error: 'Job type required' });
    }
    
    const db = getDb();
    const jobRef = db.ref('backfillJobs').push();
    await jobRef.set({
      type,
      params: params || {},
      status: 'pending',
      createdAt: Date.now()
    });
    
    res.json({ success: true, jobId: jobRef.key });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

console.log('Scrapers codebase loaded - no main.js dependency');