/**
 * MAIN INDEX.JS - Re-exports all functions from modules
 * 
 * This modular structure keeps each file under 800 lines for better
 * maintainability and prevents deployment memory issues.
 * 
 * ARCHITECTURE:
 * - Modules export specific functionality
 * - main.js contains remaining legacy functions (to be split further)
 * - index.js re-exports everything with module priority
 * 
 * Module priority: If a function exists in both a module AND main.js,
 * the module version wins (it's cleaner and has better patterns).
 */

const { logger } = require("firebase-functions");

// Track what we've exported to avoid duplicates
const _exported = new Set();

function safeExport(name, fn) {
  if (_exported.has(name)) {
    return false;
  }
  _exported.add(name);
  exports[name] = fn;
  return true;
}

// ============================================================
// HEALTH MODULE (standalone - small memory footprint)
// ============================================================
try {
  const health = require('./health');
  safeExport('getSystemHealth', health.getSystemHealth);
  safeExport('getPipelineAudit', health.getPipelineAudit);
  safeExport('recordHeartbeat', health.recordHeartbeat);
} catch (e) {
  console.warn('Health module not available:', e.message);
}

// ============================================================
// STRIPE MODULE (payment functions)
// ============================================================
try {
  const stripe = require('./stripe');
  safeExport('createCheckoutSession', stripe.createCheckoutSession);
  safeExport('stripeWebhook', stripe.stripeWebhook);
  safeExport('checkSubscription', stripe.checkSubscription);
  safeExport('createPortalSession', stripe.createPortalSession);
} catch (e) {
  console.warn('Stripe module not available:', e.message);
}

// ============================================================
// ADMIN/AUTH MODULE (admin management)
// ============================================================
try {
  const adminAuth = require('./admin-auth');
  safeExport('authGate', adminAuth.authGate);
  safeExport('setAdmin', adminAuth.setAdmin);
  safeExport('bootstrapAdmin', adminAuth.bootstrapAdmin);
  safeExport('listAdmins', adminAuth.listAdmins);
} catch (e) {
  console.warn('Admin-auth module not available:', e.message);
}

// ============================================================
// SITEMAPS MODULE (SEO)
// ============================================================
try {
  const sitemaps = require('./sitemaps');
  safeExport('sitemapNews', sitemaps.sitemapNews);
  safeExport('sitemapEvents', sitemaps.sitemapEvents);
  safeExport('sitemapImages', sitemaps.sitemapImages);
} catch (e) {
  console.warn('Sitemaps module not available:', e.message);
}

// ============================================================
// RESOLUTIONS MODULE (accuracy tracking)
// ============================================================
try {
  const resolutions = require('./resolutions');
  safeExport('resolvePredictions', resolutions.resolvePredictions);
  safeExport('checkMarketResolutions', resolutions.checkMarketResolutions);
  safeExport('checkResolutionsNow', resolutions.checkResolutionsNow);
  safeExport('getAccuracyStats', resolutions.getAccuracyStats);
} catch (e) {
  console.warn('Resolutions module not available:', e.message);
}

// ============================================================
// POLYMARKET MODULE (market data)
// ============================================================
try {
  const polymarket = require('./polymarket');
  safeExport('refreshPolymarketMarkets', polymarket.refreshPolymarketMarkets);
  safeExport('refreshPolymarketMarkets_manual', polymarket.refreshPolymarketMarkets_manual);
  safeExport('fixMarketStances', polymarket.fixMarketStances);
  safeExport('importResolvedMarkets', polymarket.importResolvedMarkets);
} catch (e) {
  console.warn('Polymarket module not available:', e.message);
}

// ============================================================
// DIVERGENCE MODULE (AIE vs market comparison)
// ============================================================
try {
  const divergence = require('./divergence');
  safeExport('getDivergenceAlerts', divergence.getDivergenceAlerts);
  safeExport('reviewHighDivergence', divergence.reviewHighDivergence);
} catch (e) {
  console.warn('Divergence module not available:', e.message);
}

