/**
 * MAIN INDEX.JS - Re-exports all functions from modules
 * 
 * This modular structure keeps each file under 400 lines for better
 * maintainability and prevents deployment memory issues.
 * 
 * MODULES:
 * - utils.js: Shared utilities, CORS, admin helpers
 * - health.js: System health, heartbeats, pipeline inspector
 * - stripe.js: Payment and subscription functions
 * - admin-auth.js: Admin management and authentication
 * - sitemaps.js: SEO sitemap generation
 * - main.js: Remaining functions (to be split further)
 */

// ============================================================
// HEALTH MODULE (standalone - small memory footprint)
// ============================================================
const health = require('./health');
exports.getSystemHealth = health.getSystemHealth;
exports.getPipelineAudit = health.getPipelineAudit;
exports.recordHeartbeat = health.recordHeartbeat;

// ============================================================
// STRIPE MODULE (payment functions)
// ============================================================
const stripe = require('./stripe');
exports.createCheckoutSession = stripe.createCheckoutSession;
exports.stripeWebhook = stripe.stripeWebhook;
exports.checkSubscription = stripe.checkSubscription;
exports.createPortalSession = stripe.createPortalSession;

// ============================================================
// ADMIN/AUTH MODULE (admin management)
// ============================================================
const adminAuth = require('./admin-auth');
exports.authGate = adminAuth.authGate;
exports.setAdmin = adminAuth.setAdmin;
exports.bootstrapAdmin = adminAuth.bootstrapAdmin;
exports.listAdmins = adminAuth.listAdmins;

// ============================================================
// SITEMAPS MODULE (SEO)
// ============================================================
const sitemaps = require('./sitemaps');
exports.sitemapNews = sitemaps.sitemapNews;
exports.sitemapEvents = sitemaps.sitemapEvents;
exports.sitemapImages = sitemaps.sitemapImages;

// ============================================================
// RESOLUTIONS MODULE (accuracy tracking)
// ============================================================
const resolutions = require('./resolutions');
exports.resolvePredictions = resolutions.resolvePredictions;
exports.checkMarketResolutions = resolutions.checkMarketResolutions;
exports.checkResolutionsNow = resolutions.checkResolutionsNow;
exports.getAccuracyStats = resolutions.getAccuracyStats;

// ============================================================
// POLYMARKET MODULE (market data)
// ============================================================
const polymarket = require('./polymarket');
exports.refreshPolymarketMarkets = polymarket.refreshPolymarketMarkets;
exports.refreshPolymarketMarkets_manual = polymarket.refreshPolymarketMarkets_manual;
exports.fixMarketStances = polymarket.fixMarketStances;
exports.importResolvedMarkets = polymarket.importResolvedMarkets;

// ============================================================
// DIVERGENCE MODULE (AIE vs market comparison)
// ============================================================
const divergence = require('./divergence');
exports.getDivergenceAlerts = divergence.getDivergenceAlerts;
exports.reviewHighDivergence = divergence.reviewHighDivergence;

// ============================================================
// DIAGNOSTICS MODULE (admin tools)
// ============================================================
const diagnostics = require('./diagnostics');
exports.getSourceMatrix = diagnostics.getSourceMatrix;
exports.diagAssessmentStatus = diagnostics.diagAssessmentStatus;
exports.diagnoseIntelData = diagnostics.diagnoseIntelData;
exports.getCalibrationStats = diagnostics.getCalibrationStats;
exports.backfillCalibration = diagnostics.backfillCalibration;

// ============================================================
// MEDIA MODULE (images, proxies)
// ============================================================
const media = require('./media');
exports.deleteMarkerMedia = media.deleteMarkerMedia;
exports.imageProxy = media.imageProxy;
exports.deepStateProxy = media.deepStateProxy;

// ============================================================
// INDICATORS MODULE (OSINT indicator extraction)
// ============================================================
const indicators = require('./indicators');
exports.extractIndicatorsNow = indicators.extractIndicatorsNow;

