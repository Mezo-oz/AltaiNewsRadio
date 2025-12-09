/**
 * Long-Form Intelligence Scrapers
 *
 * Fetches full analytical reports from think tanks and expert sources:
 * - ISW (Institute for the Study of War) - Daily campaign assessments
 * - RUSI (Royal United Services Institute) - Strategic analysis
 * - CSIS (Center for Strategic & International Studies) - Policy analysis
 * - Brookings - Foreign policy briefs
 * - Carnegie - Russia/Eurasia program
 * - Atlantic Council - Geopolitical analysis
 *
 * Unlike the headline scrapers, these fetch FULL article text
 * and chunk them for deep assessment injection.
 */
export interface LongFormChunk {
    index: number;
    section: string;
    text: string;
    wordCount: number;
}
export interface LongFormReport {
    id: string;
    source: string;
    sourceReliability: number;
    title: string;
    url: string;
    publishedDate: string;
    fetchedAt: number;
    region: string;
    fullText: string;
    wordCount: number;
    chunks: LongFormChunk[];
    topics: string[];
    keyEntities: string[];
}
export interface ThinkTankSource {
    name: string;
    baseUrl: string;
    reliability: number;
    type: 'daily' | 'periodic' | 'research';
    regions: string[];
    rssUrl?: string;
    scrapeConfig: {
        listSelector: string;
        titleSelector: string;
        linkSelector: string;
        dateSelector: string;
        contentSelector: string;
        removeSelectors?: string[];
    };
}
declare const THINK_TANK_SOURCES: ThinkTankSource[];
/**
 * Chunk text into sections for retrieval
 */
declare function chunkText(text: string, targetChunkSize?: number): LongFormChunk[];
/**
 * Extract key entities from text
 */
declare function extractKeyEntities(text: string): string[];
/**
 * Detect topics from text
 */
declare function detectTopics(text: string): string[];
/**
 * Scrape full ISW daily assessment
 */
declare function scrapeISWFullReport(region: string): Promise<LongFormReport | null>;
/**
 * Scrape articles from think tank RSS feeds
 */
declare function scrapeThinkTankRSS(source: ThinkTankSource, region: string, limit?: number): Promise<LongFormReport[]>;
/**
 * Store long-form report in database
 */
declare function storeLongFormReport(report: LongFormReport): Promise<void>;
/**
 * Get recent long-form reports for a region
 */
declare function getRecentLongFormReports(region: string, limit?: number): Promise<LongFormReport[]>;
/**
 * Manual trigger to scrape ISW full report
 */
export declare const scrapeISWFull: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Manual trigger to scrape all think tanks
 */
export declare const scrapeThinkTanks: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get recent long-form intel for a region
 */
export declare const getLongFormIntel: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Scheduled daily scrape of think tanks
 */
export declare const dailyThinkTankScrape: import("firebase-functions/v2/scheduler").ScheduleFunction;
export { scrapeISWFullReport, scrapeThinkTankRSS, getRecentLongFormReports, storeLongFormReport, chunkText, extractKeyEntities, detectTopics, THINK_TANK_SOURCES };
//# sourceMappingURL=longform-scrapers.d.ts.map