// ============================================================
// DIAGNOSTICS MODULE (admin tools)
// ============================================================
try {
  const diagnostics = require('./diagnostics');
  safeExport('getSourceMatrix', diagnostics.getSourceMatrix);
  safeExport('diagAssessmentStatus', diagnostics.diagAssessmentStatus);
  safeExport('diagnoseIntelData', diagnostics.diagnoseIntelData);
  safeExport('getCalibrationStats', diagnostics.getCalibrationStats);
  safeExport('backfillCalibration', diagnostics.backfillCalibration);
} catch (e) {
  console.warn('Diagnostics module not available:', e.message);
}

// ============================================================
// MEDIA MODULE (images, proxies)
// ============================================================
try {
  const media = require('./media');
  safeExport('deleteMarkerMedia', media.deleteMarkerMedia);
  safeExport('imageProxy', media.imageProxy);
  safeExport('deepStateProxy', media.deepStateProxy);
} catch (e) {
  console.warn('Media module not available:', e.message);
}

// ============================================================
// INDICATORS MODULE (OSINT indicator extraction)
// ============================================================
try {
  const indicators = require('./indicators');
  safeExport('extractIndicatorsNow', indicators.extractIndicatorsNow);
} catch (e) {
  console.warn('Indicators module not available:', e.message);
}

// ============================================================
// OSINT MODULE (marker/packet processing)
// ============================================================
try {
  const osint = require('./osint');
  safeExport('markerToOsint', osint.markerToOsint);
  safeExport('uploadIntelPacket', osint.uploadIntelPacket);
} catch (e) {
  console.warn('OSINT module not available:', e.message);
}

// ============================================================
// INTEL MODULE (intel generation)
// ============================================================
try {
  const intel = require('./intel');
  safeExport('generateRegionIntel', intel.generateRegionIntel);
  safeExport('generateMarketIntel', intel.generateMarketIntel);
  safeExport('backfillAllIntel', intel.backfillAllIntel);
  safeExport('startBackfillJob', intel.startBackfillJob);
  safeExport('generateGlobalIntel', intel.generateGlobalIntel);
  safeExport('generateAllIntel', intel.generateAllIntel);
} catch (e) {
  console.warn('Intel module not available:', e.message);
}

// ============================================================
// ASSESSMENTS MODULE (deep/extended assessments)
// ============================================================
try {
  const assessments = require('./assessments');
  safeExport('deepAssessMarket', assessments.deepAssessMarket);
  safeExport('getDeepAssessment', assessments.getDeepAssessment);
  safeExport('autoGenerateDeepAssessments', assessments.autoGenerateDeepAssessments);
  safeExport('runDeepAssessmentsNow', assessments.runDeepAssessmentsNow);
  safeExport('generateExtendedAssessment', assessments.generateExtendedAssessment);
  safeExport('forceAssessAllMarkets', assessments.forceAssessAllMarkets);
} catch (e) {
  console.warn('Assessments module not available:', e.message);
}

// ============================================================
// SCRAPERS MODULE (data ingestion - stubs that defer to main.js)
// ============================================================
try {
  const scrapers = require('./scrapers');
  safeExport('runScrapersNow', scrapers.runScrapersNow);
  safeExport('runDailyScraperNow', scrapers.runDailyScraperNow);
  safeExport('runTelegramScraper', scrapers.runTelegramScraper);
  safeExport('runISWScraperNow', scrapers.runISWScraperNow);
  safeExport('ingestISWReport', scrapers.ingestISWReport);
  safeExport('summarizeLongFormIntel', scrapers.summarizeLongFormIntel);
  safeExport('manageTelegramChannels', scrapers.manageTelegramChannels);
  safeExport('getScraperHealth', scrapers.getScraperHealth);
  safeExport('getDataLineage', scrapers.getDataLineage);
} catch (e) {
  console.warn('Scrapers module not available:', e.message);
}

// ============================================================
// RELIABILITY MODULE (learning subsystem)
// ============================================================
try {
  const reliability = require('./reliability');
  safeExport('getReliabilityStats', reliability.getReliabilityStats);
  safeExport('learnFromMarket', reliability.learnFromMarket);
  safeExport('backfillLearning', reliability.backfillLearning);
  safeExport('resetLearning', reliability.resetLearning);
} catch (e) {
  console.warn('Reliability module not available:', e.message);
}

