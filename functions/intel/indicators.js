// functions/indicators.js - Indicator extraction and management
// Extracts military/diplomatic indicators from OSINT reports

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, getOpenAI, requireAdminUser, getIndicatorLibrary, batchProcess } = require('./utils');

// ============================================================
// EXTRACT INDICATORS FROM OSINT TEXT
// ============================================================
async function extractIndicatorsFromOSINT(text, region, source, openai) {
  const INDICATOR_LIBRARY = getIndicatorLibrary();
  
  const indicatorTypes = Object.entries(INDICATOR_LIBRARY).map(([type, info]) => 
    `- ${type}: ${info.description} (${info.direction}, ${info.baseWeight > 0 ? '+' : ''}${(info.baseWeight * 100).toFixed(0)}%)`
  ).join('\n');

  const prompt = `You are an intelligence analyst. Extract military and diplomatic indicators from this OSINT report.

AVAILABLE INDICATOR TYPES:
${indicatorTypes}

OSINT REPORT (${source}):
"""
${text.substring(0, 4000)}
"""

INSTRUCTIONS:
1. Identify specific events/facts that match indicator types
2. For each indicator found, extract the specific evidence
3. Assign relevance to prediction markets if obvious
4. Be conservative - only extract clear, specific indicators with evidence

Respond with JSON array:
[
  {
    "type": "<indicator_type from list above>",
    "details": "<specific evidence from the text>",
    "confidence": "<high|medium|low>",
    "relevantMarkets": ["<market keywords this affects>"],
    "location": "<geographic location if mentioned>"
  }
]

If no clear indicators found, return empty array: []
Respond ONLY with valid JSON array, no other text.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: 2000
    });

    const responseText = response.choices[0].message.content.trim();
    
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      logger.warn('No indicators extracted from OSINT');
      return [];
    }
    
    const indicators = JSON.parse(jsonMatch[0]);
    
    const validIndicators = indicators
      .filter(ind => INDICATOR_LIBRARY[ind.type])
      .map(ind => {
        const libEntry = INDICATOR_LIBRARY[ind.type];
        return {
          type: ind.type,
          category: libEntry.category,
          direction: libEntry.direction,
          weight: libEntry.baseWeight,
          details: ind.details,
          confidence: ind.confidence || 'medium',
          relevantMarkets: ind.relevantMarkets || [],
          location: ind.location || null,
          source: source,
          extractedAt: Date.now(),
          autoExtracted: true
        };
      });
    
    logger.info(`Extracted ${validIndicators.length} indicators from ${source} OSINT`);
    return validIndicators;
    
  } catch (error) {
    logger.error('Error extracting indicators:', error);
    return [];
  }
}

// ============================================================
// SAVE EXTRACTED INDICATORS
// ============================================================
async function saveExtractedIndicators(indicators, region) {
  if (!indicators.length) return { saved: 0 };
  
  const db = getDb();
  const now = Date.now();
  const batch = {};
  
  for (const indicator of indicators) {
    const indicatorId = `auto_${now}_${Math.random().toString(36).substr(2, 6)}`;
    
    batch[indicatorId] = {
      ...indicator,
      active: true,
      createdAt: now,
      expiresAt: now + (7 * 24 * 60 * 60 * 1000) // 7 days
    };
  }
  
  await db.ref(`indicators/${region}/_auto`).update(batch);
  
  logger.info(`Saved ${Object.keys(batch).length} auto-extracted indicators for ${region}`);
  
  return { saved: Object.keys(batch).length };
}

// ============================================================
// LOAD INDICATORS (manual + auto-extracted)
// ============================================================
async function loadMarketIndicatorsWithAuto(region, marketSlug) {
  const db = getDb();
  const now = Date.now();
  
  try {
    // Load manual global indicators
    const globalSnap = await db.ref(`indicators/${region}/_global`).once('value');
    const globalIndicators = globalSnap.val() || {};
    
    // Load auto-extracted indicators
    const autoSnap = await db.ref(`indicators/${region}/_auto`).once('value');
    const autoIndicators = autoSnap.val() || {};
    
    // Load market-specific indicators
    let marketIndicators = {};
    if (marketSlug) {
      const marketSnap = await db.ref(`indicators/${region}/${marketSlug}`).once('value');
      marketIndicators = marketSnap.val() || {};
    }
    
    // Combine and filter
    const allIndicators = [];
    const counterIndicators = [];
    
    // Process all indicator sources
    const sources = [
      { data: globalIndicators, type: 'global' },
      { data: autoIndicators, type: 'auto' },
      { data: marketIndicators, type: 'market' }
    ];
    
    for (const { data, type } of sources) {
      for (const [id, ind] of Object.entries(data)) {
        // Skip inactive or expired
        if (!ind.active) continue;
        if (type === 'auto' && ind.expiresAt && ind.expiresAt < now) continue;
        
        const entry = {
          ...ind,
          id,
          sourceType: type
        };
        
        if (ind.direction === 'bearish' || ind.direction === 'negative') {
          counterIndicators.push(entry);
        } else {
          allIndicators.push(entry);
        }
      }
    }
    
    return { indicators: allIndicators, counterIndicators };
    
  } catch (error) {
    logger.error('Error loading indicators:', error);
    return { indicators: [], counterIndicators: [] };
  }
}

// ============================================================
// HTTP: Extract indicators now (manual trigger)
// ============================================================
exports.extractIndicatorsNow = onRequest({
  secrets: ["OPENAI_API_KEY"],
  timeoutSeconds: 300,
  memory: '1GiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const db = getDb();
    const openai = getOpenAI();
    const { region, hours = 24 } = req.body;
    
    if (!region) {
      return res.status(400).json({ error: 'Missing region' });
    }
    
    const cutoff = Date.now() - (hours * 60 * 60 * 1000);
    
    // Load recent OSINT packets
    const osintRef = db.ref(`intel/raw/${region}`);
    const snapshot = await osintRef.orderByChild('timestamp').startAt(cutoff).once('value');
    const packets = snapshot.val() || {};
    
    // Filter packets worth processing
    const packetsToProcess = Object.entries(packets)
      .filter(([id, packet]) => {
        const text = packet.fullText || packet.summary || '';
        return text.length >= 100;
      })
      .map(([id, packet]) => ({ id, packet }));
    
    logger.info(`Processing ${packetsToProcess.length} OSINT packets in batches`);
    
    // Process in batches with concurrency of 5
    const results = await batchProcess(
      packetsToProcess,
      async ({ id, packet }) => {
        const text = packet.fullText || packet.summary || '';
        const source = packet.sourceName || 'Unknown';
        
        const indicators = await extractIndicatorsFromOSINT(text, region, source, openai);
        
        if (indicators.length > 0) {
          await saveExtractedIndicators(indicators, region);
        }
        
        return {
          packetId: id,
          source,
          indicatorsFound: indicators.length,
          types: indicators.map(i => i.type)
        };
      },
      { concurrency: 5, delayMs: 300 }
    );
    
    const successResults = results.filter(r => !r.error).map(r => r.result);
    const totalExtracted = successResults.reduce((sum, r) => sum + (r?.indicatorsFound || 0), 0);
    
    return res.json({
      ok: true,
      region,
      packetsProcessed: packetsToProcess.length,
      totalIndicatorsExtracted: totalExtracted,
      results: successResults.filter(r => r?.indicatorsFound > 0),
      batchMode: true
    });
    
  } catch (error) {
    logger.error('extractIndicatorsNow error:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Export helpers for use by other modules
module.exports.extractIndicatorsFromOSINT = extractIndicatorsFromOSINT;
module.exports.saveExtractedIndicators = saveExtractedIndicators;
module.exports.loadMarketIndicatorsWithAuto = loadMarketIndicatorsWithAuto;
