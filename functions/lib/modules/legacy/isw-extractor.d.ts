/**
 * ISW Full-Text Extractor
 *
 * CRITICAL: This extracts semantic block text, NOT just <p> tags.
 * Preserves: headers, Key Takeaways, Order of Battle, map captions, all text nodes.
 *
 * Location: src/modules/isw-extractor.ts
 */
import type { CheerioAPI } from 'cheerio';
export interface ISWExtractionResult {
    fullText: string;
    rawHtml: string;
    title: string;
    wordCount: number;
    publishedAt: number | null;
    regions: string[];
    extractionMeta: {
        method: string;
        containerFound: string | null;
        elementsRemoved: string[];
        hasKeyTakeaways: boolean;
        hasOrderOfBattle: boolean;
        hasSectionHeaders: boolean;
        hasMapCaptions: boolean;
    };
}
/**
 * Extract full text from ISW report using semantic block extraction
 *
 * DO NOT use paragraph-only extraction.
 * Clone the content container and extract ALL text nodes.
 */
export declare function extractISWFullText($: CheerioAPI, rawHtml: string): ISWExtractionResult;
/**
 * Detect regions from article content
 */
export declare function detectISWRegions(title: string, fullText: string): string[];
/**
 * Extract date from URL patterns like /january-15-2024 or /2024-01-15
 */
export declare function extractISWDateFromUrl(url: string): number | null;
/**
 * Validate extraction quality
 */
export declare function validateISWExtraction(result: ISWExtractionResult): {
    valid: boolean;
    warnings: string[];
    errors: string[];
};
//# sourceMappingURL=isw-extractor.d.ts.map