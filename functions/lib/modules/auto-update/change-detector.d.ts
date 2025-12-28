/**
 * LLM-Based Change Detection
 * Analyzes news against current data to detect required updates
 */
import { NewsItem } from './news-fetcher';
import { PatchOperation, PatchBatch } from './patch-utils';
/**
 * Detect changes needed based on news
 */
export declare function detectChanges(region: string, news: NewsItem[], currentData: {
    actors: any;
    indicators: any;
    timelines: any;
    scenarios: any;
}, openaiApiKey: string): Promise<PatchOperation[]>;
/**
 * Verify a proposed patch with a second LLM call
 */
export declare function verifyPatch(patch: PatchOperation, news: NewsItem[], openaiApiKey: string): Promise<{
    verified: boolean;
    confidence: 'high' | 'medium' | 'low';
    issues: string[];
    recommendation: 'apply' | 'reject' | 'needs_review';
}>;
/**
 * Calculate confidence based on source analysis
 */
export declare function calculateSourceConfidence(patch: PatchOperation, news: NewsItem[]): 'high' | 'medium' | 'low';
/**
 * Process all patches for a region with verification
 */
export declare function processRegionPatches(region: string, patches: PatchOperation[], news: NewsItem[], currentData: any, openaiApiKey: string, options?: {
    requireHighConfidence?: boolean;
    autoApply?: boolean;
}): Promise<{
    approved: PatchOperation[];
    rejected: PatchOperation[];
    needsReview: PatchOperation[];
}>;
/**
 * Run the full change detection and verification pipeline
 */
export declare function runChangeDetectionPipeline(region: string, news: NewsItem[], currentData: {
    actors: any;
    indicators: any;
    timelines: any;
    scenarios: any;
}, openaiApiKey: string, options?: {
    requireHighConfidence?: boolean;
    autoApply?: boolean;
}): Promise<PatchBatch>;
//# sourceMappingURL=change-detector.d.ts.map