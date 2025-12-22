/**
 * SIGNAL CLASSIFIER
 * 
 * Classifies content into semantic signal types.
 * 
 * Uses:
 * - Heuristic rules
 * - Keyword maps
 * - Regex patterns
 * 
 * Always returns a signalType.
 * If uncertain → 'noise'.
 * 
 * NO LLM calls unless explicitly gated.
 */

import {
  SignalType,
  UsefulnessContext,
  SignalClassificationResult,
} from './types';

// ============================================================
// SIGNAL PATTERN MAPS
// ============================================================

/**
 * Patterns for kinetic events (combat, strikes, casualties).
 */
const KINETIC_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  // Direct action verbs
  { pattern: /\b(struck|shelled|bombed|attacked|hit|destroyed|targeted)\b/i, weight: 0.8 },
  { pattern: /\b(missile|rocket|drone)\s+(strike|attack|hit)/i, weight: 0.9 },
  { pattern: /\b(explosion|blast|detonation)\b/i, weight: 0.7 },
  
  // Casualties
  { pattern: /\b(killed|dead|wounded|injured|casualties)\b/i, weight: 0.8 },
  { pattern: /\b(\d+)\s+(killed|dead|wounded|casualties)/i, weight: 0.9 },
  { pattern: /\b(death toll|body count)\b/i, weight: 0.85 },
  
  // Combat events
  { pattern: /\b(firefight|clash|battle|engagement|skirmish)\b/i, weight: 0.75 },
  { pattern: /\b(assault|offensive|counterattack|counteroffensive)\b/i, weight: 0.7 },
  
  // Specific weapons
  { pattern: /\b(himars|atacms|patriot|s-300|s-400|iskander|kalibr|shahed)\b/i, weight: 0.85 },
];

/**
 * Patterns for military movements.
 */
const MOVEMENT_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  // Movement verbs
  { pattern: /\b(deployed|deploying|deployment)\b/i, weight: 0.8 },
  { pattern: /\b(advancing|retreating|withdrawing|repositioning)\b/i, weight: 0.85 },
  { pattern: /\b(reinforcement|reinforcing|reinforced)\b/i, weight: 0.75 },
  
  // Force movements
  { pattern: /\b(troop|troops|forces?)\s+(movement|moving|transfer)/i, weight: 0.9 },
  { pattern: /\b(brigade|battalion|regiment|division)\s+(moved|deployed|positioned)/i, weight: 0.85 },
  
  // Territorial
  { pattern: /\b(captured|liberated|occupied|seized|taken)\b/i, weight: 0.7 },
  { pattern: /\b(frontline|front\s*line)\s+(shift|moved|changed)/i, weight: 0.9 },
  { pattern: /\b(territorial\s+)(gain|loss|advance)/i, weight: 0.85 },
  
  // Positioning
  { pattern: /\b(encircl|surround|flank)/i, weight: 0.8 },
  { pattern: /\b(bridgehead|salient|pocket)\b/i, weight: 0.75 },
];

/**
 * Patterns for political statements.
 */
const POLITICAL_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  // Official statements
  { pattern: /\b(said|stated|announced|declared)\b/i, weight: 0.5 },
  { pattern: /\b(president|prime\s*minister|minister|spokesman|spokesperson)\s+(said|stated|announced)/i, weight: 0.85 },
  
  // Diplomatic
  { pattern: /\b(negotiation|talks|summit|meeting)\b/i, weight: 0.7 },
  { pattern: /\b(treaty|agreement|accord|deal)\b/i, weight: 0.75 },
  { pattern: /\b(diplomatic|diplomacy)\b/i, weight: 0.7 },
  
  // Sanctions/Policy
  { pattern: /\b(sanction|embargo|restriction)\b/i, weight: 0.8 },
  { pattern: /\b(policy|legislation|decree|order)\b/i, weight: 0.6 },
  
  // Official titles
  { pattern: /\b(zelenskyy?|putin|biden|macron|scholz)\s+(said|stated|called)/i, weight: 0.9 },
];

/**
 * Patterns for logistics.
 */
