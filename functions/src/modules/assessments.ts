/**
 * Assessments Module
 * 
 * AI-powered market analysis and deep assessments.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * DEPRECATION NOTICE
 * ═══════════════════════════════════════════════════════════════════════════════
 * This module's OpenAI/GPT-4o assessment path is DEPRECATED.
 * 
 * All new assessments should use deep-assessment-v4.ts which uses Gemini.
 * 
 * INVARIANT: Only Gemini Pro / Gemini 2.x may compute probabilities.
 * OpenAI/GPT models are BLOCKED from belief-layer operations.
 * 
 * The functions in this module that use OpenAI will throw ModelEnforcementError.
 * ═══════════════════════════════════════════════════════════════════════════════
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
import { getMilitaryContext, synthesizeForceBalance, REGIONAL_MATCHUPS } from './military-balance';
import { getRecentIntel } from '../ingestion/classifyIntel';
import { 
  classifyPricing, 
  getPricingDisplayText, 
  getPricingEmoji,
  PRICING_EPSILON 
} from './pricing';

// Temporal validity guard - MUST run before any LLM invocation
import {
  checkTemporalValidity,
  createPastDatedMarketResponse,
  isMarketTemporallyValid
} from './temporal-validity-guard';

// V1 Hardening: Eligibility and skip logic
import { checkAssessmentEligibility } from './assessments/eligibility/eligibility-checker';
import { writeSkipRecord } from './assessments/eligibility/skip-writer';

// Model enforcement - blocks OpenAI for belief operations
import {
  ModelEnforcementError,
  requireBeliefLayerModel,
  BLOCKED_MODELS
} from './belief-layer-model-enforcement';

// V1 Pro enforcement - subscription required for premium endpoints
import {
  checkActiveSubscription,
  requireActiveSubscription
} from '../middleware/require-subscription';

// Optional imports - may not exist in all deployments
let getRecentLongFormReports: any;
let LongFormReport: any;
let queryRAG: any;
let formatRAGResultsForPrompt: any;
let RAGQueryResult: any;
let loadStructuredIntelligence: any;
let StructuredIntelligence: any;

try {
  const longformModule = require('./longform-scrapers');
  getRecentLongFormReports = longformModule.getRecentLongFormReports;
  LongFormReport = longformModule.LongFormReport;
} catch { /* Module not available */ }

try {
  const ragModule = require('./rag-system');
  queryRAG = ragModule.queryRAG;
  formatRAGResultsForPrompt = ragModule.formatRAGResultsForPrompt;
  RAGQueryResult = ragModule.RAGQueryResult;
} catch { /* Module not available */ }

try {
  const structuredModule = require('./structured-intel');
  loadStructuredIntelligence = structuredModule.loadStructuredIntelligence;
  StructuredIntelligence = structuredModule.StructuredIntelligence;
} catch { /* Module not available */ }

// OpenTimestamps calendar URLs
const OTS_CALENDARS = [
  'https://a.pool.opentimestamps.org',
  'https://b.pool.opentimestamps.org'
];

// ============================================================
// ASCII VISUALIZATION HELPERS
// ============================================================

/**
 * Generate ASCII sparkline for probability trend
 */
function generateSparkline(values: number[], width: number = 20): string {
  if (values.length === 0) return '─'.repeat(width);
  
  const blocks = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  
  // Sample values to fit width
  const step = Math.max(1, Math.floor(values.length / width));
  const sampled = [];
  for (let i = 0; i < values.length; i += step) {
    sampled.push(values[i]);
  }
  
  return sampled.map(v => {
    const normalized = (v - min) / range;
    const index = Math.min(blocks.length - 1, Math.floor(normalized * blocks.length));
    return blocks[index];
  }).join('');
}

/**
 * Generate horizontal bar chart
 */
function generateBar(value: number, maxValue: number = 100, width: number = 20, filled: string = '█', empty: string = '░'): string {
  const percentage = Math.min(1, Math.max(0, value / maxValue));
  const filledCount = Math.round(percentage * width);
  return filled.repeat(filledCount) + empty.repeat(width - filledCount);
}

/**
 * Generate comparison bars for AIE vs Polymarket
 */
function generateComparisonChart(aieProb: number, polyProb: number): string {
  const width = 25;
  const aieBar = generateBar(aieProb, 100, width);
  const polyBar = generateBar(polyProb, 100, width);
  const diff = aieProb - polyProb;
  const diffStr = diff > 0 ? `+${diff}%` : `${diff}%`;
  const diffIndicator = diff > 5 ? '▲' : diff < -5 ? '▼' : '◆';
  
  return `
┌─────────────────────────────────────────┐
│ PROBABILITY COMPARISON                  │
├─────────────────────────────────────────┤
│ AIE:  ${aieProb.toString().padStart(3)}% │${aieBar}│
│ POLY: ${polyProb.toString().padStart(3)}% │${polyBar}│
├─────────────────────────────────────────┤
│ Divergence: ${diffStr.padStart(5)} ${diffIndicator}                     │
└─────────────────────────────────────────┘`.trim();
}

/**
 * Generate confidence meter
 */
function generateConfidenceMeter(confidence: string): string {
  const levels: Record<string, number> = { 'low': 1, 'medium': 2, 'high': 3 };
  const level = levels[confidence.toLowerCase()] || 1;
  const indicators = ['○', '◐', '●'];
  
  return [1, 2, 3].map(i => i <= level ? '●' : '○').join(' ');
}

/**
 * Generate stance indicator
 */
function generateStanceIndicator(stance: string, probability: number): string {
  const arrow = probability > 65 ? '►►' : probability > 55 ? '►' : probability < 35 ? '◄◄' : probability < 45 ? '◄' : '◆';
  const label = stance === 'YES_LEAN' ? 'YES' : stance === 'NO_LEAN' ? 'NO' : 'NEUTRAL';
  return `${arrow} ${label}`;
}

/**
 * Generate mini trend with direction
 */
function generateTrendIndicator(current: number, previous: number | null): string {
  if (previous === null) return '─── NEW';
  const diff = current - previous;
  if (Math.abs(diff) < 2) return '─── STABLE';
  if (diff > 10) return '▲▲▲ SURGE';
  if (diff > 5) return '▲▲  UP';
  if (diff > 0) return '▲   RISING';
  if (diff < -10) return '▼▼▼ DROP';
  if (diff < -5) return '▼▼  DOWN';
  return '▼   FALLING';
}

/**
 * Generate scenario probability bars
 */
function generateScenarioBars(scenarios: Array<{scenario?: string; probability?: string}>): string {
  if (!scenarios || scenarios.length === 0) return '';
  
  const lines: string[] = ['┌─ SCENARIOS ─────────────────────────────┐'];
  
  for (const s of scenarios.slice(0, 3)) {
    const prob = parseInt(s.probability || '0') || 0;
    const bar = generateBar(prob, 100, 15);
    const label = (s.scenario || 'Unknown').substring(0, 12).padEnd(12);
    lines.push(`│ ${label} ${prob.toString().padStart(3)}% │${bar}│`);
  }
  
  lines.push('└─────────────────────────────────────────┘');
  return lines.join('\n');
}

/**
 * Generate full ASCII dashboard for assessment
 */
