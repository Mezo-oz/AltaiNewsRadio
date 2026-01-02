/**
 * INFORMATION BLUEPRINTS - CONTEXT UTILITIES
 * 
 * Helper functions for inferring context from region.
 */

// ═══════════════════════════════════════════════════════════════════════════════
// CONFLICT INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Infer conflict name from region
 */
export function inferConflict(region: string): string {
  const conflictMap: Record<string, string> = {
    'ukraine': 'Ukraine Russia',
    'russia': 'Ukraine Russia',
    'gaza': 'Israel Gaza',
    'israel': 'Israel Gaza',
    'taiwan': 'Taiwan China',
    'china': 'Taiwan China',
    'iran': 'Iran',
    'yemen': 'Yemen Houthis',
    'venezuela': 'Venezuela',
    'indiapak': 'India Pakistan'
  };
  return conflictMap[region.toLowerCase()] || region;
}

// ═══════════════════════════════════════════════════════════════════════════════
// COUNTRY INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Infer primary country from region
 */
export function inferCountry(region: string): string {
  const countryMap: Record<string, string> = {
    'ukraine': 'Ukraine',
    'russia': 'Russia',
    'gaza': 'Israel',
    'israel': 'Israel',
    'taiwan': 'Taiwan',
    'china': 'China',
    'iran': 'Iran',
    'yemen': 'Yemen',
    'venezuela': 'Venezuela',
    'indiapak': 'India'
  };
  return countryMap[region.toLowerCase()] || region;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Infer key actors from region
 */
export function inferActors(region: string): string[] {
  const actorMap: Record<string, string[]> = {
    'ukraine': ['Zelensky', 'Putin', 'Biden'],
    'russia': ['Putin', 'Zelensky', 'Biden'],
    'gaza': ['Netanyahu', 'Hamas', 'Biden'],
    'israel': ['Netanyahu', 'Hamas', 'Biden'],
    'taiwan': ['Xi Jinping', 'Taiwan', 'Biden'],
    'china': ['Xi Jinping', 'Taiwan', 'Biden'],
    'iran': ['Khamenei', 'Raisi', 'Biden'],
    'yemen': ['Houthis', 'Saudi Arabia'],
    'venezuela': ['Maduro', 'Guaido']
  };
  return actorMap[region.toLowerCase()] || [];
}
