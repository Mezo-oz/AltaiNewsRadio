/**
 * Precursor Signal Extraction Module
 *
 * Extracts precursor signals from OSINT packets using deterministic patterns
 * and optional LLM classification (bounded, for labeling only).
 *
 * INVARIANTS:
 * - Deterministic patterns run first
 * - LLM classification is OPTIONAL and bounded (labeling only)
 * - All signals include canonical source IDs
 * - Signals are mapped to relevant market classes
 *
 * @version 1.0
 */
import { PrecursorSignal, PrecursorSignalType, SignalDirection, PrecursorExtractionInput } from './types';
export interface ExtractionResult {
    /** Extracted precursor signals */
    signals: PrecursorSignal[];
    /** Candidate evidence tier based on signals */
    evidenceTierCandidate: 'NONE' | 'PRECURSOR_ONLY' | 'CONFIRMATORY';
    /** Confirmatory patterns matched */
    confirmatoryMatches: string[];
    /** Computed scores */
    scoring: {
        upScore: number;
        downScore: number;
        netScore: number;
        avgCredibility: number;
        distinctSources: number;
        maxSingleSourceContribution: number;
    };
    /** Debug information */
    debug: {
        packetsAnalyzed: number;
        patternsChecked: number;
        precursorMatches: number;
        confirmatoryMatches: number;
        processingTimeMs: number;
    };
}
/**
 * Calculate credibility score for a source.
 */
declare function getSourceCredibility(source: string): number;
/**
 * Canonicalize source ID.
 */
declare function canonicalizeSourceId(source: string, packetId?: string): string;
interface PatternMatch {
    type: PrecursorSignalType;
    pattern: string;
    direction: SignalDirection;
    text: string;
    source: string;
    credibility: number;
    timestamp: number;
    url?: string;
    packetId?: string;
}
/**
 * Check text against confirmatory patterns for a market class.
 */
declare function checkConfirmatoryPatterns(text: string, marketClass: string): string[];
/**
 * Check text against precursor patterns for a market class.
 */
declare function checkPrecursorPatterns(text: string, marketClass: string, source: string, timestamp: number, url?: string, packetId?: string): PatternMatch[];
/**
 * Extract precursor signals from OSINT packets.
 *
 * @param input - Extraction input with packets and market info
 * @returns ExtractionResult with signals and evidence tier candidate
 */
export declare function extractPrecursorSignals(input: PrecursorExtractionInput): ExtractionResult;
/**
 * Infer market class from question text.
 */
declare function inferMarketClass(question: string): string;
export { getSourceCredibility, canonicalizeSourceId, checkConfirmatoryPatterns, checkPrecursorPatterns, inferMarketClass };
//# sourceMappingURL=extract-precursor-signals.d.ts.map