function generateDashboard(
  assessment: any, 
  polyProb: number = 50, 
  previousProb: number | null = null,
  historicalProbs: number[] = []
): string {
  const aieProb = assessment.probability || 50;
  const confidence = assessment.confidence || 'medium';
  const stance = assessment.stance || 'NEUTRAL';
  
  // Build sparkline from historical data
  const sparklineData = [...historicalProbs, aieProb];
  const sparkline = generateSparkline(sparklineData, 30);
  
  // NEW: Use pricing utility for proper comparison
  // Note: aieProb is 0-100, polyProb is 0-100 in this context
  const pricing = classifyPricing(aieProb, polyProb / 100);
  const pricingText = getPricingDisplayText(pricing.signal);
  const pricingEmoji = getPricingEmoji(pricing.signal);
  const diffStr = pricing.deltaPP > 0 ? `+${pricing.deltaPP}` : `${pricing.deltaPP}`;
  
  const dashboard = `
╔══════════════════════════════════════════════════════════════╗
║           AIE INTELLIGENCE ASSESSMENT                         ║
╠══════════════════════════════════════════════════════════════╣
║                                                              ║
║  PROBABILITY: ${aieProb.toString().padStart(3)}%  ${generateBar(aieProb, 100, 25)}      ║
║  CONFIDENCE:  ${generateConfidenceMeter(confidence)}   (${confidence.toUpperCase().padEnd(6)})                  ║
║  STANCE:      ${generateStanceIndicator(stance, aieProb).padEnd(15)}                        ║
║  TREND:       ${generateTrendIndicator(aieProb, previousProb).padEnd(15)}                        ║
║                                                              ║
╠══════════════════════════════════════════════════════════════╣
║  30-DAY TREND                                                ║
║  ${sparkline.padEnd(54)} ║
║  0%                              100%                        ║
╠══════════════════════════════════════════════════════════════╣
║                                                              ║
║  AIE vs POLYMARKET                                           ║
║  AIE:  ${aieProb.toString().padStart(3)}% │${generateBar(aieProb, 100, 30)}│             ║
║  POLY: ${polyProb.toString().padStart(3)}% │${generateBar(polyProb, 100, 30)}│             ║
║  DIFF: ${diffStr.padStart(4)}% ${pricingEmoji} ${pricingText.padEnd(10)}                              ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
`.trim();

  return dashboard;
}

/**
 * Generate compact ASCII summary
 */
function generateCompactSummary(aieProb: number, polyProb: number, confidence: string, stance: string): string {
  // Use pricing utility for proper comparison
  // Note: aieProb is 0-100, polyProb is 0-100 in this context  
  const pricing = classifyPricing(aieProb, polyProb / 100);
  const diffStr = pricing.deltaPP > 0 ? `+${pricing.deltaPP}` : `${pricing.deltaPP}`;
  const bar = generateBar(aieProb, 100, 10);
  const confDots = generateConfidenceMeter(confidence);
  const pricingText = getPricingDisplayText(pricing.signal);
  
  return `[${bar}] ${aieProb}% (${diffStr} vs PM, ${pricingText}) | ${confDots} | ${stance}`;
}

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

const CalibrationAdjustmentSchema = z.object({
  factor: z.string(),
  adjustment: z.number(),
  reasoning: z.string()
});

const CalibrationBreakdownSchema = z.object({
  baseline: z.number(),
  adjustments: z.array(CalibrationAdjustmentSchema).default([]),
  historicalAnalog: z.string().optional(),
  polymarketDrift: z.number(),
  driftExplanation: z.string().optional(),
  calculationSummary: z.string().optional().default('')
}).passthrough();

const DeepAssessmentSchema = z.object({
  probability: coerceProbability,
  confidence: coerceConfidence,
  stance: coerceStance,
  bluf: z.string().min(1),
  calibrationBreakdown: CalibrationBreakdownSchema.optional(),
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

// Map assessment regions to force balance matchup keys
const REGION_MATCHUPS_MAP: Record<string, string> = {
  'ukraine': 'ukraine',
  'gaza': 'iran_israel', 
  'israel': 'iran_israel',
  'iran': 'iran_israel',
  'china': 'taiwan',
  'korea': 'korea',
  'yemen': 'gulf'
};

// ============================================================
// INTERNAL: Fetch World Model data for a region
// ============================================================
async function fetchWorldModel(region: string): Promise<{
  actors: any;
  indicators: any;
  scenarios: any;
  summary: string;
}> {
  const { getFirestore } = await import('firebase-admin/firestore');
  const firestore = getFirestore();
  
  const result = {
    actors: null as any,
    indicators: null as any,
    scenarios: null as any,
    summary: ''
  };
  
  try {
    // Fetch each world model component
    const [actorsDoc, indicatorsDoc, scenariosDoc] = await Promise.all([
      firestore.doc(`worldModels/${region}/files/actors`).get(),
      firestore.doc(`worldModels/${region}/files/indicators`).get(),
      firestore.doc(`worldModels/${region}/files/scenarios`).get()
    ]);
    
    if (actorsDoc.exists) result.actors = actorsDoc.data();
    if (indicatorsDoc.exists) result.indicators = indicatorsDoc.data();
    if (scenariosDoc.exists) result.scenarios = scenariosDoc.data();
    
    // Build summary for prompt
    let summary = '';
    
    // Key actors
    if (result.actors?.keyActors) {
      summary += '**KEY ACTORS:**\n';
      for (const [name, actor] of Object.entries(result.actors.keyActors).slice(0, 5)) {
        const a = actor as any;
        summary += `- ${name}: ${a.objectives?.slice(0, 2).join(', ') || 'objectives unknown'}\n`;
      }
      summary += '\n';
    }
    
    // Key indicators
    if (result.indicators) {
      summary += '**CURRENT INDICATORS:**\n';
      const cats = ['political', 'military', 'economic', 'social'];
      for (const cat of cats) {
        if (result.indicators[cat]) {
          const items = Object.entries(result.indicators[cat]).slice(0, 2);
          for (const [key, ind] of items) {
            const i = ind as any;
            if (i.score !== undefined) {
              summary += `- ${key}: ${i.score}/10 (${i.trend || 'stable'})\n`;
            }
          }
        }
      }
      summary += '\n';
    }
    
    // Active scenarios
    if (result.scenarios?.scenarios) {
      summary += '**SCENARIO PROBABILITIES:**\n';
      const activeScenarios = Object.entries(result.scenarios.scenarios)
        .filter(([_, s]: [string, any]) => s.probability > 5)
        .sort((a: any, b: any) => b[1].probability - a[1].probability)
        .slice(0, 4);
      
      for (const [name, scenario] of activeScenarios) {
        const s = scenario as any;
        summary += `- ${name}: ${s.probability}% (${s.timeframe || 'ongoing'})\n`;
      }
    }
    
    result.summary = summary;
    
  } catch (err: any) {
    logger.warn(`Could not fetch world model for ${region}:`, err.message);
  }
  
  return result;
}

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
  
  // Extract key entities from question (names, countries, specific terms)
  const keyEntities = extractKeyEntities(question);
  
  // Extract keywords from question for relevance matching
  const questionLower = question.toLowerCase();
  const keywords = questionLower
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w: string) => w.length > 3);
  
  // Score by relevance - STRICTER FILTERING
  packets = packets.map(p => {
    const text = ((p.summary || '') + ' ' + (p.fullText || '')).toLowerCase();
    let relevance = 0;
    let entityMatches = 0;
    
    // Check for key entity matches (weighted heavily)
    for (const entity of keyEntities) {
      if (text.includes(entity.toLowerCase())) {
        entityMatches += 2;
      }
    }
    
    // Check keyword matches
    for (const keyword of keywords) {
      if (text.includes(keyword)) relevance += 1;
    }
    
    // Total relevance score
    const totalRelevance = relevance + entityMatches;
    
    return { ...p, relevance: totalRelevance, entityMatches };
  });
  
  // FILTER OUT irrelevant packets (must have at least 1 entity match OR 2+ keyword matches)
  packets = packets.filter(p => p.entityMatches > 0 || p.relevance >= 2);
  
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
 * Extract key entities (names, countries, organizations) from a question
 */
