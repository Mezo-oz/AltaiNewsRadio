/**
 * Precursor Evidence Tier Types
 *
 * Defines the formal evidence tiering mechanism for early-stage assessments.
 *
 * EVIDENCE TIERS:
 * - NONE → ABSTAIN (no relevant signals)
 * - PRECURSOR_ONLY → bounded, low-confidence assessment
 * - CONFIRMATORY → normal assessment flow
 *
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║                        CRITICAL INVARIANTS                                ║
 * ╠═══════════════════════════════════════════════════════════════════════════╣
 * ║ 1. PROBABILITY UNITS: All probabilities stored internally are floats     ║
 * ║    in [0,1]. UI formats to percentage. Never mix 0-100 with 0-1.         ║
 * ║                                                                           ║
 * ║ 2. LLM ADVISORY-ONLY: LLM-assisted labeling is advisory-only and cannot  ║
 * ║    introduce or upgrade precursor signals. It may only add metadata tags ║
 * ║    or suggest candidate types. It cannot affect strength, credibility,   ║
 * ║    or tier eligibility.                                                   ║
 * ║                                                                           ║
 * ║ 3. CONFIRMATORY OVERRIDE: If confirmatory evidence exists, precursor     ║
 * ║    bounds and constraints are NOT applied, even if precursor signals     ║
 * ║    are also present. Confirmatory tier is absolute.                       ║
 * ║                                                                           ║
 * ║ 4. PRECURSOR_ONLY MUST have confidence='low', pricing='SPECULATIVE'      ║
 * ║                                                                           ║
 * ║ 5. NEGATIVE_EVIDENCE alone cannot produce PRECURSOR_ONLY tier            ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 *
 * @version 1.1 - Added critical invariants
 */
/**
 * Evidence tier classification.
 *
 * NONE: No relevant evidence found → triggers ABSTAIN
 * PRECURSOR_ONLY: Indirect/early indicators only → bounded assessment
 * CONFIRMATORY: Concrete actions or verified events → normal assessment
 */
export type EvidenceTier = 'NONE' | 'PRECURSOR_ONLY' | 'CONFIRMATORY';
/**
 * Explicit precedence rules for tier determination.
 * Higher number = higher precedence.
 *
 * TERMINAL (handled by temporal gate) > CONFIRMATORY > PRECURSOR_ONLY > NONE
 */
export declare const TIER_PRECEDENCE: Record<EvidenceTier, number>;
/**
 * Recency windows for evidence evaluation.
 *
 * CONFIRMATORY_WINDOW: How recent packets must be for confirmatory signals
 * PRECURSOR_WINDOW: How recent packets can be for precursor signals (more lenient)
 */
export declare const RECENCY_WINDOWS: {
    /** Confirmatory signals must be within 72 hours */
    readonly CONFIRMATORY_HOURS: 72;
    /** Precursor signals can be within 7 days (168 hours) */
    readonly PRECURSOR_HOURS: 168;
    /** Decay half-life for precursor signal scoring (hours) */
    readonly PRECURSOR_DECAY_HALF_LIFE_HOURS: 48;
};
/**
 * Source diversity requirements for PRECURSOR_ONLY tier.
 *
 * INVARIANT: Prevents single source (e.g., one Telegram channel) from dominating.
 */
export declare const SOURCE_DIVERSITY_RULES: {
    /** No single source can contribute more than 40% of net score */
    readonly MAX_SINGLE_SOURCE_CONTRIBUTION: 0.4;
    /** Minimum distinct sources for PRECURSOR_ONLY (unless high-credibility exception) */
    readonly MIN_DISTINCT_SOURCES: 2;
    /** If single source has this credibility, diversity requirement waived */
    readonly HIGH_CREDIBILITY_EXCEPTION: 0.8;
    /** Minimum average credibility for PRECURSOR_ONLY */
    readonly MIN_AVG_CREDIBILITY: 0.45;
    /** Minimum signals for PRECURSOR_ONLY */
    readonly MIN_SIGNAL_COUNT: 2;
    /** Minimum net score magnitude for PRECURSOR_ONLY */
    readonly MIN_NET_SCORE: 0.8;
};
/**
 * Deterministic scoring weights for signals.
 */
