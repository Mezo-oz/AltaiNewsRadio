/**
 * Deterministic Signal Classification Layer
 *
 * PRE-LLM signal classifier using keyword rules, regex, and source metadata.
 * NO ML, NO embeddings, NO learning.
 *
 * Purpose:
 * - Classify incoming signals before LLM processing
 * - Filter noise before world-model mapping
 * - Log all discards with reason codes
 *
 * INVARIANT: This runs BEFORE any LLM invocation
 * INVARIANT: All discards are logged with reason codes
 * INVARIANT: Fail closed on ambiguity
 *
 * @version 1.0
 */
export type SignalRelevance = 'HIGH' | 'MED' | 'LOW' | 'NONE';
export type SignalDomain = 'military' | 'political' | 'economic' | 'humanitarian' | 'noise';
export interface SignalClassification {
    relevance: SignalRelevance;
    domain: SignalDomain;
    discardReason?: string;
    discardCode?: DiscardReasonCode;
    confidence: number;
    matchedPatterns: string[];
    timestamp: number;
}
export type DiscardReasonCode = 'NO_GEOPOLITICAL_CONTENT' | 'DUPLICATE_SIGNAL' | 'STALE_CONTENT' | 'SPAM_DETECTED' | 'SOURCE_BLOCKED' | 'LANGUAGE_UNSUPPORTED' | 'CONTENT_TOO_SHORT' | 'OFF_TOPIC' | 'ADVERTISEMENT' | 'SOCIAL_MEDIA_NOISE';
export interface SignalPacket {
    id?: string;
    text?: string;
    summary?: string;
    fullText?: string;
    source?: string;
    sourceId?: string;
    timestamp?: number;
    region?: string;
    language?: string;
    metadata?: Record<string, any>;
}
declare const MILITARY_PATTERNS: RegExp[];
declare const POLITICAL_PATTERNS: RegExp[];
declare const ECONOMIC_PATTERNS: RegExp[];
declare const HUMANITARIAN_PATTERNS: RegExp[];
declare const NOISE_PATTERNS: RegExp[];
/**
 * Classify a signal packet deterministically.
 *
 * INVARIANT: No ML, no embeddings, no learning
 * INVARIANT: All discards logged with reason codes
 * INVARIANT: Fail closed on ambiguity
 */
export declare function classifySignal(packet: SignalPacket): SignalClassification;
/**
 * Check if a signal should be processed (not discarded)
 */
export declare function shouldProcessSignal(packet: SignalPacket): boolean;
/**
 * Filter an array of signals, returning only processable ones
 * Logs all discards
 */
export declare function filterSignals(packets: SignalPacket[]): SignalPacket[];
export { MILITARY_PATTERNS, POLITICAL_PATTERNS, ECONOMIC_PATTERNS, HUMANITARIAN_PATTERNS, NOISE_PATTERNS };
//# sourceMappingURL=signal-classifier.d.ts.map