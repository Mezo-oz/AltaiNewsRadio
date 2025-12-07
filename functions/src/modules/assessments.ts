/**
 * Assessments Module
 * 
 * AI-powered market analysis and deep assessments.
 * 
 * CRITICAL: Field names MUST match original JS:
 * - bluf (not executiveSummary)
 * - keyEvidence (not keyFactors)
 * - alternativeScenarios (not scenarioAnalysis)
 * - DB path: polymarketMarkets/${region}/${marketId}/deepAssessment
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
import { z } from 'zod';
import { getDb, setCorsHeaders, getOpenAI, requireAdminUser, batchProcess, sleep, getAxios } from '../utils';
import { Region } from '../types';

// OpenTimestamps calendar URLs
const OTS_CALENDARS = [
  'https://a.pool.opentimestamps.org',
  'https://b.pool.opentimestamps.org'
];

/**
 * Auto-timestamp an assessment to provide blockchain proof
 * Non-blocking - errors are logged but don't fail the assessment
 */
async function autoTimestampAssessment(
  assessment: any, 
  region: string, 
  marketSlug: string
): Promise<void> {
  try {
    const db = getDb();
    const axios = getAxios();
    
    // Create canonical hash
    const canonical = {
      marketId: marketSlug,
      region,
      probability: assessment.probability,
      bluf: assessment.bluf || '',
      timestamp: assessment.generatedAt || Date.now()
    };
    
    const hash = crypto.createHash('sha256')
      .update(JSON.stringify(canonical, Object.keys(canonical).sort()))
      .digest('hex');
    
    // Submit to OTS calendar (non-blocking)
    const hashBuffer = Buffer.from(hash, 'hex');
    
    for (const calendarUrl of OTS_CALENDARS) {
      try {
        const response = await axios.post(`${calendarUrl}/digest`, hashBuffer, {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/vnd.opentimestamps.v1'
          },
          timeout: 10000,
          responseType: 'arraybuffer'
        });
        
        if (response.status === 200) {
          const proof = Buffer.from(response.data).toString('base64');
          
          // Store timestamp
          const timestampId = `ts-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          
          await db.ref(`timestamps/${timestampId}`).set({
            id: timestampId,
            hash,
            proof,
            calendar: calendarUrl,
            status: 'pending',
            submittedAt: Date.now(),
            region,
            marketSlug,
            canonical
          });
          
          // Link to assessment
          await db.ref(`polymarketMarkets/${region}/${marketSlug}/deepAssessment/timestamp`).set({
            id: timestampId,
            hash,
            status: 'pending',
            submittedAt: Date.now()
          });
          
          logger.info(`Auto-timestamped assessment ${marketSlug}: ${hash.substring(0, 12)}...`);
          return;
        }
      } catch (calErr: any) {
        logger.warn(`OTS calendar ${calendarUrl} failed:`, calErr.message);
      }
    }
    
    logger.warn(`All OTS calendars failed for ${marketSlug}`);
  } catch (err: any) {
    // Don't fail the assessment if timestamp fails
    logger.error('Auto-timestamp error (non-fatal):', err.message);
  }
}

// ============================================================================
// ZOD SCHEMA FOR ASSESSMENT VALIDATION
// ============================================================================

// Helper to coerce probability from various formats ("70%", "70", 70, 0.7)
const coerceProbability = z.preprocess((val) => {
  if (typeof val === 'number') {
    // If it's between 0 and 1, convert to percentage
    return val <= 1 && val > 0 ? val * 100 : val;
  }
  if (typeof val === 'string') {
    // Remove % sign and parse
    const cleaned = val.replace('%', '').trim();
    const num = parseFloat(cleaned);
    // If it's between 0 and 1, convert to percentage
    return num <= 1 && num > 0 ? num * 100 : num;
  }
  return val;
}, z.number().min(0).max(100));

// Helper to normalize confidence to lowercase
const coerceConfidence = z.preprocess((val) => {
  if (typeof val === 'string') return val.toLowerCase();
  return val;
}, z.enum(['low', 'medium', 'high']));

// Helper to normalize stance to uppercase
const coerceStance = z.preprocess((val) => {
  if (typeof val === 'string') return val.toUpperCase().replace(/ /g, '_');
  return val;
}, z.enum(['YES_LEAN', 'NO_LEAN', 'NEUTRAL']));

// Helper for arrays that might be missing or null
const coerceStringArray = z.preprocess((val) => {
  if (val === null || val === undefined) return [];
  if (Array.isArray(val)) return val;
  return [];
}, z.array(z.string()));

const AlternativeScenarioSchema = z.object({
  scenario: z.string(),
  probability: z.string(),
  triggers: z.array(z.string()).default([])
}).passthrough();

const DeepAssessmentSchema = z.object({
  probability: coerceProbability,
  confidence: coerceConfidence,
  stance: coerceStance,
  bluf: z.string().min(1),
  keyEvidence: coerceStringArray,
  drivers: coerceStringArray,
  risks: coerceStringArray,
  conflictingInfo: coerceStringArray,
  timeline: z.string().default(''),
  keyActors: coerceStringArray,
  informationGaps: coerceStringArray,
  indicatorsToWatch: coerceStringArray,
  alternativeScenarios: z.array(AlternativeScenarioSchema).default([]),
  sourceAssessment: z.string().default('')
}).passthrough(); // Allow additional fields like model, timestamp

// Type derived from schema
type DeepAssessment = z.infer<typeof DeepAssessmentSchema>;

// Secrets
const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

const ASSESSMENT_REGIONS = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];

// ============================================================
// INTERNAL: Fetch intel for assessment
// ============================================================
async function fetchIntelForAssessment(region: string, question: string, limit: number = 15): Promise<any[]> {
  const db = getDb();
  
  // Get recent packets from this region
  const snap = await db.ref(`intel/raw/${region}`)
    .orderByChild('timestamp')
    .limitToLast(50)
    .once('value');
  
  const allPackets = snap.val() || {};
  
  // Convert to array with IDs
  let packets = Object.entries(allPackets).map(([id, packet]: [string, any]) => ({
    id,
    ...packet,
    effectiveWeight: calculatePacketWeight(packet)
  }));
  
  // Extract keywords from question for relevance matching
  const questionLower = question.toLowerCase();
  const keywords = questionLower
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w: string) => w.length > 3);
  
  // Score by relevance
  packets = packets.map(p => {
    const text = ((p.summary || '') + ' ' + (p.fullText || '')).toLowerCase();
    let relevance = 0;
    for (const keyword of keywords) {
      if (text.includes(keyword)) relevance += 1;
    }
    return { ...p, relevance };
  });
  
  // Sort by: relevance first, then recency, weighted by reliability
  packets.sort((a, b) => {
    // Primary: relevance
    if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    // Secondary: weighted recency (recent + reliable = best)
    const aScore = (a.timestamp || 0) * (a.effectiveWeight || 0.5);
    const bScore = (b.timestamp || 0) * (b.effectiveWeight || 0.5);
    return bScore - aScore;
  });
  
  return packets.slice(0, limit);
}

/**
 * Calculate effective weight for a packet based on source reliability
 */
function calculatePacketWeight(packet: any): number {
  let weight = packet.sourceReliability || packet.effectiveWeight || 0.6;
  
  // Apply bias penalty for state media
  if (packet.sourceType === 'state') weight *= 0.8;
  
  // Recency bonus (packets from last 24h get boost)
  const age = Date.now() - (packet.timestamp || 0);
  const hoursOld = age / (1000 * 60 * 60);
  if (hoursOld < 24) weight *= 1.1;
  else if (hoursOld > 72) weight *= 0.9;
  
  return Math.min(weight, 1.0);
}

/**
 * Format intel packets for LLM prompt
 */
function formatIntelForPrompt(packets: any[]): string {
  if (!packets || packets.length === 0) {
    return "No recent intelligence available for this region.";
  }
  
  return packets.map((p, i) => {
    const reliability = (p.effectiveWeight * 100).toFixed(0);
    const age = Math.round((Date.now() - (p.timestamp || Date.now())) / (1000 * 60 * 60));
    const ageStr = age < 1 ? '<1h ago' : age < 24 ? `${age}h ago` : `${Math.round(age/24)}d ago`;
    const bias = p.bias ? ` [${p.bias}]` : '';
    
    return `[${i+1}] ${p.sourceName || 'Unknown'}${bias} (${reliability}% reliable, ${ageStr}):\n${(p.summary || p.fullText || '').substring(0, 300)}`;
  }).join('\n\n');
}

/**
 * Generate deep assessment internally - MATCHES ORIGINAL JS OUTPUT FORMAT
 */
async function generateDeepAssessmentInternal(market: any, region: string, openai: any, intelPackets: any[] | null = null): Promise<any> {
  const question = market.question || '';
  const polyProb = Math.round((market.outcomes?.[0]?.price || market.probability || 0.5) * 100);
  const currentAssessment = market.assessment || {};
  const aieProb = currentAssessment.probability ?? currentAssessment.assessedProbability ?? 50;

  // Fetch intel if not provided
  if (!intelPackets) {
    intelPackets = await fetchIntelForAssessment(region, question, 15);
  }
  
  const intelSection = formatIntelForPrompt(intelPackets);
  const packetIds = intelPackets.map(p => p.id);
  const sourceNames = [...new Set(intelPackets.map(p => p.sourceName).filter(Boolean))];
  
  // Calculate weighted average reliability of sources
  const avgReliability = intelPackets.length > 0 
    ? intelPackets.reduce((sum, p) => sum + (p.effectiveWeight || 0.5), 0) / intelPackets.length
    : 0.5;

  // PROMPT MATCHES ORIGINAL JS - Returns same field names
  const prompt = `You are AIE (Altai Intelligence Engine), an expert geopolitical forecasting analyst.
Provide a COMPREHENSIVE deep assessment of this prediction market based on the intelligence provided.

MARKET: "${question}"
REGION: ${region}
POLYMARKET PRICE: ${polyProb}% YES
${aieProb !== 50 ? `CURRENT AIE ASSESSMENT: ${aieProb}%` : ''}

RECENT INTELLIGENCE (${intelPackets.length} sources, avg reliability: ${(avgReliability * 100).toFixed(0)}%):
${intelSection}

INSTRUCTIONS:
- Weight sources by their reliability scores when forming your assessment
- Note any conflicting information between sources
- Be more skeptical of low-reliability or biased sources
- Your probability should reflect the CURRENT evidence, not defer to Polymarket

Return JSON:
{
  "probability": <your independent estimate 0-100>,
  "confidence": "low" | "medium" | "high",
  "stance": "YES_LEAN" | "NO_LEAN" | "NEUTRAL",
  "bluf": "2-3 sentence bottom line assessment",
  "keyEvidence": ["most important intel point 1", "point 2", "point 3"],
  "drivers": ["key factor 1", "key factor 2", "key factor 3"],
  "risks": ["risk 1", "risk 2"],
  "conflictingInfo": ["any contradictions in the intel"],
  "timeline": "assessment of timing/tempo",
  "keyActors": ["actor 1 and their role", "actor 2 and their role"],
  "informationGaps": ["what we don't know"],
  "indicatorsToWatch": ["specific things to monitor"],
  "alternativeScenarios": [
    {"scenario": "bull case", "probability": "X%", "triggers": ["what would cause this"]},
    {"scenario": "bear case", "probability": "X%", "triggers": ["what would cause this"]}
  ],
  "sourceAssessment": "brief note on quality/reliability of available intel",
  "model": "gpt-4o",
  "timestamp": ${Date.now()}
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { 
          role: "system", 
          content: "You are a geopolitical analyst. Always respond with valid JSON only. No markdown, no explanation, just the JSON object." 
        },
        { role: "user", content: prompt }
      ],
      temperature: 0.3,
      max_tokens: 2000,
      response_format: { type: "json_object" }
    });
    
    const raw = response.choices[0].message.content?.trim() || '{}';
    
    // Parse JSON
    const parsed = JSON.parse(raw);
    
    // Validate with Zod schema
    const validationResult = DeepAssessmentSchema.safeParse(parsed);
    
    if (!validationResult.success) {
      logger.error("Assessment validation failed:", {
        errors: validationResult.error.errors,
        rawResponse: raw.substring(0, 500) // Log first 500 chars for debugging
      });
      
      // Log specific missing/invalid fields
      validationResult.error.errors.forEach(err => {
        logger.warn(`Field '${err.path.join('.')}': ${err.message}`);
      });
      
      // Throw to prevent corrupted data from being stored
      throw new Error(`Assessment failed schema validation: ${validationResult.error.errors.map(e => e.path.join('.')).join(', ')}`);
    }
    
    const validated = validationResult.data;
    
    return {
      ...validated,
      timestamp: Date.now(),
      model: "gpt-4o",
      // Track what contributed (these get removed before saving)
      _contributingPackets: packetIds,
      _contributingSources: sourceNames,
      _avgSourceReliability: avgReliability,
      _intelCount: intelPackets.length
    };
    
  } catch (error) {
    logger.error("generateDeepAssessmentInternal failed:", error);
    throw error;
  }
}

