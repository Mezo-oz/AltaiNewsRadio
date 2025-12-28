/**
 * Write daily Telegram attestation
 *
 * FIXED: Now reads from correct MTProto paths:
 * - system/ingestion/lastRunByCategory/telegram_mtproto (heartbeat)
 * - system/mtproto/usage/{YYYY-MM-DD} (daily totals)
 */
export declare function writeTelegramDailyAttestation(): Promise<void>;
//# sourceMappingURL=telegramAttestation.d.ts.map