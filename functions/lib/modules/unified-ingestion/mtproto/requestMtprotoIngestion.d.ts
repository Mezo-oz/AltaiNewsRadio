/**
 * Request MTProto ingestion for a channel
 *
 * This is now the PRIMARY ingestion path, not a fallback.
 * Called by scheduler for ALL channels.
 * Rate limited: 1 request per channel per 30 minutes
 *
 * @param sourceKey - Internal registry key (for tracking/logging)
 * @param target - REAL Telegram identifier (username or ID) - what MTProto fetches
 * @param tier - Source tier (1, 2, or 3)
 * @param reason - Why this request was made
 */
export declare function requestMtprotoIngestion(sourceKey: string, target: string, tier: number, reason: string): Promise<void>;
/**
 * Expire stale MTProto requests that Pi never processed
 * Prevents zombie "pending" state if Pi is down
 */
export declare function expireStaleRequests(): Promise<number>;
/**
 * Record MTProto usage for proof-of-non-use auditing
 * Tracks daily totals at /system/mtproto/usage/{YYYY-MM-DD}
 */
export declare function recordMtprotoUsage(ingested: number, curated?: number): Promise<void>;
//# sourceMappingURL=requestMtprotoIngestion.d.ts.map