const LOGISTICS_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  // Supply
  { pattern: /\b(ammunition|munitions|ammo)\s+(supply|shortage|delivery)/i, weight: 0.9 },
  { pattern: /\b(weapons?\s+)(delivery|shipment|transfer|package)/i, weight: 0.85 },
  { pattern: /\b(military\s+)(aid|assistance|support|package)/i, weight: 0.8 },
  
  // Equipment
  { pattern: /\b(tank|armor|artillery|vehicle)\s+(delivery|shipment|transfer)/i, weight: 0.85 },
  { pattern: /\b(f-16|leopard|abrams|patriot)\s+(delivery|training|transfer)/i, weight: 0.9 },
  
  // Supply chain
  { pattern: /\b(supply\s+)(line|chain|route)\b/i, weight: 0.75 },
  { pattern: /\b(logistics?|logistical)\b/i, weight: 0.7 },
  { pattern: /\b(stockpile|inventory|reserve)\b/i, weight: 0.65 },
];

/**
 * Patterns for propaganda.
 */
const PROPAGANDA_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  // State media indicators
  { pattern: /\b(rt\.com|sputnik|tass|ria\s*novosti)\b/i, weight: 0.9 },
  { pattern: /\b(state\s+media|state-run|government\s+media)\b/i, weight: 0.8 },
  
  // Propaganda language
  { pattern: /\b(nazi|denazif|special\s+military\s+operation)\b/i, weight: 0.85 },
  { pattern: /\b(provocation|staged|false\s+flag)\b/i, weight: 0.7 },
  { pattern: /\b(western\s+propaganda|nato\s+aggression)\b/i, weight: 0.8 },
  
  // Emotional manipulation
  { pattern: /\b(heroic|glorious|triumphant|crushing\s+defeat)\b/i, weight: 0.6 },
  { pattern: /\b(atrocity|genocide|war\s+crime).*(accused|claims?)/i, weight: 0.65 },
];

/**
 * Patterns for fundraising.
 */
const FUNDRAISING_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  // Direct asks
  { pattern: /\b(donate|donation|fundrais)/i, weight: 0.9 },
  { pattern: /\b(support\s+)(ukraine|our\s+troops|the\s+army)/i, weight: 0.75 },
  { pattern: /\b(gofundme|patreon|paypal|crypto\s+wallet)\b/i, weight: 0.85 },
  
  // Calls to action
  { pattern: /\b(please\s+)(help|support|contribute)\b/i, weight: 0.7 },
  { pattern: /\b(every\s+dollar|every\s+contribution)\b/i, weight: 0.8 },
];

/**
 * Patterns for opinion/commentary.
 */
