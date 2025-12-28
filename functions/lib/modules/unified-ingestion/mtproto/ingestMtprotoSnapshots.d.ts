/**
 * Ingest MTProto snapshots into /articles
 *
 * Converts snapshots written by Pi into Article objects
 * using the same storeArticle() pipeline.
 *
 * MTProto is the CANONICAL ingestion path. Content is labeled with:
 * - source: "Telegram: {channel}"
 * - audit.extractionMethod: "mtproto"
 *
 * V1 PROBABILITY ENGINE:
 * After ingestion, calls updateMarketProbability for each affected market.
 * This creates PRE/POST snapshots for audit trail.
 * V1 invariant: probability does not change (learning OFF).
 */
export declare function ingestMtprotoSnapshots(): Promise<{
    ingested: number;
    errors: number;
    expired: number;
    curated: number;
    marketsUpdated: number;
}>;
//# sourceMappingURL=ingestMtprotoSnapshots.d.ts.map