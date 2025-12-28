/**
 * Text Classification Module
 *
 * Explicit classification of intel packets for:
 * - Event type detection (tactical, political, logistical)
 * - Relevance scoring per market
 * - Contradiction detection
 * - Duplicate detection
 * - Propaganda/reliability filtering
 * - Indicator matching
 */
export interface IntelClassification {
    eventType: 'tactical' | 'operational' | 'strategic' | 'political' | 'economic' | 'humanitarian' | 'logistics' | 'diplomatic' | 'unknown';
    eventSubtype?: string;
    severity: 'critical' | 'high' | 'medium' | 'low' | 'routine';
    isBreakingNews: boolean;
    isAnalysis: boolean;
    isRumor: boolean;
    isPropaganda: boolean;
    relevanceScore: number;
    matchedKeywords: string[];
    matchedIndicators: string[];
    isDuplicate: boolean;
    duplicateOf?: string;
    credibilityScore: number;
    credibilityFactors: string[];
    detectedRegions: string[];
    primaryRegion: string;
    mentionedEntities: string[];
    mentionedLocations: string[];
    classifiedAt: number;
    classifierVersion: string;
}
/**
 * Classify an intel packet
 */
export declare function classifyIntel(text: string, sourceReliability?: number, targetKeywords?: string[]): IntelClassification;
/**
 * Check if intel packet is a duplicate
 */
export declare function checkDuplicate(text: string, region: string, lookbackHours?: number): Promise<{
    isDuplicate: boolean;
    duplicateOf?: string;
    similarity?: number;
}>;
/**
 * Check for contradictions with existing intel
 */
export declare function checkContradictions(classification: IntelClassification, region: string): Promise<{
    hasContradictions: boolean;
    contradictingPackets: string[];
}>;
/**
 * Filter low-quality intel
 */
export declare function shouldFilterPacket(classification: IntelClassification): {
    shouldFilter: boolean;
    reasons: string[];
};
/**
 * Classify multiple packets efficiently
 */
export declare function classifyBatch(packets: Array<{
    id: string;
    text: string;
    sourceReliability?: number;
}>, region: string, targetKeywords?: string[]): Promise<Map<string, IntelClassification>>;
//# sourceMappingURL=classification.d.ts.map