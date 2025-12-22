/**
 * USEFULNESS LAYER - Types
 * 
 * Core type definitions for the epistemic hygiene layer.
 * 
 * This layer decides what deserves reasoning — not what is true.
 * 
 * Mental model:
 * - Scrapers are dumb collectors
 * - Usefulness is decided after ingestion, before reasoning
 * - Junk is tagged, not deleted
 */

// ============================================================
// SIGNAL TYPES
// ============================================================

/**
 * Classification of content signal type.
 * 
 * These categories determine how content should be weighted
 * and used in downstream reasoning.
 */
export type SignalType =
  /** Direct combat events, strikes, casualties */
  | 'kinetic_event'
  
  /** Troop movements, deployments, force positioning */
  | 'military_movement'
  
  /** Official statements, diplomatic communications */
  | 'political_statement'
  
  /** Supply chains, ammunition, equipment transfers */
  | 'logistics'
  
  /** State media, influence operations, psyops */
  | 'propaganda'
  
  /** Donation drives, economic support campaigns */
  | 'fundraising'
  
  /** Commentary, analysis, punditry (not primary source) */
  | 'opinion'
  
  /** Irrelevant or unclassifiable content */
  | 'noise';

/**
 * All signal types as array for iteration.
 */
export const SIGNAL_TYPES: SignalType[] = [
  'kinetic_event',
  'military_movement',
  'political_statement',
  'logistics',
  'propaganda',
  'fundraising',
  'opinion',
  'noise',
];

/**
 * High-value signal types (primary intelligence).
 */
export const HIGH_VALUE_SIGNALS: SignalType[] = [
  'kinetic_event',
  'military_movement',
  'political_statement',
  'logistics',
];

/**
 * Low-value signal types (filter candidates).
 */
export const LOW_VALUE_SIGNALS: SignalType[] = [
  'propaganda',
  'fundraising',
  'opinion',
  'noise',
];

// ============================================================
// USEFULNESS RESULT
// ============================================================

/**
 * Complete usefulness determination for a content packet.
 * 
 * This is attached to every ingested packet for auditability.
 */
export interface Usefulness {
  /** Schema version - must equal USEFULNESS_SCHEMA_VERSION */
  schemaVersion: typeof USEFULNESS_SCHEMA_VERSION;
  
  /** Relevance score (0-1) */
  relevanceScore: number;
  
  /** HARD gate - if false, content is excluded from reasoning */
  isRelevant: boolean;
  
  /** Semantic classification of content type */
  signalType: SignalType;
  
  /** Final computed weight for downstream use (0-1) */
  effectiveWeight: number;
  
  /** Human-readable reason for the determination */
  reason?: string;
  
  /** Timestamp of usefulness computation */
  computedAt: number;
  
  /** Debug info for auditability */
  debug?: {
    relevanceFactors?: string[];
    signalConfidence?: number;
    weightFactors?: Record<string, number>;
  };
}

// ============================================================
// CONTEXT FOR COMPUTATION
// ============================================================

/**
 * Context required to compute usefulness.
 */
export interface UsefulnessContext {
  /** Full text content to evaluate */
  text: string;
  
  /** Source identifier (e.g., 'reuters', 'isw', 'telegram') */
  source: string;
  
  /** Geographic region (e.g., 'ukraine', 'taiwan', 'middle-east') */
  region?: string;
  
  /** Content language (ISO 639-1 code) */
  language?: string;
  
  /** Source tier (1 = highest quality, 3 = lowest) */
  sourceTier?: 1 | 2 | 3;
  
  /** Role this content plays in assessments */
  assessmentRole?: 'primary' | 'supporting' | 'context' | 'unknown';
  
  /** Original URL for source verification */
  url?: string;
  
  /** Publication timestamp */
  publishedAt?: number;
  
  /** Word count (for volume-based adjustments) */
  wordCount?: number;
}

// ============================================================
// RELEVANCE RESULT (INTERMEDIATE)
// ============================================================

/**
 * Result from relevance gate check.
 */
export interface RelevanceResult {
  /** Whether content passes the relevance gate */
  isRelevant: boolean;
  
