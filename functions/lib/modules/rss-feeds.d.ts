/**
 * RSS Feeds Module
 *
 * News ingestion from RSS feeds.
 */
export declare const ingestRSSHourly: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const ingestRSSFull: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const ingestRSSNow: import("firebase-functions/v2/https").HttpsFunction;
export declare const getRSSStatus: import("firebase-functions/v2/https").HttpsFunction;
export declare const addRSSFeed: import("firebase-functions/v2/https").HttpsFunction;
export declare const updateRSSFeed: import("firebase-functions/v2/https").HttpsFunction;
export declare const testRSSFeed: import("firebase-functions/v2/https").HttpsFunction;
export declare const createEmergingRegion: import("firebase-functions/v2/https").HttpsFunction;
export declare const listEmergingRegions: import("firebase-functions/v2/https").HttpsFunction;
export declare const testRSSIngestion: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=rss-feeds.d.ts.map