function extractKeyEntities(question: string): string[] {
  const entities: string[] = [];
  
  // Common geopolitical entities to look for
  const knownEntities = [
    'Putin', 'Zelensky', 'Biden', 'Trump', 'Xi', 'Netanyahu', 'Assad', 'Khamenei',
    'Russia', 'Ukraine', 'China', 'Taiwan', 'Israel', 'Gaza', 'Hamas', 'Iran', 'Syria',
    'NATO', 'EU', 'UN', 'Hezbollah', 'Wagner', 'Kremlin', 'Pentagon',
    'Moscow', 'Kyiv', 'Beijing', 'Tehran', 'Jerusalem', 'Damascus',
    'ceasefire', 'invasion', 'nuclear', 'sanctions', 'election'
  ];
  
  const questionLower = question.toLowerCase();
  
  for (const entity of knownEntities) {
    if (questionLower.includes(entity.toLowerCase())) {
      entities.push(entity);
    }
  }
  
  // Also extract capitalized words (likely proper nouns)
  const capitalizedWords = question.match(/[A-Z][a-z]{2,}/g) || [];
  for (const word of capitalizedWords) {
    if (!entities.includes(word) && word.length > 2) {
      entities.push(word);
    }
  }
  
  return entities;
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
 * Format long-form think tank reports for prompt injection
 * Selects most relevant chunks based on question keywords
 */
function formatLongFormIntelForPrompt(reports: any[], question: string): string {
  if (!reports || reports.length === 0) {
    return '';
  }
  
  const sections: string[] = [];
  
  // Extract question keywords for relevance matching
  const questionWords = question.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 3);
  
  for (const report of reports) {
    const age = Math.round((Date.now() - report.fetchedAt) / (1000 * 60 * 60));
    const ageStr = age < 24 ? `${age}h ago` : `${Math.round(age / 24)}d ago`;
    
    sections.push(`\n📊 ${report.source} (${Math.round(report.sourceReliability * 100)}% reliable, ${ageStr})`);
    sections.push(`Title: ${report.title}`);
    
    if (report.chunks && report.chunks.length > 0) {
      // Score chunks by relevance to question
      const scoredChunks = report.chunks.map(chunk => {
        const chunkLower = chunk.text.toLowerCase();
        let score = 0;
        for (const word of questionWords) {
          if (chunkLower.includes(word)) score += 1;
        }
        // Boost key sections
        const sectionLower = chunk.section.toLowerCase();
        if (sectionLower.includes('key') || sectionLower.includes('assessment') || 
            sectionLower.includes('conclusion') || sectionLower.includes('takeaway')) {
          score += 2;
        }
        return { chunk, score };
      });
      
      // Sort by relevance and take top 3 chunks
      scoredChunks.sort((a, b) => b.score - a.score);
      const topChunks = scoredChunks.slice(0, 3);
      
      for (const { chunk } of topChunks) {
        // Truncate to ~600 chars per chunk to fit token limits
        const truncatedText = chunk.text.length > 600 
          ? chunk.text.substring(0, 600) + '...'
          : chunk.text;
        sections.push(`\n[${chunk.section}]\n${truncatedText}`);
      }
    } else if (report.fullText) {
      // Fallback: use truncated full text
      sections.push(report.fullText.substring(0, 1500) + '...');
    }
    
    // Add key entities if available
    if (report.keyEntities && report.keyEntities.length > 0) {
      sections.push(`Key entities: ${report.keyEntities.slice(0, 10).join(', ')}`);
    }
    
    sections.push('---');
  }
  
  return sections.join('\n');
}

/**
 * Generate deep assessment internally - MATCHES ORIGINAL JS OUTPUT FORMAT
 */
