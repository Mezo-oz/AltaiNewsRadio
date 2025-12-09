/**
 * Historical ISW Archive Scraper
 *
 * Scrapes historical ISW (Institute for the Study of War) reports
 * using pagination-based crawling of understandingwar.org/research/
 */
/**
 * Get ISW archive URLs by crawling paginated research pages
 */
export declare const getISWArchiveUrls: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Scrape ISW reports from cached URL listing
 */
export declare const scrapeISWFromListing: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Scrape ISW archive using date-based URL generation
 */
export declare const scrapeISWArchive: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Scrape a specific date
 */
export declare const scrapeISWByDate: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get available ISW archives info
 */
export declare const getISWArchives: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get report type info
 */
export declare const getISWReportTypes: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get scraping progress
 */
export declare const getScrapeProgress: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Test ISW scraping
 */
export declare const testISWScrape: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=isw-historical.d.ts.map