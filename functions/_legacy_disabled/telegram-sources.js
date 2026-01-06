/**
 * telegram-sources.js - Telegram OSINT Source Management
 * 
 * Manages Telegram channels for OSINT collection with:
 * - Reliability weighting
 * - Bias tracking
 * - Region routing
 * - Import/export functionality
 */

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

// Initialize if needed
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

async function requireAdminUser(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return null;
  
  try {
    const idToken = authHeader.split("Bearer ")[1];
    const decoded = await admin.auth().verifyIdToken(idToken);
    const db = getDb();
    const adminSnap = await db.ref(`/admins/${decoded.uid}`).once("value");
    if (adminSnap.exists() || decoded.admin === true) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================
// CHANNEL DATABASE SCHEMA
// ============================================================

/**
 * Channel schema in Firebase:
 * /telegram_channels/{channelId}: {
 *   username: string,
 *   name: string,
 *   region: string,
 *   language: string,
 *   bias: string,
 *   type: string,
 *   baseReliability: number (0-1),
 *   learnedReliability: number (0-1, updated by learning system),
 *   contentType: string[],
 *   description: string,
 *   active: boolean,
 *   priority: "high" | "medium" | "low",
 *   addedAt: timestamp,
 *   lastScraped: timestamp,
 *   stats: {
 *     messagesIngested: number,
 *     correctPredictions: number,
 *     totalPredictions: number
 *   }
 * }
 */

// ============================================================
// IMPORT CHANNELS FROM JSON
// ============================================================

/**
 * Import channels from the JSON config
 * Merges with existing channels (won't overwrite learned reliability)
 */
async function importChannelsFromConfig(channelsConfig, options = {}) {
  const db = getDb();
  const { overwrite = false, updateExisting = true } = options;
  
  const results = {
    imported: 0,
    updated: 0,
    skipped: 0,
    errors: []
  };
  
  const channels = channelsConfig.channels || channelsConfig;
  
  for (const [channelId, config] of Object.entries(channels)) {
    // Skip metadata entries
    if (channelId.startsWith('_')) continue;
    
    try {
      const existingSnap = await db.ref(`telegram_channels/${channelId}`).once('value');
      const existing = existingSnap.val();
      
      if (existing && !overwrite) {
        if (updateExisting) {
          // Update config but preserve learned data
          const updated = {
            ...config,
            // Preserve learned values
            learnedReliability: existing.learnedReliability || config.baseReliability,
            stats: existing.stats || { messagesIngested: 0, correctPredictions: 0, totalPredictions: 0 },
            addedAt: existing.addedAt || Date.now(),
            lastScraped: existing.lastScraped || null
          };
          await db.ref(`telegram_channels/${channelId}`).update(updated);
          results.updated++;
        } else {
          results.skipped++;
        }
      } else {
        // New channel or overwrite
        const newChannel = {
          ...config,
          learnedReliability: config.baseReliability,
          stats: { messagesIngested: 0, correctPredictions: 0, totalPredictions: 0 },
          addedAt: Date.now(),
          lastScraped: null
        };
        await db.ref(`telegram_channels/${channelId}`).set(newChannel);
        results.imported++;
      }
      
    } catch (err) {
      results.errors.push({ channelId, error: err.message });
    }
  }
  
  // Also store metadata
  if (channelsConfig._meta) {
    await db.ref('telegram_channels_meta').set({
      ...channelsConfig._meta,
      importedAt: Date.now()
    });
  }
  
  if (channelsConfig.regionDefaults) {
    await db.ref('telegram_region_config').set(channelsConfig.regionDefaults);
  }
  
  if (channelsConfig.reliabilityTiers) {
    await db.ref('telegram_reliability_tiers').set(channelsConfig.reliabilityTiers);
  }
  
  logger.info(`Channel import: ${results.imported} new, ${results.updated} updated, ${results.skipped} skipped`);
  return results;
}

// ============================================================
// CHANNEL QUERIES
// ============================================================

/**
 * Get channels for a specific region
 */
async function getChannelsForRegion(region, options = {}) {
  const { activeOnly = true, minReliability = 0, limit = 50 } = options;
  
  const db = getDb();
  const snap = await db.ref('telegram_channels').once('value');
  const allChannels = snap.val() || {};
  
  const filtered = Object.entries(allChannels)
    .filter(([_, ch]) => {
      if (ch.region !== region) return false;
      if (activeOnly && ch.active === false) return false;
      const reliability = ch.learnedReliability || ch.baseReliability || 0;
      if (reliability < minReliability) return false;
      return true;
    })
    .sort((a, b) => {
      // Sort by priority then reliability
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      const aPri = priorityOrder[a[1].priority] || 1;
      const bPri = priorityOrder[b[1].priority] || 1;
      if (aPri !== bPri) return aPri - bPri;
      
      const aRel = a[1].learnedReliability || a[1].baseReliability || 0;
      const bRel = b[1].learnedReliability || b[1].baseReliability || 0;
      return bRel - aRel;
    })
    .slice(0, limit);
  
  return Object.fromEntries(filtered);
}

/**
 * Get channels by bias for balanced coverage
 */
async function getBalancedChannels(region, options = {}) {
  const { maxPerBias = 3 } = options;
  
  const db = getDb();
  
  // Get region config for balance ratios
  const configSnap = await db.ref(`telegram_region_config/${region}`).once('value');
  const regionConfig = configSnap.val() || { balanceRatio: { neutral: 1.0 } };
  
  const allChannels = await getChannelsForRegion(region, { activeOnly: true });
  
  // Group by bias
  const byBias = {};
  for (const [id, ch] of Object.entries(allChannels)) {
    const bias = ch.bias || 'neutral';
    if (!byBias[bias]) byBias[bias] = [];
    byBias[bias].push({ id, ...ch });
  }
  
  // Select based on ratios
  const selected = [];
  for (const [bias, ratio] of Object.entries(regionConfig.balanceRatio || {})) {
    const channels = byBias[bias] || [];
    const count = Math.min(Math.ceil(maxPerBias * ratio * 3), channels.length, maxPerBias);
    selected.push(...channels.slice(0, count));
  }
  
  // Add any high-priority neutrals
  const neutrals = byBias['neutral'] || [];
  for (const ch of neutrals) {
    if (ch.priority === 'high' && !selected.find(s => s.id === ch.id)) {
      selected.push(ch);
    }
  }
  
  return selected;
}

/**
 * Get high-reliability channels (gold tier)
 */
async function getGoldTierChannels() {
  const db = getDb();
  
  const tiersSnap = await db.ref('telegram_reliability_tiers/gold').once('value');
  const goldTier = tiersSnap.val() || { threshold: 0.85 };
  
  const snap = await db.ref('telegram_channels').once('value');
  const allChannels = snap.val() || {};
  
  return Object.entries(allChannels)
    .filter(([_, ch]) => {
      const reliability = ch.learnedReliability || ch.baseReliability || 0;
      return reliability >= goldTier.threshold && ch.active !== false;
    })
    .map(([id, ch]) => ({ id, ...ch }));
}

/**
 * Calculate effective reliability weight for a channel
 */
function calculateChannelWeight(channel) {
  const baseWeight = channel.learnedReliability || channel.baseReliability || 0.5;
  
  // Priority multiplier
  const priorityMult = { high: 1.2, medium: 1.0, low: 0.8 };
  const pMult = priorityMult[channel.priority] || 1.0;
  
  // Bias penalty for state media
  const biasPenalty = channel.type === 'state' ? 0.8 : 1.0;
  
  // Activity bonus (if recently scraped)
  const lastScraped = channel.lastScraped || 0;
  const hoursSinceScraped = (Date.now() - lastScraped) / (1000 * 60 * 60);
  const activityMult = hoursSinceScraped < 24 ? 1.1 : 1.0;
  
  return baseWeight * pMult * biasPenalty * activityMult;
}

// ============================================================
// LEARNING INTEGRATION
// ============================================================

/**
 * Update channel reliability based on prediction outcome
 */
async function updateChannelReliability(channelId, wasCorrect, confidence = 0.5) {
  const db = getDb();
  
  const snap = await db.ref(`telegram_channels/${channelId}`).once('value');
  const channel = snap.val();
  
  if (!channel) {
    logger.warn(`Channel ${channelId} not found for reliability update`);
    return null;
  }
  
  const stats = channel.stats || { messagesIngested: 0, correctPredictions: 0, totalPredictions: 0 };
  
  // Update stats
  stats.totalPredictions++;
  if (wasCorrect) stats.correctPredictions++;
  
  // Calculate new learned reliability (Bayesian update)
  const prior = channel.learnedReliability || channel.baseReliability || 0.5;
  const evidence = wasCorrect ? confidence : (1 - confidence);
  const sampleWeight = Math.min(stats.totalPredictions / 20, 1); // More weight as we get more data
  
  const newReliability = prior * (1 - sampleWeight * 0.1) + evidence * sampleWeight * 0.1;
  
  // Clamp to reasonable range
  const clampedReliability = Math.max(0.1, Math.min(0.95, newReliability));
  
  await db.ref(`telegram_channels/${channelId}`).update({
    learnedReliability: clampedReliability,
    stats,
    lastReliabilityUpdate: Date.now()
  });
  
  logger.info(`Channel ${channelId} reliability: ${prior.toFixed(3)} -> ${clampedReliability.toFixed(3)} (${wasCorrect ? 'correct' : 'incorrect'})`);
  
  return {
    channelId,
    previousReliability: prior,
    newReliability: clampedReliability,
    wasCorrect,
    totalPredictions: stats.totalPredictions
  };
}

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Import channels from JSON config
 */
exports.importTelegramChannels = onRequest({
  timeoutSeconds: 120,
  memory: "512MiB"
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
    
    const config = req.body;
    if (!config || (!config.channels && typeof config !== 'object')) {
      return res.status(400).json({ error: "Invalid config - must include channels object" });
    }
    
    const options = {
      overwrite: req.query.overwrite === 'true',
      updateExisting: req.query.updateExisting !== 'false'
    };
    
    const results = await importChannelsFromConfig(config, options);
    
    return res.json({
      ok: true,
      message: "Channels imported",
      results
    });
    
  } catch (error) {
    logger.error("importTelegramChannels error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get all channels with optional filtering
 */
exports.getTelegramSources = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const { region, bias, minReliability, activeOnly } = req.query;
    
    const db = getDb();
    const snap = await db.ref('telegram_channels').once('value');
    let channels = snap.val() || {};
    
    // Apply filters
    if (region || bias || minReliability || activeOnly === 'true') {
      channels = Object.fromEntries(
        Object.entries(channels).filter(([_, ch]) => {
          if (region && ch.region !== region) return false;
          if (bias && ch.bias !== bias) return false;
          if (minReliability) {
            const rel = ch.learnedReliability || ch.baseReliability || 0;
            if (rel < parseFloat(minReliability)) return false;
          }
          if (activeOnly === 'true' && ch.active === false) return false;
          return true;
        })
      );
    }
    
    // Get metadata
    const metaSnap = await db.ref('telegram_channels_meta').once('value');
    
    return res.json({
      ok: true,
      count: Object.keys(channels).length,
      meta: metaSnap.val(),
      channels
    });
    
  } catch (error) {
    logger.error("getTelegramSources error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get balanced channel selection for a region
 */
exports.getBalancedSources = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const region = req.query.region || 'ukraine';
    const channels = await getBalancedChannels(region);
    
    return res.json({
      ok: true,
      region,
      count: channels.length,
      channels
    });
    
  } catch (error) {
    logger.error("getBalancedSources error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Export current channel config as JSON
 */
exports.exportTelegramChannels = onRequest({
  timeoutSeconds: 30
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
    
    const db = getDb();
    
    const [channelsSnap, metaSnap, regionsSnap, tiersSnap] = await Promise.all([
      db.ref('telegram_channels').once('value'),
      db.ref('telegram_channels_meta').once('value'),
      db.ref('telegram_region_config').once('value'),
      db.ref('telegram_reliability_tiers').once('value')
    ]);
    
    const exportData = {
      _meta: {
        ...metaSnap.val(),
        exportedAt: new Date().toISOString()
      },
      channels: channelsSnap.val() || {},
      regionDefaults: regionsSnap.val() || {},
      reliabilityTiers: tiersSnap.val() || {}
    };
    
    return res.json(exportData);
    
  } catch (error) {
    logger.error("exportTelegramChannels error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Update a single channel's settings
 */
exports.updateTelegramSource = onRequest({
  timeoutSeconds: 30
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
    
    const { channelId } = req.query;
    const updates = req.body;
    
    if (!channelId) {
      return res.status(400).json({ error: "channelId required" });
    }
    
    // Don't allow overwriting core learned data
    delete updates.stats;
    delete updates.learnedReliability;
    delete updates.addedAt;
    
    const db = getDb();
    await db.ref(`telegram_channels/${channelId}`).update({
      ...updates,
      updatedAt: Date.now(),
      updatedBy: user.uid
    });
    
    return res.json({ ok: true, channelId, updated: Object.keys(updates) });
    
  } catch (error) {
    logger.error("updateTelegramSource error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// EXPORTS FOR OTHER MODULES
// ============================================================

module.exports = {
  // Import/Export
  importChannelsFromConfig,
  
  // Queries
  getChannelsForRegion,
  getBalancedChannels,
  getGoldTierChannels,
  calculateChannelWeight,
  
  // Learning
  updateChannelReliability,
  
  // HTTP endpoints
  importTelegramChannels: exports.importTelegramChannels,
  getTelegramSources: exports.getTelegramSources,
  getBalancedSources: exports.getBalancedSources,
  exportTelegramChannels: exports.exportTelegramChannels,
  updateTelegramSource: exports.updateTelegramSource
};