/**
 * ASSESSMENT HARDENING - RELEVANT SOURCES
 *
 * Source attribution for assessments (NewsMatch-like, V1-safe).
 * Selection is DETERMINISTIC - LLM only annotates.
 *
 * @version 1.0.0
 */
import { AssessmentSourceAttribution } from './types-sources';
export declare function buildSourceAttribution(country: string, usedPacketIds: string[], marketQuestion: string, llmRelevanceNotes?: Map<string, string>, excludedPackets?: Array<{
    packetId: string;
    reason: string;
}>): Promise<AssessmentSourceAttribution>;
export declare function formatSourcesForUI(attribution: AssessmentSourceAttribution): {
    headline: string;
    sources: Array<{
        name: string;
        date: string;
        url?: string;
        relevance: string;
        tier: string;
    }>;
};
export declare function validateAttribution(attribution: AssessmentSourceAttribution, actualContextPacketIds: string[]): {
    valid: boolean;
    errors: string[];
};
//# sourceMappingURL=relevant-sources.d.ts.map