export declare const SIGNAL_SCORING: {
    /** Strength weights */
    readonly STRENGTH_WEIGHT: {
        readonly WEAK: 0.5;
        readonly MODERATE: 1;
        readonly STRONG: 1.5;
    };
    /** Recency buckets (age in hours → weight) */
    readonly RECENCY_WEIGHT: {
        readonly FRESH: {
            readonly maxHours: 24;
            readonly weight: 1;
        };
        readonly RECENT: {
            readonly maxHours: 72;
            readonly weight: 0.7;
        };
        readonly MODERATE: {
            readonly maxHours: 168;
            readonly weight: 0.4;
        };
        readonly STALE: {
            readonly maxHours: number;
            readonly weight: 0.2;
        };
    };
    /** Confirmatory threshold: need this many OR this score */
    readonly CONFIRMATORY_COUNT_THRESHOLD: 2;
    readonly CONFIRMATORY_SCORE_THRESHOLD: 3;
};
/**
 * Rules for handling conflicting UP and DOWN signals.
 *
 * When strong UP and DOWN precursor signals coexist (e.g., INFO_OPS battles),
 * the system must remain conservative.
 */
export declare const CONFLICT_HANDLING_RULES: {
    /** If both UP and DOWN have strong signals, net strength becomes WEAK */
    readonly FORCE_WEAK_ON_CONFLICT: true;
    /** Minimum net score imbalance to avoid conflict status */
    readonly MIN_IMBALANCE_RATIO: 0.6;
    /** If in conflict, bias probability toward midpoint of bounds */
    readonly BIAS_TO_MIDPOINT_ON_CONFLICT: true;
};
/**
 * Constraints for NEGATIVE_EVIDENCE signal type.
 *
 * INVARIANT: Absence-of-evidence is dangerous and must be conservative.
 */
export declare const NEGATIVE_EVIDENCE_RULES: {
    /** Maximum strength allowed for NEGATIVE_EVIDENCE (never STRONG) */
    readonly MAX_STRENGTH: SignalStrength;
    /** NEGATIVE_EVIDENCE alone cannot produce PRECURSOR_ONLY */
    readonly CANNOT_PRODUCE_T1_ALONE: true;
    /** Maximum contribution to net score from negative evidence */
    readonly MAX_SCORE_CONTRIBUTION: 0.3;
};
/**
 * Evidence Mass calculation replaces simple signal-count gating.
 *
 * EvidenceMass = Σ(signal_weight × source_reliability × signal_strength × recency_factor × diversity_factor)
 *
 * INVARIANTS:
 * - MIN_EVIDENCE_MASS is fixed (does not depend on volume/time/region)
 * - Quality outweighs quantity
 * - Strong sparse evidence can unblock assessments
 * - Firehose spam does not inflate confidence
 * - Adaptation happens via inputs, not thresholds
 */
export declare const EVIDENCE_MASS_RULES: {
    /** Fixed threshold - does not change based on conditions */
    readonly MIN_EVIDENCE_MASS: 1;
    /** Base weight per signal type (before modifiers) */
    readonly SIGNAL_BASE_WEIGHT: {
        readonly RHETORIC_SHIFT: 0.25;
        readonly INFO_OPS: 0.2;
        readonly DIPLOMATIC_POSTURE: 0.35;
        readonly FORCE_POSTURE_HINT: 0.3;
        readonly ECONOMIC_PRESSURE: 0.25;
        readonly ELITE_SIGNAL: 0.35;
        readonly PUBLIC_OPINION: 0.2;
        readonly THIRD_PARTY_SIGNAL: 0.3;
        readonly NEGATIVE_EVIDENCE: 0.25;
        readonly STRUCTURAL_DIPLOMATIC_CONTEXT: 0.2;
    };
    /** Strength multipliers */
    readonly STRENGTH_MULTIPLIER: {
        readonly WEAK: 0.5;
        readonly MODERATE: 1;
        readonly STRONG: 1.5;
    };
    /** Recency factor by age bucket */
    readonly RECENCY_FACTOR: {
        /** ≤24h → full weight */
        readonly FRESH_HOURS: 24;
        readonly FRESH_FACTOR: 1;
        /** ≤72h → reduced weight */
        readonly RECENT_HOURS: 72;
        readonly RECENT_FACTOR: 0.7;
        /** ≤7d (168h) → low weight */
        readonly MODERATE_HOURS: 168;
        readonly MODERATE_FACTOR: 0.4;
        /** >7d → minimal weight */
        readonly STALE_FACTOR: 0.2;
    };
    /** Diversity factor by distinct sources */
    readonly DIVERSITY_FACTOR: {
        /** Single source → heavy penalty (echo chamber risk) */
        readonly SINGLE_SOURCE: 0.4;
        /** Two sources → moderate penalty */
        readonly TWO_SOURCES: 0.7;
        /** Three+ sources → full weight */
        readonly THREE_PLUS_SOURCES: 1;
    };
    /** Default source reliability if unknown */
    readonly DEFAULT_SOURCE_RELIABILITY: 0.4;
};
/**
 * Calculate recency factor for a signal based on age.
 */