  /** Relevance score (0-1) */
  score: number;
  
  /** Reason for determination */
  reason: string;
  
  /** Factors that contributed to relevance */
  factors: string[];
}

// ============================================================
// SIGNAL CLASSIFICATION RESULT (INTERMEDIATE)
// ============================================================

/**
 * Result from signal classification.
 */
export interface SignalClassificationResult {
  /** Classified signal type */
  signalType: SignalType;
  
  /** Confidence in classification (0-1) */
  confidence: number;
  
  /** Matched patterns or keywords */
  matchedPatterns: string[];
}

// ============================================================
// WEIGHT COMPUTATION RESULT (INTERMEDIATE)
// ============================================================

/**
 * Result from weight computation.
 */
export interface WeightResult {
  /** Final effective weight (0-1) */
  effectiveWeight: number;
  
  /** Breakdown of weight factors */
  factors: {
    relevanceScore: number;
    signalMultiplier: number;
    tierMultiplier: number;
    roleMultiplier: number;
    volumeAdjustment: number;
  };
}

// ============================================================
// TYPE GUARDS
// ============================================================

export function isSignalType(value: unknown): value is SignalType {
  return typeof value === 'string' && SIGNAL_TYPES.includes(value as SignalType);
}

export function isUsefulness(obj: unknown): obj is Usefulness {
  if (typeof obj !== 'object' || obj === null) return false;
  const u = obj as Record<string, unknown>;
  return (
    u.schemaVersion === USEFULNESS_SCHEMA_VERSION &&
    typeof u.relevanceScore === 'number' &&
    typeof u.isRelevant === 'boolean' &&
    isSignalType(u.signalType) &&
    typeof u.effectiveWeight === 'number'
  );
}

export function isUsefulnessContext(obj: unknown): obj is UsefulnessContext {
  if (typeof obj !== 'object' || obj === null) return false;
  const ctx = obj as Record<string, unknown>;
  return typeof ctx.text === 'string' && typeof ctx.source === 'string';
}

// ============================================================
// CONSTANTS
// ============================================================

/**
 * Current schema version for usefulness objects.
 * 
 * FREEZE: Increment only on breaking changes.
 * All code must check this before processing.
 */
export const USEFULNESS_SCHEMA_VERSION = 1;

/**
 * Minimum relevance score to pass the gate.
 */
export const RELEVANCE_THRESHOLD = 0.3;

/**
 * Minimum effective weight to allow embedding.
 * 
 * Embeddings are expensive and influence retrieval density.
 * Very low-weight content pollutes context space.
 */
export const EMBEDDING_THRESHOLD = 0.15;

/**
 * Weight multipliers by signal type.
 */
export const SIGNAL_WEIGHT_MULTIPLIERS: Record<SignalType, number> = {
  kinetic_event: 1.0,
  military_movement: 0.95,
  political_statement: 0.85,
  logistics: 0.80,
  propaganda: 0.15,
  fundraising: 0.05,
  opinion: 0.30,
  noise: 0.0,
};

/**
 * Weight multipliers by source tier.
 */
export const TIER_WEIGHT_MULTIPLIERS: Record<1 | 2 | 3, number> = {
  1: 1.0,
  2: 0.7,
  3: 0.4,
};

/**
 * Weight multipliers by assessment role.
 */
export const ROLE_WEIGHT_MULTIPLIERS: Record<string, number> = {
  primary: 1.0,
  supporting: 0.7,
  context: 0.4,
  unknown: 0.5,
};

/**
 * Default usefulness for content that fails relevance gate.
 */
export function createIrrelevantUsefulness(reason: string): Usefulness {
  return {
    schemaVersion: USEFULNESS_SCHEMA_VERSION,
    relevanceScore: 0,
    isRelevant: false,
    signalType: 'noise',
    effectiveWeight: 0,
    reason,
    computedAt: Date.now(),
  };
}

/**
 * Create a blank usefulness context from minimal inputs.
 */
export function createContext(
  text: string,
  source: string,
  overrides?: Partial<UsefulnessContext>
): UsefulnessContext {
  return {
    text,
    source,
    ...overrides,
  };
}
