import type { IngestionRun } from "../core/types";
/**
 * Ingest from Telegram channels (WEB SCRAPING - SECONDARY)
 *
 * ⚠️ NOT FOR PRODUCTION USE
 * Production uses MTProto via scheduledTelegramIngestion + scheduledMtprotoIngestion
 *
 * This function is retained for:
 * - Manual testing
 * - Preview/thumbnail extraction
 * - Debugging
 */
export declare function ingestFromTelegram(channels?: string[]): Promise<IngestionRun>;
//# sourceMappingURL=ingestFromTelegram.d.ts.map