// ============================================================
// OSINT MODULE (marker/packet processing)
// ============================================================
const osint = require('./osint');
exports.markerToOsint = osint.markerToOsint;
exports.uploadIntelPacket = osint.uploadIntelPacket;

// ============================================================
// INTEL MODULE (intel generation)
// ============================================================
const intel = require('./intel');
exports.generateRegionIntel = intel.generateRegionIntel;
exports.generateMarketIntel = intel.generateMarketIntel;
exports.backfillAllIntel = intel.backfillAllIntel;
exports.startBackfillJob = intel.startBackfillJob;
exports.generateGlobalIntel = intel.generateGlobalIntel;
exports.generateAllIntel = intel.generateAllIntel;

// ============================================================
// ASSESSMENTS MODULE (deep/extended assessments)
// ============================================================
const assessments = require('./assessments');
exports.deepAssessMarket = assessments.deepAssessMarket;
exports.getDeepAssessment = assessments.getDeepAssessment;
exports.autoGenerateDeepAssessments = assessments.autoGenerateDeepAssessments;
exports.runDeepAssessmentsNow = assessments.runDeepAssessmentsNow;
exports.generateExtendedAssessment = assessments.generateExtendedAssessment;
exports.forceAssessAllMarkets = assessments.forceAssessAllMarkets;

// ============================================================
// SCRAPERS MODULE (data ingestion)
// ============================================================
const scrapers = require('./scrapers');
exports.runScrapersNow = scrapers.runScrapersNow;
exports.runDailyScraperNow = scrapers.runDailyScraperNow;
exports.runTelegramScraper = scrapers.runTelegramScraper;
exports.runISWScraperNow = scrapers.runISWScraperNow;
exports.ingestISWReport = scrapers.ingestISWReport;
exports.summarizeLongFormIntel = scrapers.summarizeLongFormIntel;
exports.manageTelegramChannels = scrapers.manageTelegramChannels;
exports.getScraperHealth = scrapers.getScraperHealth;
exports.getDataLineage = scrapers.getDataLineage;

// ============================================================
// RELIABILITY MODULE (learning subsystem)
// ============================================================
const reliability = require('./reliability');
exports.getReliabilityStats = reliability.getReliabilityStats;
exports.learnFromMarket = reliability.learnFromMarket;
exports.backfillLearning = reliability.backfillLearning;
exports.resetLearning = reliability.resetLearning;

// ============================================================
// MAIN MODULE (remaining functions - to be split further)
// ============================================================
// TODO: Split main.js into smaller modules:
// - scrapers-isw.js
// - scrapers-daily.js
// - scrapers-telegram.js
// - assessments-deep.js
// - assessments-editing.js
// - market-intel.js
// - divergence.js
// - resolutions.js
// - indicators.js
// - osint.js
// - polymarket.js

try {
  const main = require('./main');
  
  // Export all functions from main
  Object.keys(main).forEach(key => {
    // Skip if already exported from a module above
    if (exports[key]) {
      console.log(`Skipping ${key} - already exported from module`);
      return;
    }
    exports[key] = main[key];
  });
} catch (e) {
  console.log('Main module not found or error loading:', e.message);
  console.log('Only modular functions will be available');
}

// ============================================================
// TIMESTAMPS MODULE (blockchain verification)
// ============================================================
try {
  const functions = require("firebase-functions");
  const admin = require("firebase-admin");
  const timestamps = require('./timestamps.js');
  const timestampFunctions = timestamps.createTimestampFunctions(functions, admin);
  
  exports.timestampAssessment = timestampFunctions.timestampAssessment;
  exports.verifyTimestamp = timestampFunctions.verifyTimestamp;
  exports.upgradeTimestamps = timestampFunctions.upgradeTimestamps;
} catch (e) {
  console.log('Timestamps module not available:', e.message);
}
