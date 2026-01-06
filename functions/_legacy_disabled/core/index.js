/**
 * CORE CODEBASE
 * Health, Auth, Stripe, Polymarket, Resolutions, Media, Sitemaps, Diagnostics
 * 
 * NO main.js dependency - clean standalone
 */

// ============================================================
// HEALTH
// ============================================================
const health = require('./health');
exports.getSystemHealth = health.getSystemHealth;
exports.getPipelineAudit = health.getPipelineAudit;
exports.recordHeartbeat = health.recordHeartbeat;

// ============================================================
// STRIPE
// ============================================================
const stripe = require('./stripe');
exports.createCheckoutSession = stripe.createCheckoutSession;
exports.stripeWebhook = stripe.stripeWebhook;
exports.checkSubscription = stripe.checkSubscription;
exports.createPortalSession = stripe.createPortalSession;

// ============================================================
// ADMIN AUTH
// ============================================================
const adminAuth = require('./admin-auth');
exports.authGate = adminAuth.authGate;
exports.setAdmin = adminAuth.setAdmin;
exports.bootstrapAdmin = adminAuth.bootstrapAdmin;
exports.listAdmins = adminAuth.listAdmins;

// ============================================================
// SITEMAPS
// ============================================================
const sitemaps = require('./sitemaps');
exports.sitemapNews = sitemaps.sitemapNews;
exports.sitemapEvents = sitemaps.sitemapEvents;
exports.sitemapImages = sitemaps.sitemapImages;

// ============================================================
// RESOLUTIONS
// ============================================================
const resolutions = require('./resolutions');
exports.resolvePredictions = resolutions.resolvePredictions;
exports.checkMarketResolutions = resolutions.checkMarketResolutions;
exports.checkResolutionsNow = resolutions.checkResolutionsNow;
exports.getAccuracyStats = resolutions.getAccuracyStats;
if (resolutions.syncResolutionsNow) exports.syncResolutionsNow = resolutions.syncResolutionsNow;
if (resolutions.syncMarketResolutions) exports.syncMarketResolutions = resolutions.syncMarketResolutions;

// ============================================================
// POLYMARKET
// ============================================================
const polymarket = require('./polymarket');
exports.refreshPolymarketMarkets = polymarket.refreshPolymarketMarkets;
exports.refreshPolymarketMarkets_manual = polymarket.refreshPolymarketMarkets_manual;
exports.fixMarketStances = polymarket.fixMarketStances;
exports.importResolvedMarkets = polymarket.importResolvedMarkets;

// ============================================================
// MEDIA
// ============================================================
const media = require('./media');
exports.deleteMarkerMedia = media.deleteMarkerMedia;
exports.imageProxy = media.imageProxy;
exports.deepStateProxy = media.deepStateProxy;

// ============================================================
// DIAGNOSTICS
// ============================================================
const diagnostics = require('./diagnostics');
exports.getSourceMatrix = diagnostics.getSourceMatrix;
exports.diagAssessmentStatus = diagnostics.diagAssessmentStatus;
exports.diagnoseIntelData = diagnostics.diagnoseIntelData;
exports.getCalibrationStats = diagnostics.getCalibrationStats;
exports.backfillCalibration = diagnostics.backfillCalibration;

// ============================================================
// DIVERGENCE
// ============================================================
const divergence = require('./divergence');
exports.getDivergenceAlerts = divergence.getDivergenceAlerts;
exports.reviewHighDivergence = divergence.reviewHighDivergence;

// ============================================================
// DASHBOARD (inline - no main.js)
// ============================================================
const { onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

// Initialize if needed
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

exports.getDashboardOverview = onRequest({ cors: true, memory: "512MiB" }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const db = getDb();
    const [marketsSnap, intelSnap, alertsSnap] = await Promise.all([
      db.ref('polymarketMarkets').once('value'),
      db.ref('osint').orderByChild('timestamp').limitToLast(100).once('value'),
      db.ref('alerts').orderByChild('timestamp').limitToLast(20).once('value')
    ]);
    
    let totalMarkets = 0;
    const markets = marketsSnap.val() || {};
    Object.values(markets).forEach(region => {
      if (typeof region === 'object') {
        totalMarkets += Object.keys(region).length;
      }
    });
    
    const intelCount = intelSnap.numChildren();
    const alertCount = alertsSnap.numChildren();
    
    res.json({
      markets: { total: totalMarkets },
      intel: { recent: intelCount },
      alerts: { active: alertCount },
      timestamp: Date.now()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

exports.listMarketsForRegion = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const region = req.query.region || req.body?.region;
    if (!region) return res.status(400).json({ error: 'Region required' });
    
    const db = getDb();
    const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = snap.val() || {};
    
    res.json({ region, markets: Object.values(markets), count: Object.keys(markets).length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

exports.getMarketDetail = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const region = req.query.region || req.body?.region;
    const marketId = req.query.marketId || req.body?.marketId;
    if (!region || !marketId) return res.status(400).json({ error: 'Region and marketId required' });
    
    const db = getDb();
    const snap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = snap.val();
    
    if (!market) return res.status(404).json({ error: 'Market not found' });
    res.json(market);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

exports.getIntelFeed = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const limit = parseInt(req.query.limit) || 50;
    const region = req.query.region;
    
    const db = getDb();
    let query = db.ref('osint').orderByChild('timestamp').limitToLast(limit);
    const snap = await query.once('value');
    
    let intel = [];
    snap.forEach(child => {
      const item = child.val();
      if (!region || item.region === region) {
        intel.push({ id: child.key, ...item });
      }
    });
    
    intel.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    res.json({ intel, count: intel.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

exports.getMarketsWithDivergence = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const threshold = parseFloat(req.query.threshold) || 0.1;
    const db = getDb();
    const snap = await db.ref('polymarketMarkets').once('value');
    const allMarkets = snap.val() || {};
    
    const divergentMarkets = [];
    
    Object.entries(allMarkets).forEach(([region, markets]) => {
      if (typeof markets !== 'object') return;
      Object.entries(markets).forEach(([id, market]) => {
        if (market.assessment && market.probability) {
          const divergence = Math.abs((market.assessment.probability / 100) - market.probability);
          if (divergence >= threshold) {
            divergentMarkets.push({
              id,
              region,
              question: market.question,
              polymarket: market.probability,
              aie: market.assessment.probability,
              divergence
            });
          }
        }
      });
    });
    
    divergentMarkets.sort((a, b) => b.divergence - a.divergence);
    res.json({ markets: divergentMarkets, count: divergentMarkets.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

console.log('Core codebase loaded - no main.js dependency');