async function generateDeepAssessmentInternal(
  market: any, 
  region: string, 
  openai: any, 
  intelPackets: any[] | null = null,
  ragKeys?: { openaiKey: string; pineconeKey: string }
): Promise<any> {
  // ═══════════════════════════════════════════════════════════════════════════
  // DEPRECATION WARNING: This function uses OpenAI which is BLOCKED
  // ═══════════════════════════════════════════════════════════════════════════
  logger.error('[DEPRECATED] generateDeepAssessmentInternal uses OpenAI/GPT-4o which is BLOCKED');
  logger.error('[DEPRECATED] Use deep-assessment-v4.ts (Gemini-based) instead');
  
  // MODEL ENFORCEMENT: Block OpenAI usage for belief-layer operations
  throw new ModelEnforcementError(
    'BLOCKED: This legacy assessment function uses OpenAI/GPT-4o which is no longer permitted for belief-layer operations. ' +
    'Only Gemini Pro / Gemini 2.x may compute probabilities. ' +
    'Please use the /deepAssessV4 endpoint instead.',
    'gpt-4o',
    'generateDeepAssessmentInternal'
  );
  
  // The code below is now unreachable but preserved for reference
  // ═══════════════════════════════════════════════════════════════════════════
  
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

  // Fetch long-form expert analysis from think tanks (recent reports)
  let longFormSection = '';
  try {
    const longFormReports = await getRecentLongFormReports(region, 3);
    if (longFormReports && longFormReports.length > 0) {
      longFormSection = formatLongFormIntelForPrompt(longFormReports, question);
    }
  } catch (error) {
    logger.warn('Failed to fetch long-form intel:', error);
  }

  // Fetch historical intelligence via RAG (vector search)
  let ragSection = '';
  if (ragKeys?.openaiKey && ragKeys?.pineconeKey) {
    try {
      logger.info(`Querying RAG for: "${question.substring(0, 50)}..."`);
      const ragResults = await queryRAG(
        question,
        region,
        15, // Top 15 most relevant chunks from history
        ragKeys.openaiKey,
        ragKeys.pineconeKey
      );
      
      if (ragResults && ragResults.chunks.length > 0) {
        ragSection = formatRAGResultsForPrompt(ragResults);
        logger.info(`RAG returned ${ragResults.chunks.length} relevant chunks in ${ragResults.queryTimeMs}ms`);
      }
    } catch (error) {
      logger.warn('RAG retrieval failed (non-fatal):', error);
    }
  }

  // Load structured intelligence data (actors, indicators, timelines, scenarios)
  let structuredIntel: any | null = null;
  try {
    structuredIntel = loadStructuredIntelligence(region);
    if (structuredIntel.actors || structuredIntel.indicators) {
      logger.info(`Loaded structured intel for ${region}: actors=${!!structuredIntel.actors}, indicators=${!!structuredIntel.indicators}, timeline=${!!structuredIntel.timeline}, scenarios=${!!structuredIntel.scenarios}`);
    }
  } catch (error) {
    logger.warn('Failed to load structured intelligence (non-fatal):', error);
  }

  // ============================================================
  // NEW: Fetch Military Balance, Force Balance, Classified Intel
  // ============================================================
  
  // Fetch Military Balance context (quantitative data)
  let militaryContext = '';
  try {
    const mbData = await getMilitaryContext(region, question);
    if (mbData.summary) {
      militaryContext = mbData.summary;
      logger.info(`Loaded military context for ${region}`);
    }
  } catch (error) {
    logger.warn('Failed to fetch military context (non-fatal):', error);
  }

  // Fetch Force Balance synthesis (qualitative analysis)
  let forceBalanceContext = '';
  const forceBalanceKey = REGION_MATCHUPS_MAP[region];
  if (forceBalanceKey && REGIONAL_MATCHUPS[forceBalanceKey]) {
    try {
      const matchup = REGIONAL_MATCHUPS[forceBalanceKey];
      const forceBalance = await synthesizeForceBalance(forceBalanceKey, matchup.sideA, matchup.sideB);
      forceBalanceContext = `Overall Balance: ${forceBalance.qualitativeBalance.replace(/_/g, ' ')}
Assessment: ${forceBalance.overallAssessment}
Key Factors: ${forceBalance.keyFactors.slice(0, 3).join('; ')}
Caveats: ${forceBalance.caveats.slice(0, 2).join('; ')}`;
      logger.info(`Loaded force balance synthesis for ${region}: ${forceBalance.qualitativeBalance}`);
    } catch (error) {
      logger.warn('Failed to fetch force balance (non-fatal):', error);
    }
  }

  // Fetch World Model data (Firestore-based)
  let worldModelContext = '';
  try {
    const worldModel = await fetchWorldModel(region);
    if (worldModel.summary) {
      worldModelContext = worldModel.summary;
      logger.info(`Loaded world model for ${region}`);
    }
  } catch (error) {
    logger.warn('Failed to fetch world model (non-fatal):', error);
  }

  // Fetch classified intel from new ingestion system
  let classifiedIntelSection = '';
  try {
    const { getFirestore } = await import('firebase-admin/firestore');
    const firestore = getFirestore();
    const classifiedIntel = await getRecentIntel(region, firestore, { limit: 5, minTier: 1 });
    if (classifiedIntel.length > 0) {
      classifiedIntelSection = classifiedIntel.map((ci, i) => {
        const urgencyTag = ci.urgency === 'high' || ci.urgency === 'critical' ? ' [HIGH URGENCY]' : '';
        return `[C${i+1}] ${ci.sourceName} (Tier ${ci.tier}, ${(ci.reliability * 100).toFixed(0)}% reliable)${urgencyTag}:\n${ci.summary || ci.text?.slice(0, 300)}`;
      }).join('\n\n');
      logger.info(`Loaded ${classifiedIntel.length} classified intel packets for ${region}`);
    }
  } catch (error) {
    logger.warn('Failed to fetch classified intel (non-fatal):', error);
  }

  // Combine all military/strategic context
  const hasMilitaryContext = militaryContext || forceBalanceContext || worldModelContext;

  // Build structured data sections
  const structuredActors = structuredIntel?.formatted.actors || '';
  const structuredIndicators = structuredIntel?.formatted.indicators || '';
  const structuredTimeline = structuredIntel?.formatted.timeline || '';
  const structuredScenarios = structuredIntel?.formatted.scenarios || '';
  const hasStructuredData = structuredActors || structuredIndicators || structuredTimeline || structuredScenarios;

  // Extract baseline probability from scenarios if available
  const baselineProbability = structuredIntel?.scenarios?.weightedProbability?.result 
    ? Math.round(structuredIntel.scenarios.weightedProbability.result * 100)
    : null;

  // PROMPT WITH CALIBRATION FRAMEWORK - Enforces math-first approach
 const prompt = `You are AIE (Altai Intelligence Engine), an expert geopolitical forecasting analyst.
You produce CALIBRATED probability assessments using a structured methodology.

═══════════════════════════════════════════════════════════════════
WRITING STYLE (MANDATORY - Apply to ALL text fields)
═══════════════════════════════════════════════════════════════════

Write like a professional intelligence analyst:

1. ACTIVE VOICE: "Russia deployed troops" not "troops were deployed"
2. DIRECT & CONCISE: Lead with conclusion. One idea per sentence. Cut filler words.
3. SIMPLE WORDS: "shows" not "demonstrates", "use" not "utilize", "because" not "due to the fact that"
4. BE SPECIFIC: "lost 47 tanks" not "suffered significant losses"
5. SHORT SENTENCES: Under 25 words. Start with subject, not "There is" or "It is"

BAD: "The probability of a Russia-Ukraine ceasefire in 2025 is assessed at 18%, reflecting a complex geopolitical environment with both opportunities and challenges."

GOOD: "We assess 18% chance of ceasefire in 2025. Military intensity stays high, but Trump's election opens a narrow diplomatic window. Russia shows no pause in operations."

MARKET: "${question}"
REGION: ${region}
POLYMARKET PRICE: ${polyProb}% YES
${baselineProbability !== null ? `SCENARIO BASELINE PROBABILITY: ${baselineProbability}%` : ''}
${aieProb !== 50 ? `PREVIOUS AIE ASSESSMENT: ${aieProb}%` : ''}

${hasStructuredData ? `═══════════════════════════════════════════════════════════════════
STRUCTURED INTELLIGENCE DATA (Curated Expert Analysis)
═══════════════════════════════════════════════════════════════════

${structuredActors ? `--- KEY ACTORS ---\n${structuredActors}\n\n` : ''}${structuredIndicators ? `--- QUANTIFIED INDICATORS ---\n${structuredIndicators}\n\n` : ''}${structuredTimeline ? `--- EVENT TIMELINE ---\n${structuredTimeline}\n\n` : ''}${structuredScenarios ? `--- SCENARIO FRAMEWORK ---\n${structuredScenarios}` : ''}` : ''}

═══════════════════════════════════════════════════════════════════
HISTORICAL INTELLIGENCE (RAG Retrieval from ISW/RUSI/CSIS Archives)
═══════════════════════════════════════════════════════════════════
${ragSection || 'No historical intelligence retrieved.'}

═══════════════════════════════════════════════════════════════════
RECENT EXPERT ANALYSIS (Think Tank Reports - Last 7 Days)
═══════════════════════════════════════════════════════════════════
${longFormSection || 'No recent think tank analysis available.'}

═══════════════════════════════════════════════════════════════════
RECENT OSINT INTELLIGENCE (${intelPackets.length} sources, avg reliability: ${(avgReliability * 100).toFixed(0)}%)
═══════════════════════════════════════════════════════════════════
${intelSection}

${classifiedIntelSection ? `═══════════════════════════════════════════════════════════════════
CLASSIFIED INTEL (High-Confidence Sources)
═══════════════════════════════════════════════════════════════════
${classifiedIntelSection}

` : ''}${hasMilitaryContext ? `═══════════════════════════════════════════════════════════════════
MILITARY & STRATEGIC CONTEXT
═══════════════════════════════════════════════════════════════════
${militaryContext ? `--- MILITARY BALANCE (IISS) ---\n${militaryContext}\n\n` : ''}${forceBalanceContext ? `--- FORCE BALANCE SYNTHESIS ---\n${forceBalanceContext}\n\n` : ''}${worldModelContext ? `--- WORLD MODEL DATA ---\n${worldModelContext}` : ''}
` : ''}═══════════════════════════════════════════════════════════════════
🧠 CALIBRATION RULES (MANDATORY - FOLLOW EXACTLY)
═══════════════════════════════════════════════════════════════════

You MUST produce a calibrated probability using this exact methodology:

1. START WITH BASELINE
   ${baselineProbability !== null ? `Your starting point is the scenario-weighted baseline: ${baselineProbability}%` : 'Use 50% as default baseline if no scenario data.'}
   Do NOT ignore this baseline. All adjustments are relative to it.

2. APPLY INDICATOR ADJUSTMENTS (cite specific indicators)
   - Political indicators → adjust by ±5-10 percentage points (pp)
   - Economic indicators → adjust by ±2-6 pp
   - Military indicators → adjust by ±10-20 pp
   - Security/humanitarian indicators → adjust by ±2-5 pp
   
   Rule: If indicators ALIGN with baseline → small adjustment
         If indicators CONTRADICT baseline → larger adjustment
   
   Example: "Military stalemate score = 72% (stable) → -6pp"

3. HISTORICAL ANALOG CHECK
   Compare to historically similar situations. 
   Example: "High-intensity conflicts rarely produce ceasefires within 12 months (<10% historically) → -3pp"

4. POLYMARKET DRIFT CHECK
   Current Polymarket: ${polyProb}%
   If your probability differs from Polymarket by >15pp, you MUST explain why in driftExplanation.
   Do NOT blindly follow market sentiment, but justify divergence.

5. FINAL CALCULATION
   Your final probability = baseline + Σ(indicator adjustments) + historical adjustment
   
   Example calculation:
   Baseline: 14%
   Military (high intensity): -6pp
   Political (regime misalignment): -3pp  
   Diplomatic (Western pressure): +2pp
   Historical analog: -2pp
   Final: 14 - 6 - 3 + 2 - 2 = 5%

CRITICAL INSTRUCTIONS:
${hasStructuredData ? `- USE the structured intelligence data as your PRIMARY framework
- Reference ONLY actors from the KEY ACTORS list
- Ground adjustments in QUANTIFIED INDICATORS` : ''}
- Your bluf MUST include the calibration math: "Starting from X% baseline, adjusted by..."
- SHOW YOUR WORK in calibrationBreakdown
- ONLY reference actors and events from provided intelligence
- Do NOT produce generic narrative assessments

Return JSON with this EXACT structure:
{
  "probability": <final calibrated probability 0-100>,
  "confidence": "low" | "medium" | "high",
  "stance": "YES_LEAN" | "NO_LEAN" | "NEUTRAL",
  "calibrationBreakdown": {
    "baseline": ${baselineProbability !== null ? baselineProbability : 50},
    "adjustments": [
      {"factor": "indicator/event name", "adjustment": <+/- pp as number>, "reasoning": "brief explanation"},
      {"factor": "another factor", "adjustment": <+/- pp>, "reasoning": "explanation"}
    ],
    "historicalAnalog": "description of similar historical cases and adjustment applied",
    "polymarketDrift": <difference from polymarket as number>,
    "driftExplanation": "why AIE differs from market (required if |drift| > 15pp)",
    "calculationSummary": "baseline + adjustments = final (show the math)"
  },
  "bluf": "5-6 sentences starting with 'Starting from the X% scenario baseline...' explaining calibrated reasoning and key adjustments",
  "keyEvidence": ["evidence point 1 with source (2-3 sentences)", "point 2", "point 3", "point 4", "point 5"],
  "drivers": ["driver 1 explaining mechanism and pp impact", "driver 2", "driver 3"],
  "risks": ["risk 1 with potential pp impact if realized", "risk 2", "risk 3"],
  "conflictingInfo": ["contradictions in intel with explanation"],
  "timeline": "assessment of timing, key dates, tempo",
  "keyActors": ["actor 1: role and influence", "actor 2: role"],
  "informationGaps": ["gap 1 and why it matters", "gap 2"],
  "indicatorsToWatch": ["indicator 1 to monitor", "indicator 2", "indicator 3"],
  "alternativeScenarios": [
    {"scenario": "bull case", "probability": "X%", "triggers": ["trigger 1", "trigger 2", "trigger 3"]},
    {"scenario": "bear case", "probability": "X%", "triggers": ["trigger 1", "trigger 2", "trigger 3"]}
  ],
  "sourceAssessment": "assessment of intelligence quality and reliability",
  "model": "gpt-4o",
  "timestamp": ${Date.now()}
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { 
          role: "system", 
          content: "You are a geopolitical analyst. Always respond with valid JSON only. No markdown, no explanation, just the JSON object. Provide DETAILED analysis with multiple sentences per field. Only reference actors and events from the provided intelligence." 
        },
        { role: "user", content: prompt }
      ],
      temperature: 0.3,
      max_tokens: 4000,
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
    
    // Fetch historical probabilities for trend visualization
    const db = getDb();
    let historicalProbs: number[] = [];
    let previousProb: number | null = null;
    
    try {
      // Get previous assessment
      const prevAssessmentSnap = await db.ref(`polymarketMarkets/${region}/${market.conditionId || market.slug}/deepAssessment/probability`).once('value');
      if (prevAssessmentSnap.exists()) {
        previousProb = prevAssessmentSnap.val();
      }
      
      // Get assessment history (last 30 entries)
      const historySnap = await db.ref(`assessmentHistory/${region}/${market.conditionId || market.slug}`)
        .orderByChild('timestamp')
        .limitToLast(30)
        .once('value');
      
      if (historySnap.exists()) {
        const history = historySnap.val();
        historicalProbs = Object.values(history)
          .map((h: any) => h.probability)
          .filter((p): p is number => typeof p === 'number');
      }
    } catch (err) {
      logger.warn('Could not fetch historical data for ASCII viz:', err);
    }
    
    // Generate ASCII visualizations
    const asciiDashboard = generateDashboard(validated, polyProb, previousProb, historicalProbs);
    const asciiCompact = generateCompactSummary(validated.probability, polyProb, validated.confidence, validated.stance);
    const asciiComparison = generateComparisonChart(validated.probability, polyProb);
    const asciiScenarios = validated.alternativeScenarios ? generateScenarioBars(validated.alternativeScenarios) : '';
    
    return {
      ...validated,
      timestamp: Date.now(),
      model: "gpt-4o",
      // ASCII Visualizations
      ascii: {
        dashboard: asciiDashboard,
        compact: asciiCompact,
        comparison: asciiComparison,
        scenarios: asciiScenarios,
        sparkline: generateSparkline([...historicalProbs, validated.probability], 30),
        trend: generateTrendIndicator(validated.probability, previousProb)
      },
      // Track what contributed (these get removed before saving)
      _contributingPackets: packetIds,
      _contributingSources: sourceNames,
      _avgSourceReliability: avgReliability,
      _intelCount: intelPackets.length,
      _polymarketProb: polyProb,
      _previousProb: previousProb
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
    
    // ═══════════════════════════════════════════════════════════════════════
    // TEMPORAL VALIDITY GUARD - MUST RUN BEFORE ANY LLM INVOCATION
    // ═══════════════════════════════════════════════════════════════════════
    const temporalCheck = checkTemporalValidity({
      question: market.question,
      endDate: market.endDate,
      id: marketId,
      slug: market.slug
    });

    if (!temporalCheck.canProceed) {
      logger.warn(`[deepAssessMarket] Market ${marketId} failed temporal validity: ${temporalCheck.status}`);
      res.status(400).json(createPastDatedMarketResponse(temporalCheck, {
        id: marketId,
        slug: market.slug,
        question: market.question
      }));
      return;
    }
    // ═══════════════════════════════════════════════════════════════════════
    
    // DEPRECATION: This endpoint uses OpenAI which is now BLOCKED
    // Redirect users to deep-assessment-v4 endpoint
    logger.warn(`[DEPRECATED] deepAssessMarket endpoint called - OpenAI is blocked`);
    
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
    
    // Sync to assessment node for frontend compatibility
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/probability`).set(deepAssessment.probability);
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/confidence`).set(deepAssessment.confidence);
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/summary`).set(deepAssessment.bluf || deepAssessment.summary);
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/generatedAt`).set(deepAssessment.timestamp || Date.now());
    
    // Store in assessment history for trend visualization
    await db.ref(`assessmentHistory/${region}/${marketId}`).push({
      probability: deepAssessment.probability,
      confidence: deepAssessment.confidence,
      stance: deepAssessment.stance,
      timestamp: deepAssessment.timestamp || Date.now()
    });
    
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
    // Handle specific error types
    if (error instanceof ModelEnforcementError) {
      logger.error("[BLOCKED] OpenAI model usage blocked:", error.message);
      res.status(403).json({
        ok: false,
        error: error.message,
        code: error.code,
        redirect: '/api/deepAssessV4',
        message: 'This endpoint is deprecated. Please use /api/deepAssessV4 (Gemini-based) instead.'
      });
      return;
    }
    
    logger.error("Deep assessment error:", error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get deep assessment (cached for public, generate for admin)
// ============================================================
export const getDeepAssessment = onRequest({
  cors: true,
  secrets: [OPENAI_API_KEY],
  timeoutSeconds: 120,
  memory: '1GiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // V1 PRO ENFORCEMENT: Require active subscription
  // ═══════════════════════════════════════════════════════════════════════
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authorization required', message: 'Missing Bearer token' });
    return;
  }
  
  let uid: string;
  try {
    const { getAuth } = await import('firebase-admin/auth');
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await getAuth().verifyIdToken(token);
    uid = decodedToken.uid;
  } catch (error) {
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid or expired token' });
    return;
  }
  
  const subscriptionCheck = await checkActiveSubscription(uid);
  if (!subscriptionCheck.authorized) {
    logger.warn('[getDeepAssessment] Pro access denied', { uid, status: subscriptionCheck.status });
    res.status(403).json({
      error: 'Subscription required',
      message: 'Active Pro subscription required for deep assessments',
      subscriptionStatus: subscriptionCheck.status
    });
    return;
  }
  // ═══════════════════════════════════════════════════════════════════════
  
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
    
    // ═══════════════════════════════════════════════════════════════════════
    // TEMPORAL VALIDITY GUARD - Check before returning or generating
    // ═══════════════════════════════════════════════════════════════════════
    const temporalCheck = checkTemporalValidity({
      question: market.question,
      endDate: market.endDate,
      id: marketId as string,
      slug: market.slug
    });

    if (!temporalCheck.canProceed) {
      // Market window closed - can still return cached assessment with warning
      const existingDeep = market.deepAssessment;
      if (existingDeep) {
        logger.warn(`[getDeepAssessment] Market ${marketId} expired but has cached assessment`);
        res.json({
          ok: true,
          cached: true,
          expired: true,
          temporalStatus: temporalCheck.status,
          marketId,
          region,
          deepAssessment: existingDeep,
          warning: temporalCheck.reason
        });
        return;
      }
      
      // No cache and market expired
      res.status(400).json(createPastDatedMarketResponse(temporalCheck, {
        id: marketId as string,
        slug: market.slug,
        question: market.question
      }));
      return;
    }
    // ═══════════════════════════════════════════════════════════════════════
    
    // Check for existing assessment
    const existingDeep = market.deepAssessment;
    const isFresh = existingDeep?.timestamp && 
                    (Date.now() - existingDeep.timestamp) < (24 * 60 * 60 * 1000);
    
    // If cached exists and is fresh, return it
    if (existingDeep && isFresh && forceRefresh !== 'true') {
      res.json({
        ok: true,
        cached: true,
        marketId,
        region,
        deepAssessment: existingDeep
      });
      return;
    }
    
    // For generating new assessment, require admin
    const user = await requireAdminUser(req);
    
    if (!user) {
      // Not admin - return stale cache if exists, otherwise error
      if (existingDeep) {
        res.json({
          ok: true,
          cached: true,
          stale: true,
          marketId,
          region,
          deepAssessment: existingDeep
        });
        return;
      }
      
      res.status(403).json({ 
        ok: false,
        error: "No assessment available. Assessments are generated periodically by the system.",
        hint: "Check back later or contact admin"
      });
      return;
    }
    
    // Admin can generate new assessment
    const openai = getOpenAI();
    const deepAssessment = await generateDeepAssessmentInternal(market, region, openai);
    
    // Remove internal tracking fields
    delete deepAssessment._contributingPackets;
    delete deepAssessment._contributingSources;
    delete deepAssessment._avgSourceReliability;
    delete deepAssessment._intelCount;
    
    // CORRECT DB PATH
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(deepAssessment);
    
    // Sync to assessment node for frontend compatibility
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/probability`).set(deepAssessment.probability);
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/confidence`).set(deepAssessment.confidence);
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/summary`).set(deepAssessment.bluf || deepAssessment.summary);
    await db.ref(`polymarketMarkets/${region}/${marketId}/assessment/generatedAt`).set(deepAssessment.timestamp || Date.now());
    
    // Store in assessment history for trend visualization
    await db.ref(`assessmentHistory/${region}/${marketId}`).push({
      probability: deepAssessment.probability,
      confidence: deepAssessment.confidence,
      stance: deepAssessment.stance,
      timestamp: deepAssessment.timestamp || Date.now()
    });
    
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
    // Handle specific error types
    if (error instanceof ModelEnforcementError) {
      logger.error("[BLOCKED] OpenAI model usage blocked:", error.message);
      res.status(403).json({
        ok: false,
        error: error.message,
        code: error.code,
        redirect: '/api/deepAssessV4',
        message: 'This endpoint is deprecated for new assessments. Please use /api/deepAssessV4 (Gemini-based) instead.'
      });
      return;
    }
    
    logger.error("Get deep assessment error:", error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// SCHEDULED: Auto-generate deep assessments daily
// ============================================================
// DEPRECATED: This scheduled job uses OpenAI which is now BLOCKED
// Assessment generation should be done via deep-assessment-v4.ts (Gemini)
// This job is kept for reference but will not process any markets
export const autoGenerateDeepAssessments = onSchedule({
  schedule: "0 3 * * *",
  secrets: [OPENAI_API_KEY],
  timeoutSeconds: 1800,
  memory: "2GiB"
}, async (event) => {
  // ═══════════════════════════════════════════════════════════════════════════
  // DEPRECATION: This scheduled job is BLOCKED
  // OpenAI/GPT models cannot be used for belief-layer operations
  // Use the V4 assessment pipeline with Gemini instead
  // ═══════════════════════════════════════════════════════════════════════════
  logger.error("[DEPRECATED] autoGenerateDeepAssessments is BLOCKED - OpenAI cannot be used for assessments");
  logger.error("[DEPRECATED] Assessment generation should migrate to Gemini-based deep-assessment-v4");
  
  // Log deprecation stats but do not process any markets
  const stats = {
    message: 'DEPRECATED - OpenAI assessment path is blocked',
    recommendation: 'Migrate to V4 assessment pipeline (Gemini)',
    timestamp: Date.now(),
    processed: 0,
    skipped: 'all'
  };
  
  logger.info("autoGenerateDeepAssessments SKIPPED (deprecated)", stats);
  
  return; // Exit without processing
  
  // The code below is preserved for reference but unreachable
  // ═══════════════════════════════════════════════════════════════════════════
  
  logger.info("Starting auto deep assessment generation (batched)");
  
  const db = getDb();
  const openai = getOpenAI();
  const MARKETS_PER_REGION = 5;
  const STALE_THRESHOLD = 24 * 60 * 60 * 1000;
  
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const legacyStats = { total: 0, generated: 0, skipped: 0, errors: 0, byRegion: {} as any };
  
  // Collect all markets that need assessment
  const marketsToProcess: { market: any; region: string }[] = [];
  
  for (const region of ASSESSMENT_REGIONS) {
    legacyStats.byRegion[region] = { generated: 0, skipped: 0, errors: 0 };
    
    try {
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const marketsData = marketsSnap.val() || {};
      
      const markets = Object.entries(marketsData)
        .map(([id, m]: [string, any]) => ({ id, ...m }))
        .filter(m => !m.resolution)
        .sort((a, b) => (b.volume || 0) - (a.volume || 0))
        .slice(0, MARKETS_PER_REGION);
      
      for (const market of markets) {
        legacyStats.total++;
        
        const existingDeep = market.deepAssessment;
        const isFresh = existingDeep?.timestamp && 
                        (Date.now() - existingDeep.timestamp) < STALE_THRESHOLD;
        
        if (isFresh) {
          legacyStats.skipped++;
          legacyStats.byRegion[region].skipped++;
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
      
      // Sync to assessment node for frontend compatibility
      await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/probability`).set(deepAssessment.probability);
      await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/confidence`).set(deepAssessment.confidence);
      await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/summary`).set(deepAssessment.bluf || deepAssessment.summary);
      await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/generatedAt`).set(deepAssessment.timestamp || Date.now());
      
      // Store in assessment history for trend visualization
      await db.ref(`assessmentHistory/${region}/${market.id}`).push({
        probability: deepAssessment.probability,
        confidence: deepAssessment.confidence,
        stance: deepAssessment.stance,
        timestamp: deepAssessment.timestamp || Date.now()
      });
      
      // Auto-timestamp (non-blocking)
      autoTimestampAssessment(deepAssessment, region, market.id).catch(() => {});
      
      return { marketId: market.id, region };
    },
    { concurrency: 2, delayMs: 2000 }
  );
  
  // Count results
  for (const r of results) {
    if (r.error) {
      legacyStats.errors++;
      const region = (r.item as any).region;
      if (legacyStats.byRegion[region]) legacyStats.byRegion[region].errors++;
    } else {
      legacyStats.generated++;
      const region = (r.item as any).region;
      if (legacyStats.byRegion[region]) legacyStats.byRegion[region].generated++;
    }
  }
  
  logger.info("Auto deep assessment complete", legacyStats);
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
        
        // Sync to assessment node for frontend compatibility
        await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/probability`).set(deepAssessment.probability);
        await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/confidence`).set(deepAssessment.confidence);
        await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/summary`).set(deepAssessment.bluf || deepAssessment.summary);
        await db.ref(`polymarketMarkets/${region}/${market.id}/assessment/generatedAt`).set(deepAssessment.timestamp || Date.now());
        
        // Store in assessment history for trend visualization
        await db.ref(`assessmentHistory/${region}/${market.id}`).push({
          probability: deepAssessment.probability,
          confidence: deepAssessment.confidence,
          stance: deepAssessment.stance,
          timestamp: deepAssessment.timestamp || Date.now()
        });
        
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
    
    // ═══════════════════════════════════════════════════════════════════════════
    // RATE LIMIT CHECK (unchanged)
    // ═══════════════════════════════════════════════════════════════════════════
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
    
    // ═══════════════════════════════════════════════════════════════════════════
    // V1 HARDENING: Use internal markets/ collection
    // ═══════════════════════════════════════════════════════════════════════════
    
    // 1. Load all markets from internal collection
    const marketsSnap = await db.ref('markets').once('value');
    const allMarkets = marketsSnap.val() || {};
    
    // 2. Filter to active markets in requested region
    const candidateMarkets = Object.entries(allMarkets)
      .map(([id, m]: [string, any]) => ({ id, ...m }))
      .filter(m => m.status === 'active' && m.region === region);
    
    if (candidateMarkets.length === 0) {
      res.json({ 
        ok: true, 
        message: `No active markets found for region: ${region}`,
        region,
        marketsChecked: 0
      });
      return;
    }
    
    logger.info(`[testAssessment] Found ${candidateMarkets.length} active markets in ${region}`);
    
    // 3. Find first unassessed market
    let selectedMarket: any = null;
    
    for (const market of candidateMarkets) {
      const assessmentSnap = await db.ref(`assessments/${region}/${market.id}`).once('value');
      
      if (!assessmentSnap.exists()) {
        selectedMarket = market;
        break;
      }
    }
    
    if (!selectedMarket) {
      res.json({ 
        ok: true, 
        message: 'All markets already have assessments',
        region,
        marketsChecked: candidateMarkets.length
      });
      return;
    }
    
    logger.info(`[testAssessment] Selected unassessed market: ${selectedMarket.id}`);
    
    // ═══════════════════════════════════════════════════════════════════════════
    // V1 HARDENING: Run eligibility check
    // ═══════════════════════════════════════════════════════════════════════════
    
    const eligibility = await checkAssessmentEligibility(selectedMarket.id, region);
    
    logger.info(`[testAssessment] Eligibility check: ${eligibility.eligibleForAssessment ? 'PASS' : 'FAIL'}`, {
      marketId: selectedMarket.id,
      reason: eligibility.eligibilityReason,
      level: eligibility.allowedAssessmentLevel
    });
    
    if (!eligibility.eligibleForAssessment) {
      // Write skip record
      await writeSkipRecord(selectedMarket.id, region, eligibility);
      
      res.json({
        ok: true,
        status: 'skipped',
        region,
        marketId: selectedMarket.id,
        question: selectedMarket.question || selectedMarket.title,
        skipReason: eligibility.eligibilityReason,
        retryAfter: eligibility.retryAfter,
        message: `Market skipped due to ${eligibility.eligibilityReason}`,
        marketsChecked: candidateMarkets.length
      });
      return;
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // PROCEED WITH ASSESSMENT (original logic, updated paths)
    // ═══════════════════════════════════════════════════════════════════════════
    
    logger.info(`[testAssessment] Generating assessment for: ${selectedMarket.question || selectedMarket.title}`);
    
    // Generate assessment
    const deepAssessment = await generateDeepAssessmentInternal(
      selectedMarket, region, openai
    );
    
    // Remove internal fields
    delete (deepAssessment as any)._contributingPackets;
    delete (deepAssessment as any)._contributingSources;
    delete (deepAssessment as any)._avgSourceReliability;
    delete (deepAssessment as any)._intelCount;
    
    // Save to new assessments path
    await db.ref(`assessments/${region}/${selectedMarket.id}`).set({
      ...deepAssessment,
      marketId: selectedMarket.id,
      region,
      createdAt: Date.now()
    });
    
    // Also save to legacy path for backward compatibility
    if (selectedMarket.polymarketId) {
      await db.ref(`polymarketMarkets/${region}/${selectedMarket.polymarketId}/deepAssessment`).set(deepAssessment);
      await db.ref(`polymarketMarkets/${region}/${selectedMarket.polymarketId}/assessment`).set({
        probability: deepAssessment.probability,
        confidence: deepAssessment.confidence,
        summary: deepAssessment.bluf || deepAssessment.summary,
        generatedAt: deepAssessment.timestamp || Date.now()
      });
    }
    
    // Store in assessment history
    await db.ref(`assessmentHistory/${region}/${selectedMarket.id}`).push({
      probability: deepAssessment.probability,
      confidence: deepAssessment.confidence,
      stance: deepAssessment.stance,
      timestamp: deepAssessment.timestamp || Date.now()
    });
    
    // Auto-timestamp
    autoTimestampAssessment(deepAssessment, region, selectedMarket.id).catch(() => {});
    
    res.json({
      ok: true,
      status: 'assessed',
      region,
      marketId: selectedMarket.id,
      question: selectedMarket.question || selectedMarket.title,
      deepAssessment,
      marketsChecked: candidateMarkets.length
    });
    
  } catch (error: any) {
    logger.error("testAssessment error:", error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

// ============================================================
// "WHAT CHANGED?" DELTA ANALYZER
// ============================================================

interface DeltaAnalysis {
  marketId: string;
  region: string;
  currentAssessment: {
    probability: number;
    confidence: string;
    timestamp: number;
  };
  previousAssessment: {
    probability: number;
    confidence: string;
    timestamp: number;
  } | null;
  probabilityChange: number;
  direction: 'up' | 'down' | 'stable';
  intelChanges: {
    newPackets: number;
    removedPackets: number;
    totalCurrent: number;
  };
  changeReason: string;
  timeSinceLast: string;
}

/**
 * Generate "What Changed" analysis between assessments
 */
async function analyzeAssessmentDelta(
  region: string, 
  marketId: string
): Promise<DeltaAnalysis | null> {
  const db = getDb();
  
  try {
    // Get current assessment
    const currentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
    const current = currentSnap.val();
    
    if (!current) return null;
    
    // Get assessment history
    const historySnap = await db.ref(`assessmentHistory/${region}/${marketId}`)
      .orderByChild('timestamp')
      .limitToLast(2)
      .once('value');
    
    const history = historySnap.val();
    if (!history) return null;
    
    const historyEntries = Object.values(history) as Array<{
      probability: number;
      confidence: string;
      timestamp: number;
    }>;
    
    // Sort by timestamp descending
    historyEntries.sort((a, b) => b.timestamp - a.timestamp);
    
    const previousAssessment = historyEntries.length > 1 ? historyEntries[1] : null;
    
    // Calculate probability change
    const probChange = previousAssessment 
      ? current.probability - previousAssessment.probability 
      : 0;
    
    const direction: 'up' | 'down' | 'stable' = 
      Math.abs(probChange) < 2 ? 'stable' :
      probChange > 0 ? 'up' : 'down';
    
    // Count intel changes (estimate based on timestamps)
    let newPackets = 0;
    let totalCurrent = 0;
    
    try {
      const intelSnap = await db.ref(`intel/${region}`)
        .orderByChild('timestamp')
        .limitToLast(50)
        .once('value');
      
      const intel = intelSnap.val() || {};
      const packets = Object.values(intel) as Array<{ timestamp?: number }>;
      totalCurrent = packets.length;
      
      if (previousAssessment) {
        newPackets = packets.filter(p => 
          p.timestamp && p.timestamp > previousAssessment.timestamp
        ).length;
      }
    } catch {
      // Intel count is optional
    }
    
    // Generate change reason
    let changeReason = '';
    if (direction === 'stable') {
      changeReason = 'No significant probability change detected.';
    } else {
      const absChange = Math.abs(probChange);
      const dirWord = direction === 'up' ? 'increased' : 'decreased';
      
      if (newPackets > 0) {
        changeReason = `Probability ${dirWord} by ${absChange}pp due to ${newPackets} new intelligence packet${newPackets > 1 ? 's' : ''}.`;
      } else {
        changeReason = `Probability ${dirWord} by ${absChange}pp based on reassessment of existing intelligence.`;
      }
      
      if (current.confidence !== previousAssessment?.confidence) {
        changeReason += ` Confidence changed from ${previousAssessment?.confidence || 'unknown'} to ${current.confidence}.`;
      }
    }
    
    // Format time since last
    let timeSinceLast = 'N/A';
    if (previousAssessment) {
      const diffMs = current.timestamp - previousAssessment.timestamp;
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffHours / 24);
      
      if (diffDays > 0) {
        timeSinceLast = `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
      } else if (diffHours > 0) {
        timeSinceLast = `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
      } else {
        timeSinceLast = 'Less than 1 hour ago';
      }
    }
    
    return {
      marketId,
      region,
      currentAssessment: {
        probability: current.probability,
        confidence: current.confidence,
        timestamp: current.timestamp
      },
      previousAssessment: previousAssessment ? {
        probability: previousAssessment.probability,
        confidence: previousAssessment.confidence,
        timestamp: previousAssessment.timestamp
      } : null,
      probabilityChange: probChange,
      direction,
      intelChanges: {
        newPackets,
        removedPackets: 0, // Would need to track this separately
        totalCurrent
      },
      changeReason,
      timeSinceLast
    };
    
  } catch (error) {
    logger.error('Delta analysis error:', error);
    return null;
  }
}

/**
 * Get "What Changed" analysis for a market
 */
export const getAssessmentDelta = onRequest({
  cors: true,
  memory: '256MiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  
  // ═══════════════════════════════════════════════════════════════════════
  // V1 PRO ENFORCEMENT: Require active subscription
  // ═══════════════════════════════════════════════════════════════════════
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authorization required', message: 'Missing Bearer token' });
    return;
  }
  
  let uid: string;
  try {
    const { getAuth } = await import('firebase-admin/auth');
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await getAuth().verifyIdToken(token);
    uid = decodedToken.uid;
  } catch (error) {
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid or expired token' });
    return;
  }
  
  const subscriptionCheck = await checkActiveSubscription(uid);
  if (!subscriptionCheck.authorized) {
    logger.warn('[getAssessmentDelta] Pro access denied', { uid, status: subscriptionCheck.status });
    res.status(403).json({
      error: 'Subscription required',
      message: 'Active Pro subscription required for assessment deltas',
      subscriptionStatus: subscriptionCheck.status
    });
    return;
  }
  // ═══════════════════════════════════════════════════════════════════════
  
  try {
    const region = (req.query.region || req.body?.region) as string;
    const marketId = (req.query.marketId || req.body?.marketId) as string;
    
    if (!region || !marketId) {
      res.status(400).json({ error: 'region and marketId required' });
      return;
    }
    
    const delta = await analyzeAssessmentDelta(region, marketId);
    
    if (!delta) {
      res.status(404).json({ error: 'No assessment found or no history available' });
      return;
    }
    
    // Format a human-readable summary
    const summary = [
      `📊 ${marketId}`,
      ``,
      `Current: ${delta.currentAssessment.probability}% (${delta.currentAssessment.confidence})`,
      delta.previousAssessment 
        ? `Previous: ${delta.previousAssessment.probability}% (${delta.previousAssessment.confidence})`
        : 'Previous: First assessment',
      ``,
      `Change: ${delta.probabilityChange > 0 ? '+' : ''}${delta.probabilityChange}pp ${
        delta.direction === 'up' ? '📈' : delta.direction === 'down' ? '📉' : '➡️'
      }`,
      ``,
      delta.intelChanges.newPackets > 0 
        ? `+ ${delta.intelChanges.newPackets} new intel packet(s)`
        : 'No new intel since last assessment',
      ``,
      `⏱️ Last assessment: ${delta.timeSinceLast}`,
      ``,
      `💡 ${delta.changeReason}`
    ].join('\n');
    
    res.json({
      ok: true,
      delta,
      summary
    });
    
  } catch (error: any) {
    logger.error('getAssessmentDelta error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Export internal functions for use by other modules
export { generateDeepAssessmentInternal, fetchIntelForAssessment, formatIntelForPrompt, calculatePacketWeight, analyzeAssessmentDelta };