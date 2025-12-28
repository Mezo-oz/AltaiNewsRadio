"use strict";
// sources/telegramRegistry.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.TELEGRAM_CHANNELS = exports.TELEGRAM_SOURCES = void 0;
exports.assertTelegramRegistryEnabled = assertTelegramRegistryEnabled;
exports.getTelegramSourceConfig = getTelegramSourceConfig;
// NOTE:
// Unified Telegram ingestion is intentionally DISABLED.
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// These registries are placeholders and must not be used unless populated.
exports.TELEGRAM_SOURCES = {};
exports.TELEGRAM_CHANNELS = {};
/**
 * Call this ONLY inside unified Telegram schedulers / runners.
 * This prevents silent no-op ingestion while keeping deploys safe.
 */
function assertTelegramRegistryEnabled() {
    if (Object.keys(exports.TELEGRAM_SOURCES).length === 0) {
        throw new Error('[FATAL] Unified Telegram ingestion is disabled. ' +
            'Telegram ingestion is handled via telegram-primary.');
    }
}
function getTelegramSourceConfig(channel) {
    return exports.TELEGRAM_SOURCES[channel];
}
//# sourceMappingURL=telegramRegistry.js.map