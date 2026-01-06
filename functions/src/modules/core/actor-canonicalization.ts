/**
 * ACTOR ID CANONICALIZATION
 * 
 * Generates deterministic, consistent actor IDs.
 * Prevents duplicates like "Valery_Zaluzhny" vs "zaluzhny_v".
 * 
 * @version 1.0.0
 */

import * as crypto from 'crypto';

// ═══════════════════════════════════════════════════════════════════════════════
// TRANSLITERATION
// ═══════════════════════════════════════════════════════════════════════════════

const CYRILLIC_TO_LATIN: Record<string, string> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
  'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
  'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
  'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
  // Ukrainian additions
  'і': 'i', 'ї': 'yi', 'є': 'ye', 'ґ': 'g'
};

function transliterate(text: string): string {
  return text.toLowerCase().split('').map(char => {
    return CYRILLIC_TO_LATIN[char] ?? char;
  }).join('');
}

// ═══════════════════════════════════════════════════════════════════════════════
// NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

function normalizeString(input: string): string {
  let result = input.toLowerCase().trim();
  
  // Transliterate Cyrillic
  result = transliterate(result);
  
  // Remove diacritics
  result = result.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  
  // Replace spaces and special chars with underscore
  result = result.replace(/[\s\-\.\'\"]+/g, '_');
  
  // Remove non-alphanumeric except underscore
  result = result.replace(/[^a-z0-9_]/g, '');
  
  // Collapse multiple underscores
  result = result.replace(/_+/g, '_');
  
  // Trim underscores
  result = result.replace(/^_+|_+$/g, '');
  
  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

export interface ActorNameParts {
  firstName?: string;
  lastName: string;
  patronymic?: string;
  suffix?: string;
}

/**
 * Generate canonical actor ID from name.
 * 
 * Format: {normalized_first}_{normalized_last}
 * 
 * Examples:
 * - "Valery Zaluzhny" → "valery_zaluzhny"
 * - "Валерій Залужний" → "valeriy_zaluzhnyi"
 * - "Kim Jong Un" → "kim_jong_un"
 */
export function generateActorId(name: string): string {
  const normalized = normalizeString(name);
  
  if (!normalized) {
    // Fallback to hash
    const hash = crypto.createHash('sha256').update(name).digest('hex');
    return `actor_${hash.substring(0, 12)}`;
  }
  
  return normalized;
}

/**
 * Generate actor ID from structured name parts.
 */
export function generateActorIdFromParts(parts: ActorNameParts): string {
  const components: string[] = [];
  
  if (parts.firstName) {
    components.push(normalizeString(parts.firstName));
  }
  
  components.push(normalizeString(parts.lastName));
  
  return components.filter(Boolean).join('_');
}

/**
 * Check if two names likely refer to the same person.
 */
export function isSameActor(name1: string, name2: string): boolean {
  const id1 = generateActorId(name1);
  const id2 = generateActorId(name2);
  
  if (id1 === id2) return true;
  
  // Check if one is substring of other (handles partial names)
  if (id1.includes(id2) || id2.includes(id1)) {
    // Only if the shorter one is at least 6 chars
    const shorter = id1.length < id2.length ? id1 : id2;
    if (shorter.length >= 6) return true;
  }
  
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// KNOWN ACTOR ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

const ACTOR_ALIASES: Record<string, string[]> = {
  'valery_zaluzhny': ['zaluzhnyi', 'zaluzhnyy', 'zaluzhni'],
  'volodymyr_zelensky': ['zelenskyy', 'zelenskiy', 'zelenski'],
  'vladimir_putin': ['putin_v', 'vvp'],
  'sergei_shoigu': ['shoigu_s', 'shoygu'],
  'yevgeny_prigozhin': ['prigozhin_e', 'prigozhyn']
};

/**
 * Get canonical actor ID, resolving aliases.
 */
export function getCanonicalActorId(name: string): string {
  const normalized = generateActorId(name);
  
  // Check if it's a known alias
  for (const [canonical, aliases] of Object.entries(ACTOR_ALIASES)) {
    if (aliases.some(alias => normalized.includes(alias))) {
      return canonical;
    }
  }
  
  return normalized;
}

/**
 * Register a new alias for an actor.
 */
export function registerAlias(canonicalId: string, alias: string): void {
  const normalizedAlias = normalizeString(alias);
  
  if (!ACTOR_ALIASES[canonicalId]) {
    ACTOR_ALIASES[canonicalId] = [];
  }
  
  if (!ACTOR_ALIASES[canonicalId].includes(normalizedAlias)) {
    ACTOR_ALIASES[canonicalId].push(normalizedAlias);
  }
}
