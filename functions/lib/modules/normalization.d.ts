/**
 * Intel Normalization Module
 *
 * Cleans and standardizes OSINT text for:
 * - Better embedding quality
 * - More consistent LLM assessments
 * - Reduced noise and duplicates
 *
 * Applied before storage in RSS and Telegram ingestion.
 */
/**
 * Normalize a title/headline
 */
export declare function normalizeTitle(text: string): string;
/**
 * Normalize a summary/snippet
 */
export declare function normalizeSummary(text: string): string;
/**
 * Normalize full content/body
 */
export declare function normalizeContent(text: string): string;
/**
 * Normalize Telegram message specifically
 */
export declare function normalizeTelegramMessage(text: string): string;
/**
 * Full intel packet normalization
 * Returns normalized versions of title and summary
 */
export declare function normalizeIntelPacket(packet: {
    title?: string;
    summary?: string;
    content?: string;
    text?: string;
}): {
    title: string;
    summary: string;
    content: string;
    normalized: boolean;
};
/**
 * Score the quality of normalized text
 * Returns 0-1 where 1 is highest quality
 */
export declare function scoreTextQuality(text: string): number;
/**
 * Check if text appears to be a duplicate of existing content
 * Uses simple similarity heuristics
 */
export declare function isDuplicateContent(newText: string, existingTexts: string[], threshold?: number): boolean;
/**
 * Log normalization stats for telemetry
 */
export declare function logNormalizationStats(original: string, normalized: string, source: string): void;
//# sourceMappingURL=normalization.d.ts.map