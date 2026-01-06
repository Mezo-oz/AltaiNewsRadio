/**
 * MARKET DETECTION & UTILITIES
 * 
 * Market type inference, actor detection, and Firebase-safe utilities.
 * 
 * @version 4.4
 */

import type { MarketType } from './types';
import { ACTOR_ARCHETYPE_MAP } from './archetypes';

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET TYPE INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════

export function inferMarketType(question?: string): MarketType {
  if (!question) return 'GENERAL';
  const q = question.toLowerCase();

  if (q.includes('ceasefire') || q.includes('armistice') || q.includes('truce') || 
      q.includes('peace deal') || q.includes('peace agreement')) {
    return 'CEASEFIRE';
  }
  if (q.includes('capture') || q.includes('seize') || q.includes('annex') || 
      q.includes('invade') || q.includes('fall of') || q.includes('control of')) {
    return 'TERRITORIAL';
  }
  if (q.includes('attack') || q.includes('strike') || q.includes('military') || 
      q.includes('bomb') || q.includes('war') || q.includes('invasion')) {
    return 'MILITARY_ACTION';
  }
  if (q.includes('join nato') || q.includes('join eu') || q.includes('membership') ||
      q.includes('alliance') || q.includes('accession')) {
    return 'ALLIANCE_MEMBERSHIP';
  }
  if (q.includes('president') || q.includes('prime minister') || q.includes('leader') ||
      q.includes('power') || q.includes('election') || q.includes('resign') ||
      q.includes('removed') || q.includes('ousted') || q.includes('step down')) {
    return 'POLITICAL_LEADERSHIP';
  }
  if (q.includes('negotiate') || q.includes('agreement') || q.includes('treaty') ||
      q.includes('talks') || q.includes('diplomatic')) {
    return 'DIPLOMATIC';
  }
  return 'GENERAL';
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

export function extractPrimaryActor(question: string, region?: string): string | null {
  const actorPatterns = Object.keys(ACTOR_ARCHETYPE_MAP);
  const q = question.toLowerCase();
  
  for (const actor of actorPatterns) {
    if (q.includes(actor.toLowerCase())) {
      return actor;
    }
  }
  return null;
}

const REGION_ACTOR_MAP: Record<string, string> = {
  'ukraine': 'Ukraine',
  'russia': 'Russia',
  'china': 'China',
  'iran': 'Iran',
  'israel': 'Israel',
  'gaza': 'Hamas',
  'yemen': 'Houthis',
  'syria': 'Syria',
  'north-korea': 'North Korea',
  'taiwan': 'China',
  'pakistan': 'Pakistan',
  'india': 'India',
  'turkey': 'Turkey',
};

export function inferActorFromRegion(region?: string): string | null {
  if (!region) return null;
  return REGION_ACTOR_MAP[region.toLowerCase()] || null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// FIREBASE-SAFE SCRUBBING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Recursively scrub an object to replace non-finite numbers (Infinity, NaN) with null.
 * Firebase rejects writes containing Infinity or NaN.
 * 
 * CRITICAL: Call this before any Firebase .set() operation on assessment objects.
 */
export function scrubNonFiniteNumbers<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  
  if (typeof obj === 'number') {
    return (Number.isFinite(obj) ? obj : null) as T;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => scrubNonFiniteNumbers(item)) as T;
  }
  
  if (typeof obj === 'object') {
    const scrubbed: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      scrubbed[key] = scrubNonFiniteNumbers(value);
    }
    return scrubbed as T;
  }
  
  return obj;
}