export declare function calculateRecencyFactor(timestamp: number): number;
/**
 * Calculate diversity factor based on distinct source count.
 */
export declare function calculateDiversityFactor(distinctSources: number): number;
/**
 * Evidence mass calculation result.
 */
export interface EvidenceMassResult {
    /** Total evidence mass */
    totalMass: number;
    /** Whether mass meets threshold */
    meetsThreshold: boolean;
    /** Threshold used */
    threshold: number;
    /** Breakdown by signal */
    breakdown: {
        type: string;
        direction: 'UP' | 'DOWN';
        baseMass: number;
        finalMass: number;
        factors: {
            baseWeight: number;
            reliability: number;
            strength: number;
            recency: number;
            diversity: number;
        };
    }[];
    /** UP vs DOWN mass split */
    upMass: number;
    downMass: number;
    netDirection: 'UP' | 'DOWN' | 'NEUTRAL';
    /** Distinct sources counted */
    distinctSources: number;
    /** Assessment mode based on mass */
    assessmentMode: 'deep' | 'fallback' | 'abstain';
}
/**
 * Calculate evidence mass for a set of precursor signals.
 *
 * REPLACES signal-count gating with quality-weighted evaluation.
 *
 * @param signals - Array of precursor signals
 * @param baseRateExists - Whether a base rate is available for fallback
 * @returns Evidence mass result with breakdown
 */
export declare function calculateEvidenceMass(signals: PrecursorSignal[], baseRateExists?: boolean): EvidenceMassResult;
/**
 * Rules for STRUCTURAL_DIPLOMATIC_CONTEXT derived signal.
 *
 * This is a context summarization bridge for long-horizon structural markets.
 * It does NOT predict peace. It acknowledges that peace is being attempted.
 *
 * INVARIANTS:
 * - Strength is ALWAYS WEAK (never MODERATE or STRONG)
 * - Cannot exist alone
 * - Cannot be the deciding signal for tier upgrade
 * - Cannot override explicit precursor signals
 * - Only applies to PRECURSOR_ONLY eligibility (no effect on CONFIRMATORY)
 */
export declare const CONTEXTUAL_AGGREGATION_RULES: {
    /** Minimum market horizon in months for CPA eligibility */
    readonly MIN_HORIZON_MONTHS: 6;
    /** Market classes eligible for CPA */
    readonly ELIGIBLE_MARKET_CLASSES: readonly ["ceasefire", "peace_process", "negotiated_settlement"];
    /** Signal types that can contribute to CPA */
    readonly CONTRIBUTING_SIGNAL_TYPES: readonly ["DIPLOMATIC_POSTURE", "THIRD_PARTY_SIGNAL", "NEGATIVE_EVIDENCE", "PUBLIC_OPINION"];
    /** Minimum distinct contributing signal types required */
    readonly MIN_DISTINCT_TYPES: 3;
    /** Minimum distinct sources required */
    readonly MIN_DISTINCT_SOURCES: 2;
    /** Maximum contribution to total net score (25%) */
    readonly MAX_SCORE_CONTRIBUTION: 0.25;
    /** Strength is ALWAYS WEAK - never upgraded */
    readonly FIXED_STRENGTH: SignalStrength;
    /** Credibility assigned to derived signal */
    readonly DERIVED_CREDIBILITY: 0.5;
    /** Recency window for contributing signals (7 days) */
    readonly RECENCY_WINDOW_HOURS: 168;
};
/**
 * Types of precursor signals that can be extracted from OSINT.
 *
 * Each type represents a category of indirect/early indicator
 * that may precede concrete events.
 *
 * STRUCTURAL_DIPLOMATIC_CONTEXT is a DERIVED signal type that
 * aggregates multiple weak contextual signals for long-horizon markets.
 */