const OPINION_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  // Opinion indicators
  { pattern: /\b(i\s+think|i\s+believe|in\s+my\s+opinion|my\s+take)\b/i, weight: 0.8 },
  { pattern: /\b(analysis|commentary|opinion|editorial)\b/i, weight: 0.75 },
  { pattern: /\b(expert\s+says|analyst\s+says|according\s+to\s+experts?)\b/i, weight: 0.7 },
  
  // Speculation
  { pattern: /\b(likely|probably|might|could|may)\s+(be|have|lead)/i, weight: 0.5 },
  { pattern: /\b(speculation|speculate|predict|forecast)\b/i, weight: 0.7 },
  
  // Meta-commentary
  { pattern: /\b(thread|🧵)\b/i, weight: 0.6 },
  { pattern: /\b(here'?s?\s+why|what\s+this\s+means)\b/i, weight: 0.65 },
];

// ============================================================
// CLASSIFICATION ENGINE
// ============================================================

/**
 * Score text against a pattern set.
 */
function scorePatterns(
  text: string,
  patterns: Array<{ pattern: RegExp; weight: number }>
): { score: number; matches: string[] } {
  let score = 0;
  const matches: string[] = [];
  
  for (const { pattern, weight } of patterns) {
    const match = text.match(pattern);
    if (match) {
      score += weight;
      matches.push(match[0]);
    }
  }
  
  // Normalize to 0-1 range (cap at 2.0 raw score)
  return {
    score: Math.min(1, score / 2),
    matches,
  };
}

/**
 * Classify content into a signal type.
 * 
 * Uses pattern matching with weighted scoring.
 * Falls back to 'noise' if uncertain.
 */
export function classifySignal(context: UsefulnessContext): SignalClassificationResult {
  const { text, source } = context;
  
  // Score against each signal type
  const scores: Array<{ type: SignalType; score: number; matches: string[] }> = [];
  
  const kinetic = scorePatterns(text, KINETIC_PATTERNS);
  scores.push({ type: 'kinetic_event', ...kinetic });
  
  const movement = scorePatterns(text, MOVEMENT_PATTERNS);
  scores.push({ type: 'military_movement', ...movement });
  
  const political = scorePatterns(text, POLITICAL_PATTERNS);
  scores.push({ type: 'political_statement', ...political });
  
  const logistics = scorePatterns(text, LOGISTICS_PATTERNS);
  scores.push({ type: 'logistics', ...logistics });
  
  const propaganda = scorePatterns(text, PROPAGANDA_PATTERNS);
  scores.push({ type: 'propaganda', ...propaganda });
  
  const fundraising = scorePatterns(text, FUNDRAISING_PATTERNS);
  scores.push({ type: 'fundraising', ...fundraising });
  
  const opinion = scorePatterns(text, OPINION_PATTERNS);
  scores.push({ type: 'opinion', ...opinion });
  
  // Sort by score descending
  scores.sort((a, b) => b.score - a.score);
  
  // Apply source-based adjustments
  const topResult = scores[0];
  
  // Propaganda sources get flagged
  if (isPropagandaSource(source)) {
    return {
      signalType: 'propaganda',
      confidence: 0.9,
      matchedPatterns: ['source: known propaganda outlet'],
    };
  }
  
  // Opinion sources get flagged
  if (isOpinionSource(source)) {
    if (topResult.type !== 'kinetic_event' && topResult.type !== 'military_movement') {
      return {
        signalType: 'opinion',
        confidence: 0.7,
        matchedPatterns: ['source: opinion outlet', ...topResult.matches],
      };
    }
  }
  
  // If no strong signal, default to noise
  if (topResult.score < 0.2) {
    return {
      signalType: 'noise',
      confidence: 0.5,
      matchedPatterns: [],
    };
  }
  
  // Handle ties between kinetic and movement (prefer kinetic)
  if (scores[1] && Math.abs(topResult.score - scores[1].score) < 0.1) {
    if (scores[1].type === 'kinetic_event') {
      return {
        signalType: 'kinetic_event',
        confidence: scores[1].score,
        matchedPatterns: scores[1].matches,
      };
    }
  }
  
  return {
    signalType: topResult.type,
    confidence: topResult.score,
    matchedPatterns: topResult.matches,
  };
}

// ============================================================
// SOURCE DETECTION
// ============================================================

/**
 * Known propaganda sources.
 */
const PROPAGANDA_SOURCES = new Set([
  'rt.com', 'rt', 'russia today',
  'sputnik', 'sputniknews',
  'tass', 'ria novosti', 'ria',
  'xinhua', 'global times',
  'press tv', 'presstv',
]);

/**
 * Known opinion/commentary sources.
 */
const OPINION_SOURCES = new Set([
  'opinion', 'editorial', 'commentary',
  'substack', 'medium',
  'blog', 'thread',
]);

/**
 * Check if source is a known propaganda outlet.
 */
function isPropagandaSource(source: string): boolean {
  const normalized = source.toLowerCase();
  return Array.from(PROPAGANDA_SOURCES).some(s => normalized.includes(s));
}

/**
 * Check if source is an opinion/commentary outlet.
 */
function isOpinionSource(source: string): boolean {
  const normalized = source.toLowerCase();
  return Array.from(OPINION_SOURCES).some(s => normalized.includes(s));
}

// ============================================================
// HELPERS
// ============================================================

/**
 * Get all signal scores for debugging.
 */
export function getAllSignalScores(text: string): Record<SignalType, number> {
  return {
    kinetic_event: scorePatterns(text, KINETIC_PATTERNS).score,
    military_movement: scorePatterns(text, MOVEMENT_PATTERNS).score,
    political_statement: scorePatterns(text, POLITICAL_PATTERNS).score,
    logistics: scorePatterns(text, LOGISTICS_PATTERNS).score,
    propaganda: scorePatterns(text, PROPAGANDA_PATTERNS).score,
    fundraising: scorePatterns(text, FUNDRAISING_PATTERNS).score,
    opinion: scorePatterns(text, OPINION_PATTERNS).score,
    noise: 0,
  };
}

/**
 * Check if content is high-value signal.
 */
export function isHighValueSignal(signalType: SignalType): boolean {
  return ['kinetic_event', 'military_movement', 'political_statement', 'logistics'].includes(signalType);
}

/**
 * Check if content should be filtered.
 */
export function isFilterableSignal(signalType: SignalType): boolean {
  return ['noise', 'fundraising', 'propaganda'].includes(signalType);
}
