/**
 * telegram-api.js - Real Telegram API Integration using gramjs
 * 
 * Provides:
 * - Full channel history access (not just last 20 messages)
 * - Media/image support
 * - Real-time message monitoring
 * - Higher rate limits than web scraping
 * 
 * SETUP REQUIRED:
 * 1. Go to https://my.telegram.org
 * 2. Create an application to get api_id and api_hash
 * 3. Set Firebase secrets:
 *    firebase functions:secrets:set TELEGRAM_API_ID
 *    firebase functions:secrets:set TELEGRAM_API_HASH
 *    firebase functions:secrets:set TELEGRAM_SESSION (after first auth)
 */

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { defineSecret } = require("firebase-functions/params");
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

// Secrets
const TELEGRAM_API_ID = defineSecret("TELEGRAM_API_ID");
const TELEGRAM_API_HASH = defineSecret("TELEGRAM_API_HASH");
const TELEGRAM_SESSION = defineSecret("TELEGRAM_SESSION");

// ============================================================
// TELEGRAM CLIENT MANAGEMENT
// ============================================================

let _client = null;
let _clientPromise = null;

/**
 * Get or create Telegram client
 */
async function getClient() {
  if (_client && _client.connected) {
    return _client;
  }
  
  if (_clientPromise) {
    return _clientPromise;
  }
  
  _clientPromise = initClient();
  return _clientPromise;
}

/**
 * Initialize Telegram client
 */
async function initClient() {
  try {
    const { TelegramClient } = require('telegram');
    const { StringSession } = require('telegram/sessions');
    
    const apiId = parseInt(TELEGRAM_API_ID.value());
    const apiHash = TELEGRAM_API_HASH.value();
    const sessionString = TELEGRAM_SESSION.value() || '';
    
    if (!apiId || !apiHash) {
      throw new Error('TELEGRAM_API_ID and TELEGRAM_API_HASH secrets required');
    }
    
    const session = new StringSession(sessionString);
    
    _client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: 3,
      useWSS: true
    });
    
    await _client.connect();
    
    if (!await _client.isUserAuthorized()) {
      throw new Error('Not authorized. Run setupTelegramAuth first.');
    }
    
    logger.info('Telegram client connected');
    return _client;
    
  } catch (error) {
    logger.error('Failed to initialize Telegram client:', error.message);
    _client = null;
    _clientPromise = null;
    throw error;
  }
}

/**
 * Disconnect client (for cleanup)
 */
async function disconnectClient() {
  if (_client) {
    await _client.disconnect();
    _client = null;
    _clientPromise = null;
  }
}

// ============================================================
// CHANNEL OPERATIONS
// ============================================================

/**
 * Get messages from a channel
 */
async function getChannelMessages(channelUsername, options = {}) {
  const { limit = 100, offsetId = 0, minId = 0 } = options;
  
  const client = await getClient();
  
  try {
    const entity = await client.getEntity(channelUsername);
    
    const messages = await client.getMessages(entity, {
      limit,
      offsetId,
      minId
    });
    
    return messages.map(msg => ({
      id: msg.id,
      date: msg.date,
      text: msg.text || msg.message,
      views: msg.views,
      forwards: msg.forwards,
      replies: msg.replies?.replies,
      hasMedia: !!msg.media,
      mediaType: msg.media?.className,
      editDate: msg.editDate,
      grouped: msg.groupedId
    }));
    
  } catch (error) {
    logger.error(`Failed to get messages from ${channelUsername}:`, error.message);
    throw error;
  }
}

/**
 * Get channel info
 */
async function getChannelInfo(channelUsername) {
  const client = await getClient();
  
  try {
    const entity = await client.getEntity(channelUsername);
    const fullChannel = await client.invoke(
      new (require('telegram/tl').Api.channels.GetFullChannel)({ channel: entity })
    );
    
    return {
      id: entity.id?.toString(),
      username: entity.username,
      title: entity.title,
      participantsCount: fullChannel.fullChat?.participantsCount,
      about: fullChannel.fullChat?.about,
      linkedChatId: fullChannel.fullChat?.linkedChatId?.toString()
    };
    
  } catch (error) {
    logger.error(`Failed to get channel info for ${channelUsername}:`, error.message);
    throw error;
  }
}