// ============================================================
// HTTP: Deep assess single market (admin only)
// ============================================================
export const deepAssessMarket = onRequest({
  secrets: [OPENAI_API_KEY],
  timeoutSeconds: 120,
  memory: '1GiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    
    const db = getDb();
    const { region, marketId } = req.body;
    
    if (!region || !marketId) {
      res.status(400).json({ error: "Missing region or marketId" });
      return;
    }
    
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      res.status(404).json({ error: "Market not found" });
      return;
    }
    
    logger.info(`Generating deep assessment for ${marketId} in ${region}`);
    
    const openai = getOpenAI();
    const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
    
    // Extract contribution data before saving
    const contributingPackets = deepAssessment._contributingPackets || [];
    const contributingSources = deepAssessment._contributingSources || [];
    
    // Remove internal tracking fields before saving
    delete deepAssessment._contributingPackets;
    delete deepAssessment._contributingSources;
    delete deepAssessment._avgSourceReliability;
    delete deepAssessment._intelCount;
    
    // CORRECT DB PATH: polymarketMarkets/${region}/${marketId}/deepAssessment
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
    
    // Auto-timestamp for blockchain proof (non-blocking)
    autoTimestampAssessment(deepAssessment, region, marketId).catch(() => {});
    
    // Return in ORIGINAL FORMAT
    res.json({
      ok: true,
      marketId,
      region,
      deepAssessment
    });
    
  } catch (error: any) {
    logger.error("Deep assessment error:", error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get deep assessment (or generate if missing)
// ============================================================
export const getDeepAssessment = onRequest({
  secrets: [OPENAI_API_KEY],
  timeoutSeconds: 120,
  memory: '1GiB',
  minInstances: 1
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const db = getDb();
    const { region, marketId, forceRefresh } = req.method === 'POST' ? req.body : req.query;
    
    if (!region || !marketId) {
      res.status(400).json({ error: "Missing region or marketId" });
      return;
    }
    
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      res.status(404).json({ error: "Market not found" });
      return;
    }
    
    // CORRECT: Check deepAssessment on market object
    const existingDeep = market.deepAssessment;
    const isFresh = existingDeep?.timestamp && 
                    (Date.now() - existingDeep.timestamp) < (24 * 60 * 60 * 1000);
    
    if (existingDeep && isFresh && forceRefresh !== 'true') {
      // Return ORIGINAL FORMAT with cached: true
      res.json({
        ok: true,
        cached: true,
        marketId,
        region,
        deepAssessment: existingDeep
      });
      return;
    }
    
    const openai = getOpenAI();
    const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
    
    // Remove internal tracking fields
    delete deepAssessment._contributingPackets;
    delete deepAssessment._contributingSources;
    delete deepAssessment._avgSourceReliability;
    delete deepAssessment._intelCount;
    
    // CORRECT DB PATH
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
    
    // Auto-timestamp for blockchain proof (non-blocking)
    autoTimestampAssessment(deepAssessment, region, marketId).catch(() => {});
    
    // Return ORIGINAL FORMAT with cached: false
    res.json({
      ok: true,
      cached: false,
      marketId,
      region,
      deepAssessment
    });
    
  } catch (error: any) {
    logger.error("Get deep assessment error:", error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// SCHEDULED: Auto-generate deep assessments daily
// ============================================================
export const autoGenerateDeepAssessments = onSchedule({
  schedule: "0 3 * * *",
  secrets: [OPENAI_API_KEY],
  timeoutSeconds: 3600,
  memory: "2GiB"
}, async (event) => {
  logger.info("Starting auto deep assessment generation (batched)");
  
  const db = getDb();
  const openai = getOpenAI();
  const MARKETS_PER_REGION = 5;
  const STALE_THRESHOLD = 24 * 60 * 60 * 1000;
  
  const stats = { total: 0, generated: 0, skipped: 0, errors: 0, byRegion: {} as any };
  
  // Collect all markets that need assessment
  const marketsToProcess: { market: any; region: string }[] = [];
  
  for (const region of ASSESSMENT_REGIONS) {
    stats.byRegion[region] = { generated: 0, skipped: 0, errors: 0 };
    
    try {
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const marketsData = marketsSnap.val() || {};
      
      const markets = Object.entries(marketsData)
        .map(([id, m]: [string, any]) => ({ id, ...m }))
        .filter(m => !m.resolution)
        .sort((a, b) => (b.volume || 0) - (a.volume || 0))
        .slice(0, MARKETS_PER_REGION);
      
      for (const market of markets) {
        stats.total++;
        
        const existingDeep = market.deepAssessment;
        const isFresh = existingDeep?.timestamp && 
                        (Date.now() - existingDeep.timestamp) < STALE_THRESHOLD;
        
        if (isFresh) {
          stats.skipped++;
          stats.byRegion[region].skipped++;
          continue;
        }
        
        marketsToProcess.push({ market, region });
      }
      
    } catch (err: any) {
      logger.error(`Error loading region ${region}:`, err.message);
    }
  }
  
  logger.info(`Processing ${marketsToProcess.length} stale markets in batches`);
  
  // Process in batches using batchProcess utility
  const results = await batchProcess(
    marketsToProcess,
    async ({ market, region }) => {
      const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
      
      // Remove internal tracking fields
      delete deepAssessment._contributingPackets;
      delete deepAssessment._contributingSources;
      delete deepAssessment._avgSourceReliability;
      delete deepAssessment._intelCount;
      
      // CORRECT DB PATH
      await db.ref(`polymarketMarkets/${region}/${market.id}/deepAssessment`).set(deepAssessment);
      
      // Auto-timestamp (non-blocking)
      autoTimestampAssessment(deepAssessment, region, market.id).catch(() => {});
      
      return { marketId: market.id, region };
    },
    { concurrency: 2, delayMs: 2000 }
  );
  
  // Count results
  for (const r of results) {
    if (r.error) {
      stats.errors++;
      const region = (r.item as any).region;
      if (stats.byRegion[region]) stats.byRegion[region].errors++;
    } else {
      stats.generated++;
      const region = (r.item as any).region;
      if (stats.byRegion[region]) stats.byRegion[region].generated++;
    }
  }
  
  logger.info("Auto deep assessment complete", stats);
});

// ============================================================
// HTTP: Manual trigger for assessments
// ============================================================
export const runDeepAssessmentsNow = onRequest({
  cors: true,
  memory: '1GiB',
  timeoutSeconds: 540,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    // Require admin
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: "Unauthorized" });
      return;
    }
    
    const db = getDb();
    const openai = getOpenAI();
    
    // Parse params
    const { region: targetRegion, limit = '5', forceAll = false } = req.body || {};
    const marketsPerRegion = Math.min(parseInt(limit) || 5, 20); // Cap at 20
    const STALE_THRESHOLD = forceAll ? 0 : (24 * 60 * 60 * 1000);
    
    // Determine which regions to process
    const regionsToProcess = targetRegion ? [targetRegion] : ASSESSMENT_REGIONS;
    
    logger.info(`Running batch deep assessments`, { 
      regions: regionsToProcess, 
      limit: marketsPerRegion, 
      forceAll 
    });
    
    const marketsToProcess: { market: any; region: string }[] = [];
    const marketResults: any[] = [];
    
    // Collect markets
    for (const region of regionsToProcess) {
      try {
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const marketsData = marketsSnap.val() || {};
        
        const markets = Object.entries(marketsData)
          .map(([id, m]: [string, any]) => ({ id, ...m }))
          .filter(m => !m.resolution)
          .sort((a, b) => (b.volume || 0) - (a.volume || 0))
          .slice(0, marketsPerRegion);
        
        for (const market of markets) {
          const existingDeep = market.deepAssessment;
          const isFresh = existingDeep?.timestamp && 
                          (Date.now() - existingDeep.timestamp) < STALE_THRESHOLD;
          
          if (isFresh && !forceAll) {
            marketResults.push({
              marketId: market.id,
              region,
              status: 'skipped',
              reason: 'fresh'
            });
            continue;
          }
          
          marketsToProcess.push({ market, region });
        }
      } catch (err: any) {
        logger.error(`Error loading region ${region}:`, err.message);
      }
    }
    
    logger.info(`Processing ${marketsToProcess.length} markets`);
    
    // Process in batches
    const results = await batchProcess(
      marketsToProcess,
      async ({ market, region }) => {
        const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
        
        // Remove internal tracking fields
        delete deepAssessment._contributingPackets;
        delete deepAssessment._contributingSources;
        delete deepAssessment._avgSourceReliability;
        delete deepAssessment._intelCount;
        
        await db.ref(`polymarketMarkets/${region}/${market.id}/deepAssessment`).set(deepAssessment);
        
        // Auto-timestamp (non-blocking)
        autoTimestampAssessment(deepAssessment, region, market.id).catch(() => {});
        
        return { 
          marketId: market.id, 
          slug: market.id,
          region, 
          title: market.question || market.title,
          probability: deepAssessment.probability,
          confidence: deepAssessment.confidence
        };
      },
      { concurrency: 2, delayMs: 3000 } // 2 concurrent, 3s delay between
    );
    
    // Compile results
    let generated = 0, errors = 0;
    
    for (const r of results) {
      if (r.error) {
        errors++;
        marketResults.push({
          marketId: (r.item as any).market.id,
          region: (r.item as any).region,
          status: 'error',
          error: r.error  // Already a string from batchProcess
        });
      } else {
        generated++;
        marketResults.push({
          marketId: r.result.marketId,
          slug: r.result.slug,
          region: r.result.region,
          title: r.result.title,
          probability: r.result.probability,
          confidence: r.result.confidence,
          status: 'generated'
        });
      }
    }
    
    const skipped = marketResults.filter(m => m.status === 'skipped').length;
    
    logger.info(`Batch complete: ${generated} generated, ${skipped} skipped, ${errors} errors`);
    
    res.json({
      ok: true,
      generated,
      skipped,
      errors,
      markets: marketResults
    });
    
  } catch (error: any) {
    logger.error("runDeepAssessmentsNow error:", error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

// ============================================================
// TEST ENDPOINT - No auth, runs single assessment
// Rate limited to prevent abuse
// ============================================================
export const testAssessment = onRequest({
  cors: true,
  memory: '1GiB',
  timeoutSeconds: 120,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const db = getDb();
    const openai = getOpenAI();
    
    // Rate limit check
    const rateRef = db.ref('system/rateLimit/testAssessment');
    const rateSnap = await rateRef.once('value');
    const lastRun = rateSnap.val()?.lastRun || 0;
    const cooldown = 5 * 60 * 1000; // 5 minutes
    
    if (Date.now() - lastRun < cooldown) {
      const waitTime = Math.ceil((cooldown - (Date.now() - lastRun)) / 1000);
      res.status(429).json({ 
        ok: false, 
        error: `Rate limited. Try again in ${waitTime} seconds.` 
      });
      return;
    }
    
    await rateRef.set({ lastRun: Date.now() });
    
    // Get region from query
    const region = (req.query.region as string) || 'ukraine';
    
    // Find first market without deep assessment
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const marketsData = marketsSnap.val() || {};
    
    const markets = Object.entries(marketsData)
      .map(([id, m]: [string, any]) => ({ id, ...m }))
      .filter(m => !m.resolution && !m.deepAssessment)
      .sort((a, b) => (b.volume || 0) - (a.volume || 0));
    
    if (markets.length === 0) {
      res.json({ ok: true, message: 'All markets already have assessments', region });
      return;
    }
    
    const market = markets[0];
    logger.info(`Test assessment for: ${market.question || market.title}`);
    
    // Generate assessment
    const deepAssessment = await generateDeepAssessmentInternal(
      market, region, openai
    );
    
    // Remove internal fields
    delete (deepAssessment as any)._contributingPackets;
    delete (deepAssessment as any)._contributingSources;
    delete (deepAssessment as any)._avgSourceReliability;
    delete (deepAssessment as any)._intelCount;
    
    // Save
    await db.ref(`polymarketMarkets/${region}/${market.id}/deepAssessment`).set(deepAssessment);
    
    // Auto-timestamp
    autoTimestampAssessment(deepAssessment, region, market.id).catch(() => {});
    
    res.json({
      ok: true,
      region,
      marketId: market.id,
      question: market.question || market.title,
      deepAssessment
    });
    
  } catch (error: any) {
    logger.error("testAssessment error:", error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

// Export internal functions for use by other modules
export { generateDeepAssessmentInternal, fetchIntelForAssessment, formatIntelForPrompt, calculatePacketWeight };