export type PrecursorSignalType = 'RHETORIC_SHIFT' | 'INFO_OPS' | 'DIPLOMATIC_POSTURE' | 'FORCE_POSTURE_HINT' | 'ECONOMIC_PRESSURE' | 'ELITE_SIGNAL' | 'PUBLIC_OPINION' | 'THIRD_PARTY_SIGNAL' | 'NEGATIVE_EVIDENCE' | 'STRUCTURAL_DIPLOMATIC_CONTEXT';
/**
 * Human-readable descriptions for precursor signal types.
 */
export declare const PRECURSOR_SIGNAL_DESCRIPTIONS: Record<PrecursorSignalType, string>;
/**
 * Direction of the precursor signal relative to YES outcome.
 */
export type SignalDirection = 'UP' | 'DOWN';
/**
 * Strength of the precursor signal (still bounded).
 */
export type SignalStrength = 'WEAK' | 'MODERATE' | 'STRONG';
/**
 * A single precursor signal extracted from OSINT.
 */
export interface PrecursorSignal {
    /** Type of precursor signal */
    type: PrecursorSignalType;
    /** Direction toward YES probability */
    direction: SignalDirection;
    /** Signal strength (bounded) */
    strength: SignalStrength;
    /** Credibility score [0-1] */
    credibility: number;
    /** Timestamp in milliseconds */
    timestamp: number;
    /** Canonical source identifiers */
    sourceIds: string[];
    /** Excerpt from source text (first ~200 chars) */
    excerpt?: string;
    /** URL to original source */
    url?: string;
    /** Additional classification tags */
    tags?: string[];
    /** Reference to raw packet ID for audit */
    rawPacketId?: string;
    /** Market classes this signal is relevant to */
    relevantMarketClasses?: string[];
    /** Whether this is a derived (aggregated) signal */
    derived?: boolean;
    /** Derivation method if derived=true */
    derivation?: 'contextual_aggregation';
    /** Contributing signal types if derived */
    contributingTypes?: PrecursorSignalType[];
}
/**
 * Aggregated summary of all precursor signals for an assessment.
 */
export interface PrecursorSummary {
    /** Net direction of all signals */
    netDirection: SignalDirection | 'NEUTRAL';
    /** Net strength after aggregation */
    netStrength: SignalStrength | 'NONE';
    /** Confidence level (MUST be 'low' for precursor-only) */
    confidence: 'low';
    /** Total signal count */
    signalCount: number;
    /** Count by type */
    countByType: Partial<Record<PrecursorSignalType, number>>;
    /** Average credibility */
    avgCredibility: number;
}
/**
 * Probability bounds for precursor-only assessments.
 *
 * INVARIANT: If evidenceTier=PRECURSOR_ONLY, probability MUST be in [min, max]
 */
export interface PrecursorBounds {
    /** Minimum probability (0-1) */
    min: number;
    /** Maximum probability (0-1) */
    max: number;
    /** Reason for these bounds */
    reason: string;
    /** Market class that determined bounds */
    marketClass?: string;
}
/**
 * Complete precursor information block for assessment output.
 */
