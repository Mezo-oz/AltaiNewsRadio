/**
 * USEFULNESS METADATA - Canonical Schema
 * =======================================
 * 
 * Structural metadata attached to normalized intel records.
 * This is a bridge layer - no intelligence, no ML, no heuristics.
 * 
 * Purpose:
 *   - Provide a stable schema for future usefulness scoring
 *   - Enable downstream filtering without behavior changes
 *   - Future-proof with explicit versioning
 * 
 * Default behavior:
 *   - All intel starts at score=0.5, confidence=0.3
 *   - No scoring logic exists yet (intentionally)
 *   - Structure first, intelligence later
 */

// =============================================================================
// CORE SCHEMA
// =============================================================================

/**
 * Usefulness metadata attached to every normalized intel record.
 * 
 * @property score      - 0.0–1.0, how useful this intel is for assessments
 * @property confidence - 0.0–1.0, confidence in the usefulness score itself
 * @property reason     - Short human-readable explanation of the score
 * @property tags       - Classification tags (e.g., "kinetic", "confirmation")
 * @property applied    - Has this intel been consumed by an assessment yet
 * @property createdAt  - Unix timestamp when usefulness was attached
 * @property version    - Schema version (mandatory, for migrations)
 */
export interface UsefulnessMetadata {
  score: number;           // 0.0 – 1.0
  confidence: number;      // 0.0 – 1.0
  reason: string;          // e.g., "default-unscored", "high-source-credibility"
  tags: string[];          // e.g., ["kinetic", "confirmation", "contradiction"]
  applied: boolean;        // has this been used in an assessment yet
  createdAt: number;       // Unix timestamp (ms)
  version: 1;              // Schema version - MUST be literal 1 for v1
}

// =============================================================================
// DEFAULTS
// =============================================================================

/**
 * Default usefulness values for unscored intel.
 * 
 * Rationale:
 *   - score=0.5: Neutral, neither high nor low value
 *   - confidence=0.3: Low confidence (we haven't scored it)
 *   - applied=false: Not yet consumed by any assessment
 */
export const USEFULNESS_DEFAULTS = {
  score: 0.5,
  confidence: 0.3,
  reason: 'default-unscored',
  tags: [] as string[],
  applied: false,
  version: 1 as const,
} satisfies Omit<UsefulnessMetadata, 'createdAt'>;

// =============================================================================
// THRESHOLDS (configurable, not enforced here)
// =============================================================================

/**
 * Recommended thresholds for downstream consumers.
 * These are NOT enforced by the bridge - just documented constants.
 */
export const USEFULNESS_THRESHOLDS = {
  /** Minimum score to include intel in assessment context */
  MIN_ASSESSMENT_SCORE: 0.6,
  
  /** Minimum confidence to trust the score */
  MIN_CONFIDENCE: 0.5,
  
  /** Score below which intel is considered low-value */
  LOW_VALUE_THRESHOLD: 0.3,
  
  /** Score above which intel is considered high-value */
  HIGH_VALUE_THRESHOLD: 0.7,
} as const;

// =============================================================================
// TYPE GUARDS
// =============================================================================

/**
 * Type guard: Check if an object has valid usefulness metadata.
 */
export function hasUsefulness(obj: unknown): obj is { usefulness: UsefulnessMetadata } {
  if (typeof obj !== 'object' || obj === null) return false;
  
  const candidate = obj as { usefulness?: unknown };
  if (!candidate.usefulness || typeof candidate.usefulness !== 'object') return false;
  
  const u = candidate.usefulness as Partial<UsefulnessMetadata>;
  
  return (
    typeof u.score === 'number' &&
    typeof u.confidence === 'number' &&
    typeof u.reason === 'string' &&
    Array.isArray(u.tags) &&
    typeof u.applied === 'boolean' &&
    typeof u.createdAt === 'number' &&
    u.version === 1
  );
}

/**
 * Type guard: Check if usefulness score meets minimum threshold.
 */
export function meetsUsefulnessThreshold(
  usefulness: UsefulnessMetadata,
  minScore: number = USEFULNESS_THRESHOLDS.MIN_ASSESSMENT_SCORE
): boolean {
  return usefulness.score >= minScore;
}

// =============================================================================
// TAG CONSTANTS (for consistency)
// =============================================================================

/**
 * Standard usefulness tags.
 * Use these for consistency; custom tags are also allowed.
 */
export const USEFULNESS_TAGS = {
  // Content type
  KINETIC: 'kinetic',           // Physical military action
  DIPLOMATIC: 'diplomatic',     // Diplomatic/political
  ECONOMIC: 'economic',         // Economic/sanctions
  HUMANITARIAN: 'humanitarian', // Humanitarian situation
  
  // Relationship to existing assessments
  CONFIRMATION: 'confirmation', // Confirms existing model belief
  CONTRADICTION: 'contradiction', // Contradicts existing model belief
  NOVEL: 'novel',               // New information not in model
  
  // Source characteristics
  PRIMARY: 'primary',           // Primary/firsthand source
  SECONDARY: 'secondary',       // Secondary/aggregated source
  OFFICIAL: 'official',         // Official government/org source
  OSINT: 'osint',               // Open source intelligence
  
  // Timeliness
  BREAKING: 'breaking',         // Very recent (<1h)
  RECENT: 'recent',             // Recent (<24h)
  STALE: 'stale',               // Potentially outdated
} as const;

export type UsefulnessTag = typeof USEFULNESS_TAGS[keyof typeof USEFULNESS_TAGS];
