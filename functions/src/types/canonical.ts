/**
 * CANONICAL TYPES - Public API Contracts
 * 
 * These types represent the ACTUAL data structures stored in Firebase
 * and exposed via public APIs. They are stable, versioned, and boring.
 * 
 * DO NOT add aspirational fields here.
 * DO NOT change these without incrementing schemaVersion.
 * 
 * For internal/experimental types, use legacy.ts.
 */

// ============================================================
// SCHEMA VERSIONS
// ============================================================

/**
 * Current schema versions for all public types.
 * Increment when making breaking changes.
 */
export const SCHEMA_VERSIONS = {
  article: 1,
  deepAssessment: 3,
  assessmentHistory: 1,
  assessmentProof: 1,
} as const;

// ============================================================
// ARTICLE (Public)
// ============================================================

/**
 * Public article representation.
 * 
 * Stored at: /articles/{id}
 */
export interface ArticlePublic {
  /** Schema version */
  schemaVersion: 1;
  
  /** Unique article identifier */
  id: string;
  
  /** Article title */
  title: string;
  
  /** Source identifier (e.g., 'isw', 'rybar', 'cnn') */
  source: string;
  
  /** Original URL */
  url: string;
  
  /** Region this article pertains to */
  region: string;
  
  /** Publication timestamp (Unix ms) */
  publishedAt: number;
  
  /** When article was ingested (Unix ms) */
  ingestedAt: number;
  
  /** Full text content (may be null if extraction failed) */
  fullText: string | null;
  
  /** Word count of full text */
  wordCount: number;
  
  /** Source tier (1 = highest quality) */
  tier: 1 | 2 | 3;
  
  /** Extraction status */
  extractionStatus: 'success' | 'failed' | 'pending';
}

// ============================================================
// DEEP ASSESSMENT (Public)
// ============================================================

/**
 * Public deep assessment representation.
 * 
 * Stored at: /polymarketMarkets/{region}/{marketId}/deepAssessment
 */
export interface DeepAssessmentPublicV3 {
  /** Schema version */
  schemaVersion: 3;
  
  /** Probability estimate (0-100) */
  probability: number;
  
  /** Confidence level */
  confidence: 'high' | 'medium' | 'low';
  
  /** Bottom Line Up Front summary */
  bluf: string;
  
  /** Detailed reasoning/analysis */
  reasoning: string;
  
  /** Key drivers affecting probability */
  keyDrivers: string[];
  
  /** Key risks to the assessment */
  keyRisks: string[];
  
  /** Observable indicators to watch */
  signposts: string[];
  
  /** Red team challenge results */
  redTeam: {
    criticalChallenges: string[];
    overallRiskToAssessment: 'high' | 'medium' | 'low';
    redTeamSummary: string;
  };
  
  /** Directional stance */
  stance: 'YES_LEAN' | 'NO_LEAN' | 'NEUTRAL';
  
  /** Assessment creation timestamp (Unix ms) */
  timestamp: number;
  
  /** Cryptographic proof summary */
  assessmentProof: AssessmentProofPublic;
}

// ============================================================
// ASSESSMENT HISTORY (Public)
// ============================================================

/**
 * Assessment history entry.
 * 
 * Stored at: /assessmentHistory/{region}/{marketId}/{pushId}
 */
export interface AssessmentHistoryEntry {
  /** Schema version */
  schemaVersion: 1;
  
  /** Probability at time of assessment */
  probability: number;
  
  /** Confidence level */
  confidence: 'high' | 'medium' | 'low';
  
  /** Polymarket probability at assessment time */
  polymarketProb: number;
  
  /** Delta between our probability and Polymarket */
  delta: number;
  
  /** Assessment timestamp (Unix ms) */
  timestamp: number;
  
  /** Model used for assessment */
  model: string;
  
  /** Number of articles used */
  articlesUsed: number;
  
  /** Total words in context */
  totalWords: number;
}

// ============================================================
// ASSESSMENT PROOF (Public)
// ============================================================

/**
 * Public proof summary embedded in assessments.
 * 
 * For full proof details, query /assessment_proofs/{assessmentId}
 */
export interface AssessmentProofPublic {
  /** Schema version */
  schemaVersion: 1;
  
  /** SHA-256 content hash */
  hash: string;
  
  /** Hash algorithm */
  algorithm: 'SHA256';
  
  /** Verification status */
  status: 'pending' | 'verified' | 'failed';
  
  /** When proof was created (Unix ms) */
  createdAt: number;
  
  /** Assessment ID for cross-reference */
  assessmentId: string;
}

/**
 * Full proof record (for /assessment_proofs/{id} endpoint)
 */
export interface AssessmentProofFullPublic {
  /** Schema version */
  schemaVersion: 1;
  
  /** Assessment identifier */
  assessmentId: string;
  
  /** Hash algorithm */
  algorithm: 'SHA256';
  
  /** Content hash */
  contentHash: string;
  
  /** Verification status */
  status: 'pending' | 'verified' | 'failed';
  
  /** When proof was anchored (Unix ms) */
  anchoredAt: number;
  
  /** When Bitcoin verification completed (null if pending) */
  verifiedAt: number | null;
  
  /** Bitcoin block height (null if pending) */
  bitcoinBlockHeight: number | null;
  
  /** Region (for querying) */
  region: string;
  
  /** Market ID (for querying) */
  marketId: string;
}

// ============================================================
// API RESPONSE WRAPPERS
// ============================================================

/**
 * Standard API response wrapper
 */
export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
  timestamp: number;
}

/**
 * Paginated API response
 */
export interface PaginatedApiResponse<T> extends ApiResponse<T[]> {
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

// ============================================================
// MAPPING NOTES
// ============================================================

/**
 * Internal → Public field mapping:
 * 
 * DeepAssessmentResult → DeepAssessmentPublicV3:
 *   - _polymarketProb: EXCLUDED (internal)
 *   - _delta: EXCLUDED (internal)
 *   - _model: EXCLUDED (internal)
 *   - _version: EXCLUDED (internal)
 *   - _audit: EXCLUDED (internal)
 *   - All other fields: INCLUDED
 * 
 * AssessmentProofV1 → AssessmentProofFullPublic:
 *   - canonicalJson: EXCLUDED (internal, could leak structure)
 *   - ots: EXCLUDED (internal, binary data)
 *   - attestations: EXCLUDED (internal implementation detail)
 *   - All other fields: INCLUDED
 * 
 * AssessmentProofSummary → AssessmentProofPublic:
 *   - Direct 1:1 mapping (same fields)
 */
