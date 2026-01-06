/**
 * BUILDER ATTRIBUTION TYPES
 * 
 * Types for Polymarket Builders Program attribution.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1: Direction-only attribution, no execution
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * @module types/attribution
 */

// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION EVENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Attribution event logged on Polymarket handoff.
 * Records signal origin only - no execution data.
 */
export interface AttributionEvent {
  /** Polymarket market/condition ID */
  marketId: string;
  
  /** Altai's directional assessment */
  direction: 'YES' | 'NO';
  
  /** Altai's probability (0-100) */
  probability: number;
  
  /** Altai's confidence level */
  confidence: 'high' | 'medium' | 'low';
  
  /** Unix timestamp of handoff */
  timestamp: number;
  
  /** Source identifier */
  source: 'altai-ui';
  
  /** Session ID for deduplication (optional) */
  sessionId?: string;
  
  /** User ID if authenticated (optional) */
  userId?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HANDOFF CONFIG
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Configuration for Polymarket handoff.
 */
export interface HandoffConfig {
  /** Base Polymarket URL */
  baseUrl: string;
  
  /** Builder attribution parameter name */
  attributionParam: string;
  
  /** Builder ID for attribution */
  builderId: string;
}

/**
 * Default handoff configuration.
 */
export const DEFAULT_HANDOFF_CONFIG: HandoffConfig = {
  baseUrl: 'https://polymarket.com',
  attributionParam: 'ref',
  builderId: 'altai'
};

// ═══════════════════════════════════════════════════════════════════════════════
// DIRECTION DERIVATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Derive direction and likelihood from raw probability.
 * 
 * Frontend derives:
 *   direction = probability >= 50 ? "YES" : "NO"
 *   likelihood = probability >= 50 ? probability : 100 - probability
 * 
 * @param probability - Raw probability (0-100)
 * @returns Direction and likelihood
 */
export function deriveDirectionFromProbability(probability: number): {
  direction: 'YES' | 'NO';
  likelihood: number;
} {
  if (probability >= 50) {
    return {
      direction: 'YES',
      likelihood: probability
    };
  } else {
    return {
      direction: 'NO',
      likelihood: 100 - probability
    };
  }
}

/**
 * Format assessment for display.
 * 
 * @param probability - Raw probability (0-100)
 * @returns Formatted assessment string
 */
export function formatAssessment(probability: number): string {
  const { direction, likelihood } = deriveDirectionFromProbability(probability);
  return `${direction} (${likelihood}% likelihood)`;
}