/**
 * Search messages in a channel
 */
async function searchChannelMessages(channelUsername, query, options = {}) {
  const { limit = 50 } = options;
  
  const client = await getClient();
  
  try {
    const entity = await client.getEntity(channelUsername);
    
    const result = await client.invoke(
      new (require('telegram/tl').Api.messages.Search)({
        peer: entity,
        q: query,
        filter: new (require('telegram/tl').Api.InputMessagesFilterEmpty)(),
        minDate: 0,
        maxDate: 0,
        offsetId: 0,
        addOffset: 0,
        limit,
        maxId: 0,
        minId: 0,
        hash: BigInt(0)
      })
    );
    
    return result.messages.map(msg => ({
      id: msg.id,
      date: msg.date,
      text: msg.message,
      views: msg.views
    }));
    
  } catch (error) {
    logger.error(`Failed to search ${channelUsername}:`, error.message);
    throw error;
  }
}

// ============================================================
// INTEL INGESTION
// ============================================================

/**
 * Ingest messages from a channel into intel database
 */
async function ingestChannelToIntel(channelUsername, channelConfig, options = {}) {
  const { limit = 50, sinceHours = 24 } = options;
  const db = getDb();
  
  const cutoff = Math.floor((Date.now() - sinceHours * 60 * 60 * 1000) / 1000);
  
  try {
    const messages = await getChannelMessages(channelUsername, { limit });
    
    const stats = {
      channel: channelUsername,
      fetched: messages.length,
      ingested: 0,
      duplicates: 0,
      tooOld: 0
    };
    
    for (const msg of messages) {
      // Skip old messages
      if (msg.date < cutoff) {
        stats.tooOld++;
        continue;
      }
      
      // Skip empty messages
      if (!msg.text || msg.text.length < 20) continue;
      
      // Generate packet ID
      const packetId = `tg_${channelUsername}_${msg.id}`;
      
      // Check for duplicates
      const regions = channelConfig.regions || ['global'];
      let isDuplicate = false;
      
      for (const region of regions) {
        const existing = await db.ref(`intel/raw/${region}/${packetId}`).once('value');
        if (existing.exists()) {
          isDuplicate = true;
          break;
        }
      }
      
      if (isDuplicate) {
        stats.duplicates++;
        continue;
      }
      
      // Create intel packet
      const packet = {
        sourceName: channelConfig.name || channelUsername,
        sourceType: 'telegram',
        sourceReliability: channelConfig.learnedReliability || channelConfig.baseReliability || 0.6,
        bias: channelConfig.bias || 'unknown',
        channel: channelUsername,
        
        summary: msg.text.substring(0, 300),
        fullText: msg.text,
        
        timestamp: msg.date * 1000,
        ingestedAt: Date.now(),
        
        messageId: msg.id,
        views: msg.views,
        forwards: msg.forwards,
        hasMedia: msg.hasMedia,
        
        effectiveWeight: channelConfig.learnedReliability || channelConfig.baseReliability || 0.6,
        contributedToMarkets: [],
        priority: channelConfig.priority || 'medium'
      };
      
      // Determine signal direction from content
      const { direction, strength } = analyzeSignal(msg.text, channelConfig);
      packet.signalDirection = direction;
      packet.signalStrength = strength;
      
      // Save to each relevant region
      for (const region of regions) {
        await db.ref(`intel/raw/${region}/${packetId}`).set(packet);
      }
      
      stats.ingested++;
    }
    
    // Update channel status
    await db.ref(`telegram_channels/${channelUsername}`).update({
      lastScraped: Date.now(),
      lastMessageId: messages[0]?.id,
      stats: {
        messagesIngested: admin.database.ServerValue.increment(stats.ingested)
      }
    });
    
    return stats;
    
  } catch (error) {
    logger.error(`Failed to ingest ${channelUsername}:`, error.message);
    return {
      channel: channelUsername,
      error: error.message,
      ingested: 0
    };
  }
}

