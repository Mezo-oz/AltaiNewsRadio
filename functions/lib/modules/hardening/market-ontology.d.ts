/**
 * Market Ontology & Classification
 *
 * Formalizes market types into a MarketClass enum and provides
 * deterministic classification based on keyword/regex rules.
 *
 * Used for:
 * - Selecting negative indicator templates
 * - Selecting consistency rules
 * - Audit tags and filtering
 *
 * INVARIANT: Classification is deterministic (keyword/regex only)
 * INVARIANT: No ML, no embeddings, no learning
 *
 * @version 1.0
 */
export type MarketClass = 'leadership_change' | 'military_escalation' | 'ceasefire' | 'territorial_control' | 'sanctions' | 'diplomacy' | 'economic_shock' | 'internal_unrest' | 'other';
export interface MarketClassification {
    marketClass: MarketClass;
    confidence: number;
    matchedRules: string[];
    timestamp: number;
}
interface ClassificationRule {
    id: string;
    class: MarketClass;
    patterns: RegExp[];
    weight: number;
}
declare const CLASSIFICATION_RULES: ClassificationRule[];
/**
 * Classify a market question into a MarketClass.
 *
 * INVARIANT: Deterministic keyword/regex rules only
 * INVARIANT: No ML, no embeddings
 */
export declare function classifyMarket(question: string, market?: {
    region?: string;
    tags?: string[];
}): MarketClassification;
/**
 * Get the display name for a market class.
 */
export declare function getMarketClassDisplayName(marketClass: MarketClass): string;
/**
 * Check if a market class indicates potential conflict/instability.
 */
export declare function isConflictClass(marketClass: MarketClass): boolean;
/**
 * Check if a market class indicates potential stability/de-escalation.
 */
export declare function isStabilityClass(marketClass: MarketClass): boolean;
/**
 * Get related market classes that often appear together.
 */
export declare function getRelatedClasses(marketClass: MarketClass): MarketClass[];
export { CLASSIFICATION_RULES };
//# sourceMappingURL=market-ontology.d.ts.map