// ============================================================
// ASSISTANT MODULE (AI-powered admin copilot)
// ============================================================
try {
  const assistant = require('./assistant');
  safeExport('adminAssistant', assistant.adminAssistant);
  safeExport('getAssistantScopes', assistant.getAssistantScopes);
} catch (e) {
  console.warn('Assistant module not available:', e.message);
}

// ============================================================
// TIMESTAMPS MODULE (blockchain verification)
// ============================================================
try {
  const functions = require("firebase-functions");
  const admin = require("firebase-admin");
  const timestamps = require('./timestamps.js');
  const timestampFunctions = timestamps.createTimestampFunctions(functions, admin);
  
  safeExport('timestampAssessment', timestampFunctions.timestampAssessment);
  safeExport('verifyTimestamp', timestampFunctions.verifyTimestamp);
  safeExport('upgradeTimestamps', timestampFunctions.upgradeTimestamps);
} catch (e) {
  console.warn('Timestamps module not available:', e.message);
}

// ============================================================
// ALERTS MODULE (divergence/intel/reliability alerts)
// ============================================================
try {
  const alerts = require('./alerts');
  safeExport('checkAlertsHourly', alerts.checkAlertsHourly);
  safeExport('checkAlertsDaily', alerts.checkAlertsDaily);
  safeExport('getAlerts', alerts.getAlerts);
  safeExport('markAlertsRead', alerts.markAlertsRead);
  safeExport('dismissAlerts', alerts.dismissAlerts);
  safeExport('configureWebhook', alerts.configureWebhook);
  safeExport('checkAlertsNow', alerts.checkAlertsNow);
  safeExport('getAlertStats', alerts.getAlertStats);
} catch (e) {
  console.warn('Alerts module not available:', e.message);
}

// ============================================================
// DASHBOARD MODULE (web dashboard API)
// ============================================================
try {
  const dashboard = require('./dashboard');
  safeExport('getDashboardOverview', dashboard.getDashboardOverview);
  safeExport('getMarketsWithDivergence', dashboard.getMarketsWithDivergence);
  safeExport('getMarketDetail', dashboard.getMarketDetail);
  safeExport('getSourceRankings', dashboard.getSourceRankings);
  safeExport('getSourceDetail', dashboard.getSourceDetail);
  safeExport('getIntelFeed', dashboard.getIntelFeed);
  safeExport('getPerformanceMetrics', dashboard.getPerformanceMetrics);
  safeExport('getAIEvsPolymarket', dashboard.getAIEvsPolymarket);
  safeExport('getRegionDetail', dashboard.getRegionDetail);
} catch (e) {
  console.warn('Dashboard module not available:', e.message);
}

// ============================================================
// RSS FEEDS MODULE (news ingestion)
// ============================================================
try {
  const rssFeeds = require('./rss-feeds');
  safeExport('ingestRSSHourly', rssFeeds.ingestRSSHourly);
  safeExport('ingestRSSFull', rssFeeds.ingestRSSFull);
  safeExport('ingestRSSNow', rssFeeds.ingestRSSNow);
  safeExport('getRSSStatus', rssFeeds.getRSSStatus);
  safeExport('updateRSSFeed', rssFeeds.updateRSSFeed);
  safeExport('testRSSFeed', rssFeeds.testRSSFeed);
  safeExport('addRSSFeed', rssFeeds.addRSSFeed);
} catch (e) {
  console.warn('RSS Feeds module not available:', e.message);
}

// ============================================================
// TELEGRAM API MODULE (real API integration)
// ============================================================
try {
  const telegramApi = require('./telegram-api');
  safeExport('ingestTelegramHourly', telegramApi.ingestTelegramHourly);
  safeExport('ingestTelegramNow', telegramApi.ingestTelegramNow);
  safeExport('getTelegramMessages', telegramApi.getTelegramMessages);
  safeExport('getTelegramChannelInfo', telegramApi.getTelegramChannelInfo);
  safeExport('searchTelegramChannel', telegramApi.searchTelegramChannel);
  safeExport('getTelegramStatus', telegramApi.getTelegramStatus);
  safeExport('setupTelegramAuth', telegramApi.setupTelegramAuth);
} catch (e) {
  console.warn('Telegram API module not available:', e.message);
}