/**
 * Analyze signal direction and strength from message text
 */
function analyzeSignal(text, channelConfig) {
  const lowerText = text.toLowerCase();
  
  // Keywords for direction
  const positiveKeywords = ['advance', 'capture', 'liberate', 'victory', 'success', 'breakthrough', 'gain', 'win'];
  const negativeKeywords = ['retreat', 'loss', 'defeat', 'fail', 'withdraw', 'surrender', 'collapse'];
  
  let positiveCount = 0;
  let negativeCount = 0;
  
  for (const kw of positiveKeywords) {
    if (lowerText.includes(kw)) positiveCount++;
  }
  for (const kw of negativeKeywords) {
    if (lowerText.includes(kw)) negativeCount++;
  }
  
  // Adjust for channel bias
  const biasMultiplier = {
    'pro-russian': -1,
    'pro-ukrainian': 1,
    'pro-western': 1,
    'pro-arab': -1,
    'neutral': 0,
    'independent': 0
  };
  
  const biasAdj = biasMultiplier[channelConfig.bias] || 0;
  
  let direction = 0;
  if (positiveCount > negativeCount) direction = 1;
  else if (negativeCount > positiveCount) direction = -1;
  
  // Apply bias adjustment (biased sources' signals need interpretation)
  direction = direction * (1 - Math.abs(biasAdj) * 0.5);
  
  // Strength based on keyword density
  const strength = Math.min(1, (positiveCount + negativeCount) / 5);
  
  return { direction, strength };
}

/**
 * Ingest all configured channels
 */
async function ingestAllChannels(options = {}) {
  const { limit = 30, channels = null } = options;
  const db = getDb();
  
  // Get channel configs
  const snap = await db.ref('telegram_channels').once('value');
  const allChannels = snap.val() || {};
  
  const results = {
    startTime: Date.now(),
    channels: [],
    totalIngested: 0,
    errors: 0
  };
  
  const channelsToProcess = channels 
    ? Object.entries(allChannels).filter(([username]) => channels.includes(username))
    : Object.entries(allChannels).filter(([_, config]) => config.active);
  
  for (const [username, config] of channelsToProcess) {
    try {
      const stats = await ingestChannelToIntel(username, config, { limit });
      results.channels.push(stats);
      results.totalIngested += stats.ingested || 0;
      if (stats.error) results.errors++;
      
      // Rate limit between channels
      await new Promise(r => setTimeout(r, 1000));
      
    } catch (error) {
      logger.error(`Error processing ${username}:`, error.message);
      results.channels.push({
        channel: username,
        error: error.message,
        ingested: 0
      });
      results.errors++;
    }
  }
  
  results.endTime = Date.now();
  results.durationMs = results.endTime - results.startTime;
  
  // Log summary
  const logKey = new Date().toISOString().replace(/[:.]/g, '-');
  await db.ref(`telegram_api_logs/${logKey}`).set({
    timestamp: Date.now(),
    totalChannels: results.channels.length,
    totalIngested: results.totalIngested,
    errors: results.errors,
    durationMs: results.durationMs
  });
  
  return results;
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Hourly Telegram ingestion
 */
exports.ingestTelegramHourly = onSchedule({
  schedule: "15 * * * *", // Every hour at :15
  timeZone: "UTC",
  memory: "1GiB",
  timeoutSeconds: 540,
  secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION]
}, async (event) => {
  logger.info("Starting hourly Telegram API ingestion");
  
  try {
    const results = await ingestAllChannels({ limit: 50 });
    logger.info(`Telegram ingestion: ${results.totalIngested} messages from ${results.channels.length} channels`);
  } catch (error) {
    logger.error("Telegram ingestion failed:", error);
  } finally {
    await disconnectClient();
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Manual trigger for Telegram ingestion
 */
exports.ingestTelegramNow = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { channels, limit } = req.body || req.query;
    
    const channelList = channels ? channels.split(',').map(c => c.trim()) : null;
    
    const results = await ingestAllChannels({
      channels: channelList,
      limit: parseInt(limit) || 50
    });
    
    return res.json({
      ok: true,
      message: `Ingested ${results.totalIngested} messages from ${results.channels.length} channels`,
      results
    });
    
  } catch (error) {
    logger.error("ingestTelegramNow error:", error);
    return res.status(500).json({ error: error.message });
  } finally {
    await disconnectClient();
  }
});

