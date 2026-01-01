/**
 * Write daily Telegram attestation
 *
 * Reads from MTProto forwarder output paths:
 * - system/mtproto/usage/{YYYY-MM-DD}         → daily totals (articlesIngested)
 * - system/mtproto/lastRequestByChannel       → per-channel last activity (channelsSeen)
 * - system/mtproto/channels                   → registered channel list (channelsEnqueued)
 *
 * STATUS LOGIC (MTProto-aware):
 * - success:      articlesIngested > 0
 * - low_coverage: forwarder activity detected but no articles yet
 * - failed:       no indication that forwarder ran at all
 *
 * NOTE:
 * MTProto is asynchronous. A run with 0 articles is NORMAL and must NOT
 * be classified as a failure if channels were enqueued or checked.
 */
export declare function writeTelegramDailyAttestation(): Promise<{
    generatedAt: number;
    hash: string;
    status: "success" | "failed" | "low_coverage";
    articlesIngested: any;
    channelsEnqueued: number;
    channelsSeen: number;
    date: string;
    method: string;
    runner: string;
}>;
export declare function alertIfFailed(source: string, date: string, status: string): Promise<void>;
//# sourceMappingURL=telegramAttestation.d.ts.map