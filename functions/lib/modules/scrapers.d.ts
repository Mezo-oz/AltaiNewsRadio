/**
 * Scrapers Module
 *
 * Daily intelligence scrapers and manual triggers.
 */
export declare const SOURCE_MATRIX: Record<string, {
    reliability: number;
    bias: string;
    type: string;
    baseUrl: string;
}>;
export declare const REGION_SEARCH_TERMS: Record<string, string[]>;
export declare function getSourceConfig(sourceName: string): {
    reliability: number;
    bias: string;
    type: string;
    baseUrl: string;
} | {
    reliability: number;
    bias: string;
    type: string;
};
interface ScrapedReport {
    headline: string;
    snippet: string;
    url: string;
    timestamp: number;
    source: string;
    region: string;
}
declare function scrapeISW(region?: string, limit?: number): Promise<ScrapedReport[]>;
declare function scrapeReuters(region?: string, limit?: number): Promise<ScrapedReport[]>;
declare function scrapeGenericNews(source: string, url: string, region: string, limit?: number): Promise<ScrapedReport[]>;
declare function ingestReports(reports: ScrapedReport[]): Promise<{
    ingested: number;
    errors: number;
}>;
export declare const runDailyScraper: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const runScrapersNow: import("firebase-functions/v2/https").HttpsFunction;
export declare const runISWScraperNow: import("firebase-functions/v2/https").HttpsFunction;
export declare const getScraperHealth: import("firebase-functions/v2/https").HttpsFunction;
export declare const getDataLineage: import("firebase-functions/v2/https").HttpsFunction;
export declare const getIngestionStatus: import("firebase-functions/v2/https").HttpsFunction;
export declare const intelHeartbeat: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const checkIntelHealth: import("firebase-functions/v2/https").HttpsFunction;
export declare const emergencyBackfill: import("firebase-functions/v2/https").HttpsFunction;
export declare const backfillIntel: import("firebase-functions/v2/https").HttpsFunction;
export { scrapeISW, scrapeReuters, scrapeGenericNews, ingestReports };
//# sourceMappingURL=scrapers.d.ts.map