/**
 * Get messages from a specific channel
 */
exports.getTelegramMessages = onRequest({
  timeoutSeconds: 60,
  secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { channel, limit = 20 } = req.query;
    
    if (!channel) {
      return res.status(400).json({ error: "channel parameter required" });
    }
    
    const messages = await getChannelMessages(channel, { limit: parseInt(limit) });
    
    return res.json({
      ok: true,
      channel,
      count: messages.length,
      messages
    });
    
  } catch (error) {
    logger.error("getTelegramMessages error:", error);
    return res.status(500).json({ error: error.message });
  } finally {
    await disconnectClient();
  }
});

/**
 * Get channel info
 */
exports.getTelegramChannelInfo = onRequest({
  timeoutSeconds: 30,
  secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { channel } = req.query;
    
    if (!channel) {
      return res.status(400).json({ error: "channel parameter required" });
    }
    
    const info = await getChannelInfo(channel);
    
    return res.json({
      ok: true,
      info
    });
    
  } catch (error) {
    logger.error("getTelegramChannelInfo error:", error);
    return res.status(500).json({ error: error.message });
  } finally {
    await disconnectClient();
  }
});

/**
 * Search channel messages
 */
exports.searchTelegramChannel = onRequest({
  timeoutSeconds: 60,
  secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { channel, query, limit = 30 } = req.query;
    
    if (!channel || !query) {
      return res.status(400).json({ error: "channel and query parameters required" });
    }
    
    const messages = await searchChannelMessages(channel, query, { limit: parseInt(limit) });
    
    return res.json({
      ok: true,
      channel,
      query,
      count: messages.length,
      messages
    });
    
  } catch (error) {
    logger.error("searchTelegramChannel error:", error);
    return res.status(500).json({ error: error.message });
  } finally {
    await disconnectClient();
  }
});

/**
 * Check Telegram API status
 */
exports.getTelegramStatus = onRequest({
  timeoutSeconds: 30,
  secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const hasApiId = !!TELEGRAM_API_ID.value();
    const hasApiHash = !!TELEGRAM_API_HASH.value();
    const hasSession = !!TELEGRAM_SESSION.value();
    
    let connected = false;
    let authorized = false;
    let error = null;
    
    if (hasApiId && hasApiHash && hasSession) {
      try {
        const client = await getClient();
        connected = client.connected;
        authorized = await client.isUserAuthorized();
      } catch (e) {
        error = e.message;
      }
    }
    
    // Get recent logs
    const db = getDb();
    const logsSnap = await db.ref('telegram_api_logs')
      .orderByKey()
      .limitToLast(5)
      .once('value');
    const recentLogs = [];
    logsSnap.forEach(child => recentLogs.push(child.val()));
    
    return res.json({
      ok: true,
      credentials: {
        hasApiId,
        hasApiHash,
        hasSession
      },
      status: {
        connected,
        authorized,
        error
      },
      recentIngestions: recentLogs.reverse()
    });
    
  } catch (error) {
    logger.error("getTelegramStatus error:", error);
    return res.status(500).json({ error: error.message });
  } finally {
    await disconnectClient();
  }
});

/**
 * Setup authentication (Step 1: Request code)
 * This is for initial setup only
 */
