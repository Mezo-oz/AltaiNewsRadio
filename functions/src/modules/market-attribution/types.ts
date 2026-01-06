/**
 * MARKET SIGNAL ATTRIBUTION - TYPE DEFINITIONS
 * 
 * Direction-only market signal attribution for Polymarket Builders Program.
 * 
 * Altai's assessments are calibrated against historical outcomes and 
 * updated as new OSINT becomes available.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ HARD CONSTRAINTS - VIOLATIONS ARE FORBIDDEN
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * ❌ NO trade sizing
 * ❌ NO trading language (buy, sell, undervalued, overvalued, alpha, edge)
 * ❌ NO execution logic
 * ❌ NO custody
 * ❌ NO timing recommendations
 * ❌ NO portfolio optimization
 * 
 * Altai provides beliefs, not instructions.
 * 
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// DIRECTION (MECHANICAL MAPPING)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Direction derived from probability.
 * 
 * This is a DISPLAY TRANSFORMATION, not a trading rule.
 * 
 * Mapping:
 * - probability >= 50 → YES
 * - probability < 50 → NO
 */
export type AssessmentDirection = 'YES' | 'NO';

// ═══════════════════════════════════════════════════════════════════════════════
// ALTAI ASSESSMENT (CORE CONTRACT)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Altai's probabilistic assessment of a market.
 * 
 * This is an INTELLIGENCE OUTPUT, not trading advice.
 * 
 * ALLOWED FRAMING:
 * - "Altai assessment: YES (68% likelihood)"
 * - "Altai assessment: NO (61% likelihood)"
 * - "Based on OSINT-driven analysis"
 * 
 * FORBIDDEN FRAMING:
 * - "Undervalued / overvalued"
 * - "Good trade"
 * - "Strong buy"
 * - "Edge"
 * - "Expected return"
 */
export interface AltaiAssessment {
  /**
   * Model's assessed probability (0-100).
   * This is the raw probability output from the assessment pipeline.
   */
  probability: number;
  
  /**
   * Direction derived from probability.
   * YES if probability >= 50, NO otherwise.
   */
  direction: AssessmentDirection;
  
  /**
   * Confidence in the direction (internal metric).
   * Displayed externally as "likelihood" for clearer framing.
   * - If YES: confidence = probability
   * - If NO: confidence = 100 - probability
   */
  confidence: number;
  
  /**
   * Brief rationale for the assessment.
   * MUST be intelligence-framed, not trading-framed.
   */
  rationale: string;
  
  /**
   * ISO timestamp of when assessment was generated.
   */
  assessedAt: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET ATTRIBUTION PAYLOAD (FRONTEND ↔ BACKEND CONTRACT)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Attribution payload for Polymarket handoff.
 * 
 * This is passed when a user chooses to "View on Polymarket (via Altai)".
 * 
 * ⚠️ EXPLICITLY EXCLUDED:
 * - Trade size
 * - Execution metadata
 * - Pricing logic
 * - Order parameters
 */
export interface MarketAttributionPayload {
  /**
   * Polymarket market identifier.
   */
  marketId: string;
  
  /**
   * Altai's assessment at time of handoff.
   */
  altaiAssessment: AltaiAssessment;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BUILDER ATTRIBUTION (BACKEND-ONLY)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Builder attribution record.
 * 
 * Records the origin of influence for Polymarket Builders Program.
 * 
 * Altai does NOT:
 * - Sign orders
 * - Submit orders
 * - Determine size
 * 
 * Attribution records origin of influence, not execution.
 */
export interface BuilderAttributionRecord {
  /**
   * Unique attribution ID.
   */
  attributionId: string;
  
  /**
   * Polymarket market ID.
   */
  marketId: string;
  
  /**
   * Direction shown to user at handoff.
   */
  direction: AssessmentDirection;
  
  /**
   * Builder attribution identifier for Polymarket.
   */
  builderTag: string;
  
  /**
   * Altai assessment metadata (no execution data).
   */
  assessmentMetadata: {
    probability: number;
    confidence: number;
    assessedAt: string;
  };
  
  /**
   * Timestamp of handoff action.
   */
  handoffAt: string;
  
  /**
   * User session identifier (anonymized).
   */
  sessionId?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// DISPLAY FORMATTING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Formatted assessment for UI display.
 * 
 * Uses MANDATORY WORDING only.
 */
export interface FormattedAssessment {
  /**
   * Primary display text.
   * Format: "Altai assessment: YES (68% likelihood)"
   */
  displayText: string;
  
  /**
   * Source attribution.
   * Always: "Based on OSINT-driven analysis"
   */
  sourceAttribution: string;
  
  /**
   * Action label for Polymarket handoff.
   * Always: "View on Polymarket (via Altai)"
   */
  actionLabel: string;
  
  /**
   * Disclaimer text.
   * Short, non-legalistic.
   */
  disclaimer: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Builder tag for Polymarket attribution.
 */
export const BUILDER_TAG = 'altai-intelligence';

/**
 * Mandatory disclaimer text.
 * Short, non-legalistic.
 */
export const DISCLAIMER_TEXT = 
  'Altai provides probabilistic assessments based on open-source intelligence. ' +
  'Users independently decide how to act on Polymarket.';

/**
 * Mandatory source attribution.
 */
export const SOURCE_ATTRIBUTION = 'Based on OSINT-driven analysis';

/**
 * Mandatory action label for Polymarket handoff.
 */
export const ACTION_LABEL = 'View on Polymarket (via Altai)';

// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN TERMS (COMPILE-TIME GUARD)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Terms that MUST NOT appear in any user-facing text.
 * 
 * This list is used by validation functions to reject
 * any content containing trading language.
 */
export const FORBIDDEN_TERMS = [
  'buy',
  'sell',
  'trade',
  'bet',
  'undervalued',
  'overvalued',
  'alpha',
  'edge',
  'expected return',
  'profit',
  'loss',
  'position',
  'execute',
  'order',
  'size',
  'stake',
  'wager',
  'long',
  'short',
  'entry',
  'exit',
  'target',
  'stop',
  'limit'
] as const;

export type ForbiddenTerm = typeof FORBIDDEN_TERMS[number];