export interface PrecursorBlock {
    /** Whether precursor tier system is enabled */
    enabled: true;
    /** Signals used in assessment */
    signalsUsed: PrecursorSignal[];
    /** Aggregated summary */
    summary: PrecursorSummary;
    /** Probability bounds (only if PRECURSOR_ONLY) */
    bounds?: PrecursorBounds;
    /** What would convert to confirmatory evidence */
    upgradeConditions?: string[];
    /** What would invalidate precursor trend */
    invalidationConditions?: string[];
    /** Bound pressure indicator */
    boundPressure?: 'AT_MAX' | 'AT_MIN' | 'MID';
    /** Flags for unusual conditions */
    flags?: string[];
}
/**
 * Deterministic upgrade condition templates by market class.
 * These are NOT generated by LLM - selected based on marketClass + signalTypes.
 */
export declare const UPGRADE_CONDITION_TEMPLATES: Record<string, string[]>;
/**
 * Deterministic invalidation condition templates by market class.
 * Selected based on predominant signal direction.
 */
export declare const INVALIDATION_CONDITION_TEMPLATES: Record<string, {
    UP: string[];
    DOWN: string[];
}>;
/**
 * Result of evidence tier evaluation.
 */
export interface EvidenceTierResult {
    /** Determined evidence tier */
    tier: EvidenceTier;
    /** Reason for tier determination */
    reason: string;
    /** Extracted precursor signals (if any) */
    signals: PrecursorSignal[];
    /** Summary (if signals present) */
    summary?: PrecursorSummary;
    /** Bounds (if PRECURSOR_ONLY) */
    bounds?: PrecursorBounds;
    /** Debug information */
    debug?: {
        confirmatoryPatternMatches: string[];
        precursorPatternMatches: string[];
        packetsAnalyzed: number;
        processingTimeMs: number;
    };
}
/**
 * Input for precursor signal extraction.
 */
export interface PrecursorExtractionInput {
    region: string;
    marketId: string;
    marketQuestion: string;
    marketClass?: string;
    marketType?: string;
    /** Recent packets/articles to analyze */
    packets: {
        id?: string;
        source: string;
        text: string;
        url?: string;
        timestamp?: number;
        sourceType?: string;
        reliability?: number;
    }[];
    /** Optional Valyu enrichments */
    valyuEnrichments?: {
        stance?: string;
        narrativeCluster?: string;
        sentiment?: number;
    }[];
}
/**
 * Patterns that indicate confirmatory (T2) evidence by market class.
 */
export declare const CONFIRMATORY_PATTERNS: Record<string, string[]>;
/**
 * Patterns that indicate precursor (T1) evidence by market class.
 *
 * NOTE: STRUCTURAL_DIPLOMATIC_CONTEXT is a DERIVED signal and has no extraction patterns.
 * It is created by aggregating other signal types, not pattern matching.
 */
export declare const PRECURSOR_PATTERNS: Record<string, Partial<Record<PrecursorSignalType, string[]>>>;
/**
 * Default probability bounds for precursor-only assessments by market class.
 *
 * DESIGN REVIEW (2026-01-02):
 * - Tightened bounds to prevent "fake alpha"
 * - Bounds should be near 50% by default with small skew
 * - All values in 0-1 range (convert to % when displaying)
 *
 * INVARIANT: PRECURSOR_ONLY bounds must be conservative
 */
export declare const DEFAULT_PRECURSOR_BOUNDS: Record<string, PrecursorBounds>;
/**
 * Canonical source registry for source name normalization.
 * Maps known aliases/variants to canonical names.
 *
 * NOTE: This is DATA HYGIENE only - does NOT affect credibility scores.
 */
export declare const SOURCE_REGISTRY: Record<string, string>;
/**
 * Resolve source from multiple packet fields.
 *
 * Priority order:
 * 1. sourceId (explicit identifier)
 * 2. publisher (publication name)
 * 3. channelId (Telegram channel)
 * 4. channel (Telegram channel name)
 * 5. source (existing field)
 *
 * Then normalize against SOURCE_REGISTRY.
 *
 * @param packet - Raw packet object with various source fields
 * @returns Normalized canonical source identifier
 */
export declare function resolvePacketSource(packet: {
    sourceId?: string;
    source_id?: string;
    publisher?: string;
    channelId?: string;
    channel?: string;
    source_channel?: string;
    source?: string;
}): string;
//# sourceMappingURL=types.d.ts.map