// ============================================================
// TELEGRAM SOURCES MODULE (channel management)
// ============================================================
try {
  const telegramSources = require('./telegram-sources');
  safeExport('getTelegramChannels', telegramSources.getTelegramChannels);
  safeExport('addTelegramChannel', telegramSources.addTelegramChannel);
  safeExport('updateTelegramChannel', telegramSources.updateTelegramChannel);
  safeExport('removeTelegramChannel', telegramSources.removeTelegramChannel);
  safeExport('getTelegramStats', telegramSources.getTelegramStats);
  safeExport('initializeTelegramChannels', telegramSources.initializeTelegramChannels);
} catch (e) {
  console.warn('Telegram Sources module not available:', e.message);
}

// ============================================================
// RESOLUTIONS SYNC MODULE (Polymarket resolution sync)
// ============================================================
try {
  const resolutionsSync = require('./resolutions');
  safeExport('syncResolutionsHourly', resolutionsSync.syncResolutionsHourly);
  safeExport('syncResolutionsNow', resolutionsSync.syncResolutionsNow);
  safeExport('getResolutionSyncStatus', resolutionsSync.getResolutionSyncStatus);
} catch (e) {
  console.warn('Resolutions sync already loaded or not available');
}

// ============================================================
// CALIBRATION MODULE (reliability curves & prediction tracking)
// ============================================================
try {
  const calibration = require('./calibration');
  safeExport('dailyCalibrationCheck', calibration.dailyCalibrationCheck);
  safeExport('getCalibrationReport', calibration.getCalibrationReport);
  safeExport('getCalibrationByRegion', calibration.getCalibrationByRegion);
  safeExport('getCalibrationDrift', calibration.getCalibrationDrift);
  safeExport('getReliabilityDiagram', calibration.getReliabilityDiagram);
  safeExport('recordCalibrationPrediction', calibration.recordCalibrationPrediction);
  safeExport('backfillCalibrationData', calibration.backfillCalibration);
} catch (e) {
  console.warn('Calibration module not available:', e.message);
}

// ============================================================
// CAUSALITY MODULE (cross-market dependencies)
// ============================================================
try {
  const causality = require('./causality');
  safeExport('checkCausalPropagation', causality.checkCausalPropagation);
  safeExport('getCausalGraph', causality.getCausalGraph);
  safeExport('findAffectedMarkets', causality.findAffectedMarkets);
  safeExport('applyCausalPropagation', causality.applyCausalPropagation);
  safeExport('findUpstreamCauses', causality.findUpstreamCauses);
  safeExport('findDownstreamEffects', causality.findDownstreamEffects);
  safeExport('getCausalChain', causality.getCausalChain);
  safeExport('addCausalEdge', causality.addCausalEdge);
  safeExport('getCausalEvents', causality.getCausalEvents);
} catch (e) {
  console.warn('Causality module not available:', e.message);
}

// ============================================================
// VELOCITY MODULE (temporal momentum & rate-of-change)
// ============================================================
try {
  const velocity = require('./velocity');
  safeExport('scanVelocityHourly', velocity.scanVelocityHourly);
  safeExport('scanIntelVelocityHourly', velocity.scanIntelVelocityHourly);
  safeExport('getMarketVelocity', velocity.getMarketVelocity);
  safeExport('getVelocityRankings', velocity.getVelocityRankings);
  safeExport('getIntelVelocity', velocity.getIntelVelocity);
  safeExport('getVelocityHistory', velocity.getVelocityHistory);
  safeExport('getVelocitySummary', velocity.getVelocitySummary);
  safeExport('detectAnomalies', velocity.detectAnomalies);
} catch (e) {
  console.warn('Velocity module not available:', e.message);
}

