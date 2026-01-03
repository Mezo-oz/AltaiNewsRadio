/**
 * Canonical OSINT Write Wrapper (MINIMAL)
 * 
 * Purpose: Ensure packets go to osint_packets/{country}/{packetId}
 * 
 * NOT included (out of scope):
 * - New schema requirements
 * - Content hashing / dedup
 * - Versioning
 * - New indexes
 * 
 * @version 1.1.0 - Added source normalization at write time
 */

import { logger } from 'firebase-functions';
import { getDb } from '../utils';
import { resolvePacketSource } from './precursor/types';

// ════════════════════════════════════════════════════════════════════════════════
// COUNTRY COERCION (not hard-fail)
// ════════════════════════════════════════════════════════════════════════════════

const KNOWN_COUNTRIES = new Set([
  'ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'syria', 'lebanon',
  'china', 'taiwan', 'northkorea', 'southkorea', 'india', 'pakistan',
  'venezuela', 'thailand', 'cambodia', 'myanmar', 'global'
]);

/**
 * Coerce country to valid value. Never throws - returns 'global' if invalid.
 */
function coerceCountry(raw: string | undefined | null): string {
  if (!raw) {
    logger.warn(`[CanonicalWrite] Missing country, defaulting to 'global'`);
    return 'global';
  }
  
  const normalized = raw.toLowerCase().trim();
  
  // Known mistake: "telegram" used as country
  if (normalized === 'telegram') {
    logger.warn(`[CanonicalWrite] "telegram" is a source, not country. Defaulting to 'global'`);
    return 'global';
  }
  
  if (!KNOWN_COUNTRIES.has(normalized)) {
    logger.warn(`[CanonicalWrite] Unknown country "${raw}", defaulting to 'global'`);
    return 'global';
  }
  
  return normalized;
}

// ════════════════════════════════════════════════════════════════════════════════
// CANONICAL WRITE
// ════════════════════════════════════════════════════════════════════════════════

export interface WriteResult {
  success: boolean;
  path: string;
  error?: string;
}

/**
 * Write a packet to the canonical path: osint_packets/{country}/{packetId}
 * 
 * Does NOT:
 * - Enforce schema (pass whatever fields you already have)
 * - Deduplicate (caller's responsibility)
 * - Add indexes
 * 
 * DOES:
 * - Ensure timestamp exists (adds ts if missing)
 * - Coerce country to valid value
 * - Write to correct path
 */
export async function writeCanonicalPacket(
  country: string,
  packetId: string,
  packet: Record<string, any>
): Promise<WriteResult> {
  const db = getDb();
  
  // Coerce country (never fails)
  const safeCountry = coerceCountry(country);
  
  // Ensure timestamp exists
  const ts = packet.ts ?? packet.ingested_at ?? packet.timestamp ?? packet.published_at ?? Date.now();
  
  // DATA HYGIENE: Normalize source at write time
  const normalizedSource = resolvePacketSource({
    sourceId: packet.sourceId,
    publisher: packet.publisher,
    channelId: packet.channelId,
    channel: packet.channel,
    source: packet.source,
  });
  
  // Build canonical path
  const path = `osint_packets/${safeCountry}/${packetId}`;
  
  try {
    await db.ref(path).set({
      ...packet,
      source: normalizedSource,  // DATA HYGIENE: Always write normalized source
      ts,  // Ensure ts is always present for time-based queries
      country: safeCountry  // Store country in packet for aggregation
    });
    
    logger.debug(`[CanonicalWrite] ✓ ${path}`);
    return { success: true, path };
    
  } catch (error: any) {
    logger.error(`[CanonicalWrite] FAILED ${path}: ${error.message}`);
    return { success: false, path, error: error.message };
  }
}

// ════════════════════════════════════════════════════════════════════════════════
// BAD PATH DETECTION (runtime guard)
// ════════════════════════════════════════════════════════════════════════════════

/**
 * Check if a path is a known bad sink. Returns warning message if so.
 * 
 * Known bad sinks:
 * - osint_packets/{region}/packets/{id}  (extra /packets/)
 * - osint_packets/telegram/{id}  (source used as country)
 */
export function checkForBadPath(path: string): string | null {
  // Extra /packets/ nesting
  if (/osint_packets\/[^/]+\/packets\//.test(path)) {
    return `BAD PATH: Extra /packets/ nesting detected: ${path}`;
  }
  
  // "telegram" used as country
  if (path.startsWith('osint_packets/telegram/')) {
    return `BAD PATH: "telegram" is a source, not country: ${path}`;
  }
  
  return null;
}

/**
 * Log warning if attempting to write to a known bad path.
 * Does NOT throw - just warns loudly.
 */
export function warnIfBadPath(path: string): void {
  const warning = checkForBadPath(path);
  if (warning) {
    logger.error(`[CanonicalWrite] ${warning}`);
  }
}