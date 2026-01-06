/**
 * INTEL CODEBASE
 * RSS, Telegram, OSINT, Intel Generation, Indicators
 * 
 * NO main.js dependency - clean standalone
 */

// ============================================================
// TELEGRAM API
// ============================================================
const telegramApi = require('./telegram-api');
exports.ingestTelegramHourly = telegramApi.ingestTelegramHourly;
exports.ingestTelegramNow = telegramApi.ingestTelegramNow;
if (telegramApi.getTelegramMessages) exports.getTelegramMessages = telegramApi.getTelegramMessages;
if (telegramApi.getTelegramChannelInfo) exports.getTelegramChannelInfo = telegramApi.getTelegramChannelInfo;
if (telegramApi.searchTelegramChannel) exports.searchTelegramChannel = telegramApi.searchTelegramChannel;
if (telegramApi.getTelegramStatus) exports.getTelegramStatus = telegramApi.getTelegramStatus;
if (telegramApi.setupTelegramAuth) exports.setupTelegramAuth = telegramApi.setupTelegramAuth;
if (telegramApi.manageTelegramChannels) exports.manageTelegramChannels = telegramApi.manageTelegramChannels;
if (telegramApi.telegramScraper) exports.telegramScraper = telegramApi.telegramScraper;
if (telegramApi.runTelegramScraper) exports.runTelegramScraper = telegramApi.runTelegramScraper;
if (telegramApi.configureWebhook) exports.configureWebhook = telegramApi.configureWebhook;

// ============================================================
// TELEGRAM SOURCES
// ============================================================
try {
  const telegramSources = require('./telegram-sources');
  if (telegramSources.getTelegramChannels) exports.getTelegramChannels = telegramSources.getTelegramChannels;
  if (telegramSources.addTelegramChannel) exports.addTelegramChannel = telegramSources.addTelegramChannel;
  if (telegramSources.updateTelegramChannel) exports.updateTelegramChannel = telegramSources.updateTelegramChannel;
  if (telegramSources.removeTelegramChannel) exports.removeTelegramChannel = telegramSources.removeTelegramChannel;
  if (telegramSources.getTelegramStats) exports.getTelegramStats = telegramSources.getTelegramStats;
  if (telegramSources.initializeTelegramChannels) exports.initializeTelegramChannels = telegramSources.initializeTelegramChannels;
} catch (e) {
  console.warn('Telegram sources not available:', e.message);
}

// ============================================================
// OSINT
// ============================================================
const osint = require('./osint');
exports.markerToOsint = osint.markerToOsint;
exports.uploadIntelPacket = osint.uploadIntelPacket;
if (osint.osintAutoImpact) exports.osintAutoImpact = osint.osintAutoImpact;
if (osint.backfillOsintMarketLinks) exports.backfillOsintMarketLinks = osint.backfillOsintMarketLinks;
if (osint.analyzeOsintUrl) exports.analyzeOsintUrl = osint.analyzeOsintUrl;
if (osint.extractLongformOsint) exports.extractLongformOsint = osint.extractLongformOsint;
if (osint.generateOsintTags) exports.generateOsintTags = osint.generateOsintTags;
if (osint.summarizeLongFormIntel) exports.summarizeLongFormIntel = osint.summarizeLongFormIntel;

// ============================================================
// INTEL GENERATION
// ============================================================
const intel = require('./intel');
exports.generateRegionIntel = intel.generateRegionIntel;
exports.generateMarketIntel = intel.generateMarketIntel;
exports.generateAllIntel = intel.generateAllIntel;
if (intel.backfillAllIntel) exports.backfillAllIntel = intel.backfillAllIntel;
if (intel.startBackfillJob) exports.startBackfillJob = intel.startBackfillJob;
if (intel.generateGlobalIntel) exports.generateGlobalIntel = intel.generateGlobalIntel;
if (intel.runMarketIntel) exports.runMarketIntel = intel.runMarketIntel;

// ============================================================
// INDICATORS
// ============================================================
const indicators = require('./indicators');
exports.extractIndicatorsNow = indicators.extractIndicatorsNow;

// ============================================================
// RELIABILITY
// ============================================================
try {
  const reliability = require('./reliability');
  if (reliability.getSourceDetail) exports.getSourceDetail = reliability.getSourceDetail;
  if (reliability.getSourceRankings) exports.getSourceRankings = reliability.getSourceRankings;
  if (reliability.getReliabilityStats) exports.getReliabilityStats = reliability.getReliabilityStats;
} catch (e) {
  console.warn('Reliability module not available:', e.message);
}

// ============================================================
// RSS (inline implementation since rss.js doesn't exist)
// ============================================================
const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");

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

// RSS functions from rss-feeds.js if it exists
try {
  const rss = require('./rss-feeds');
  if (rss.ingestRSSHourly) exports.ingestRSSHourly = rss.ingestRSSHourly;
  if (rss.ingestRSSFull) exports.ingestRSSFull = rss.ingestRSSFull;
  if (rss.ingestRSSNow) exports.ingestRSSNow = rss.ingestRSSNow;
  if (rss.addRSSFeed) exports.addRSSFeed = rss.addRSSFeed;
  if (rss.updateRSSFeed) exports.updateRSSFeed = rss.updateRSSFeed;
  if (rss.testRSSFeed) exports.testRSSFeed = rss.testRSSFeed;
  if (rss.getRSSStatus) exports.getRSSStatus = rss.getRSSStatus;
} catch (e) {
  console.warn('RSS feeds module not available:', e.message);
}

exports.getRSSStatus = onRequest({ cors: true }, async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const db = getDb();
    const snap = await db.ref('rss_sources').once('value');
    const sources = snap.val() || {};
    res.json({ sources: Object.values(sources), count: Object.keys(sources).length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

console.log('Intel codebase loaded - no main.js dependency');