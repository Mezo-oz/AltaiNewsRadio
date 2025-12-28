/**
 * EVIDENCE METADATA - Source Governance for Assessments
 *
 * Computes bias distribution, corroboration status, and confidence degradation
 * BEFORE the LLM sees the evidence pack.
 *
 * This is about evidence structure, not editorial judgment.
 */
import { type SourceTier, type SourceBias } from './telegram-sources';
export interface EvidenceMeta {
    totalSources: number;
    byTier: {
        tier1: number;
        tier2: number;
        tier3: number;
    };
    biasDistribution: Partial<Record<SourceBias, number>>;
    corroboration: {
        corroborated: boolean;
        opposingBiases: string[];
        biasGroups: number;
    };
    weightedScore: number;
    confidenceDegraded: boolean;
    degradationReason?: string;
    warnings: string[];
}
export interface SourceForAssessment {
    source: string;
    tier: SourceTier | null;
    bias: SourceBias | null;
    biasLabel: string | null;
    weight: number;
    title: string;
    summary?: string;
    publishedAt?: number;
    url?: string;
}
/**
 * Compute evidence quality metadata from a list of sources
 * This runs BEFORE the LLM and informs both the prompt and the stored assessment
 */
export declare function computeEvidenceMeta(sources: string[]): EvidenceMeta;
/**
 * Prepare sources for the assessment prompt with full metadata
 */
export declare function prepareSourcesForPrompt(articles: Array<{
    source: string;
    title: string;
    fullText?: string;
    publishedAt?: number;
    url?: string;
}>): SourceForAssessment[];
/**
 * Check if assessment should proceed based on source quality
 * Returns { proceed: boolean, reason?: string }
 */
export declare function shouldProceedWithAssessment(evidenceMeta: EvidenceMeta, options?: {
    requireTier1?: boolean;
    requireCorroboration?: boolean;
    minSources?: number;
}): {
    proceed: boolean;
    reason?: string;
};
/**
 * Generate source governance instructions for the LLM prompt
 */
export declare function getSourceGovernancePrompt(): string;
/**
 * Format evidence metadata for inclusion in the prompt
 */
export declare function formatEvidenceMetaForPrompt(meta: EvidenceMeta): string;
/**
 * Format individual sources for the prompt
 */
export declare function formatSourcesForPrompt(sources: SourceForAssessment[]): string;
//# sourceMappingURL=evidence-metadata.d.ts.map