/**
 * CURATED MESSAGE PARSER
 *
 * Parses human-curated news articles posted to the altainewsradio channel.
 * These messages have a specific format that declares origin source,
 * region, and topic for proper attribution and reliability scoring.
 *
 * Supported formats:
 *
 * Format 1 (pipe-delimited):
 * [CURATED]
 * REUTERS | UKRAINE | MILITARY
 * ---
 * Headline
 * Article text...
 *
 * Format 2 (compact pipe):
 * [CURATED] REUTERS | UKRAINE | MILITARY
 * ---
 * Headline
 * Article text...
 *
 * Format 3 (key-value for ISW/analysis):
 * [CURATED]
 * SOURCE: Institute for the Study of War (ISW)
 * ORIGINAL_URL: https://understandingwar.org/...
 * PUBLISHED: 2025-01-14
 * REGION: Ukraine
 * TYPE: Analysis
 *
 * --- BEGIN ISW REPORT ---
 * (full text)
 * --- END ISW REPORT ---
 *
 * Format 4 (minimal - auto-detect source from text):
 * REUTERS | UKRAINE | MILITARY
 * ---
 * Article text...
 */
export declare const ORIGIN_SOURCE_RELIABILITY: Record<string, number>;
export declare const VALID_TOPICS: string[];
export declare const VALID_REGIONS: string[];
export interface CuratedMetadata {
    isCurated: true;
    curatedVersion: 1;
    originSource: string;
    originSourceReliability: number;
    originRegion: string;
    originTopic: string;
    curatorChannel: string;
    combinedReliability: number;
    originalUrl?: string;
    publishedDate?: string;
    contentType?: string;
}
export interface ParsedCuratedMessage {
    metadata: CuratedMetadata | null;
    cleanContent: string;
    headline: string;
}
/**
 * Detect if a message is curated format
 */
export declare function isCuratedMessage(text: string): boolean;
/**
 * Parse curated message header and extract metadata
 */
export declare function parseCuratedMessage(text: string, curatorChannel: string, channelReliability: number): ParsedCuratedMessage;
//# sourceMappingURL=curated-parser.d.ts.map