// ============================================================
// ENSEMBLE MODULE (multi-model forecasting)
// ============================================================
try {
  const ensemble = require('./ensemble');
  safeExport('generateEnsemblesDaily', ensemble.generateEnsemblesDaily);
  safeExport('adjustEnsembleWeightsWeekly', ensemble.adjustEnsembleWeightsWeekly);
  safeExport('getEnsembleForecast', ensemble.getEnsembleForecast);
  safeExport('getEnsembleStats', ensemble.getEnsembleStats);
  safeExport('getEnsembleWeights', ensemble.getEnsembleWeights);
  safeExport('setEnsembleWeights', ensemble.setEnsembleWeights);
  safeExport('scoreEnsembleResolution', ensemble.scoreEnsembleResolution);
  safeExport('generateEnsemblesNow', ensemble.generateEnsemblesNow);
} catch (e) {
  console.warn('Ensemble module not available:', e.message);
}

// ============================================================
// MONTE CARLO MODULE (probabilistic simulation)
// ============================================================
try {
  const montecarlo = require('./montecarlo');
  safeExport('runMonteCarloSimulation', montecarlo.runMonteCarloSimulation);
  safeExport('runCorrelatedSimulation', montecarlo.runCorrelatedSimulation);
  safeExport('getScenarioTree', montecarlo.getScenarioTree);
  safeExport('runWhatIf', montecarlo.runWhatIf);
  safeExport('runSensitivityAnalysis', montecarlo.runSensitivityAnalysis);
  safeExport('analyzeTimeHorizons', montecarlo.analyzeTimeHorizons);
} catch (e) {
  console.warn('Monte Carlo module not available:', e.message);
}

// ============================================================
// DEBIASING MODULE (LLM correction & consistency)
// ============================================================
try {
  const debiasing = require('./debiasing');
  safeExport('monitorDriftDaily', debiasing.monitorDriftDaily);
  safeExport('getDebiasedAssessment', debiasing.getDebiasedAssessment);
  safeExport('applyCorrections', debiasing.applyCorrections);
  safeExport('detectBiasDrift', debiasing.detectDrift);
  safeExport('runConsistencyCheck', debiasing.runConsistencyCheck);
  safeExport('getBiasConfig', debiasing.getBiasConfig);
  safeExport('getDriftHistory', debiasing.getDriftHistory);
} catch (e) {
  console.warn('Debiasing module not available:', e.message);
}

// ============================================================
// COUNTERFACTUAL MODULE (post-mortem & missing signals)
// ============================================================
try {
  const counterfactual = require('./counterfactual');
  safeExport('analyzeCounterfactualsWeekly', counterfactual.analyzeCounterfactualsWeekly);
  safeExport('generatePostMortem', counterfactual.generatePostMortem);
  safeExport('getPostMortem', counterfactual.getPostMortem);
  safeExport('recordMissingSignal', counterfactual.recordMissingSignal);
  safeExport('detectMissingSignals', counterfactual.detectMissingSignals);
  safeExport('getIndicatorStats', counterfactual.getIndicatorStats);
  safeExport('recordIndicatorFailure', counterfactual.recordIndicatorFailure);
  safeExport('getAggregatedLessons', counterfactual.getAggregatedLessons);
  safeExport('recordNegativeEvidence', counterfactual.recordNegativeEvidence);
} catch (e) {
  console.warn('Counterfactual module not available:', e.message);
}

// ============================================================
// MAIN MODULE (remaining functions from legacy main.js)
// Only import functions NOT already exported by modules above
// ============================================================
try {
  const main = require('./main');
  
  // Count how many we import vs skip
  let imported = 0;
  let skipped = 0;
  
  Object.keys(main).forEach(key => {
    if (safeExport(key, main[key])) {
      imported++;
    } else {
      skipped++;
    }
  });
  
  console.log(`Main module: imported ${imported}, skipped ${skipped} duplicates`);
  
} catch (e) {
  console.warn('Main module not found or error loading:', e.message);
  console.warn('Only modular functions will be available');
}

// ============================================================
// SUMMARY
// ============================================================
console.log(`Total functions exported: ${_exported.size}`);