exports.setupTelegramAuth = onRequest({
  timeoutSeconds: 120,
  secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { phone, code, password, phoneCodeHash } = req.body;
    
    if (!phone) {
      return res.status(400).json({ 
        error: "phone number required",
        instructions: "POST with {phone: '+1234567890'} to request code, then POST with {phone, code, phoneCodeHash} to verify"
      });
    }
    
    const { TelegramClient, Api } = require('telegram');
    const { StringSession } = require('telegram/sessions');
    
    const apiId = parseInt(TELEGRAM_API_ID.value());
    const apiHash = TELEGRAM_API_HASH.value();
    
    const session = new StringSession('');
    const client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: 3
    });
    
    await client.connect();
    
    if (!code) {
      // Step 1: Send code request
      const result = await client.invoke(
        new Api.auth.SendCode({
          phoneNumber: phone,
          apiId: apiId,
          apiHash: apiHash,
          settings: new Api.CodeSettings({})
        })
      );
      
      return res.json({
        ok: true,
        step: 1,
        message: "Code sent to phone. Now POST with {phone, code, phoneCodeHash} to verify.",
        phoneCodeHash: result.phoneCodeHash,
        note: "If 2FA enabled, you'll also need to provide {password}"
      });
    }
    
    if (!phoneCodeHash) {
      return res.status(400).json({
        error: "phoneCodeHash required from step 1"
      });
    }
    
    // Step 2: Sign in with code
    try {
      const signInResult = await client.invoke(
        new Api.auth.SignIn({
          phoneNumber: phone,
          phoneCodeHash: phoneCodeHash,
          phoneCode: code
        })
      );
      
      // Get session string
      const sessionString = client.session.save();
      
      await client.disconnect();
      
      return res.json({
        ok: true,
        step: 'complete',
        message: "Authentication successful! Save this session string as TELEGRAM_SESSION secret:",
        session: sessionString,
        command: `firebase functions:secrets:set TELEGRAM_SESSION`,
        user: signInResult.user ? {
          id: signInResult.user.id?.toString(),
          firstName: signInResult.user.firstName,
          username: signInResult.user.username
        } : null
      });
      
    } catch (e) {
      if (e.message.includes('SESSION_PASSWORD_NEEDED') || e.errorMessage === 'SESSION_PASSWORD_NEEDED') {
        if (!password) {
          return res.json({
            ok: false,
            step: '2fa',
            error: "2FA password required. POST again with {phone, code, phoneCodeHash, password}"
          });
        }
        
        // Handle 2FA
        const passwordResult = await client.invoke(new Api.account.GetPassword());
        const { computePasswordSRP } = require('telegram/Password');
        const srpResult = await computePasswordSRP(passwordResult, password);
        
        await client.invoke(
          new Api.auth.CheckPassword({
            password: srpResult
          })
        );
        
        const sessionString = client.session.save();
        await client.disconnect();
        
        return res.json({
          ok: true,
          step: 'complete',
          message: "2FA authentication successful! Save this session string:",
          session: sessionString,
          command: `firebase functions:secrets:set TELEGRAM_SESSION`
        });
      }
      throw e;
    }
    
  } catch (error) {
    logger.error("setupTelegramAuth error:", error);
    return res.status(500).json({ error: error.message, stack: error.stack });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  ingestTelegramHourly: exports.ingestTelegramHourly,
  
  // HTTP
  ingestTelegramNow: exports.ingestTelegramNow,
  getTelegramMessages: exports.getTelegramMessages,
  getTelegramChannelInfo: exports.getTelegramChannelInfo,
  searchTelegramChannel: exports.searchTelegramChannel,
  getTelegramStatus: exports.getTelegramStatus,
  setupTelegramAuth: exports.setupTelegramAuth,
  
  // Functions for other modules
  getChannelMessages,
  getChannelInfo,
  ingestChannelToIntel,
  ingestAllChannels
};