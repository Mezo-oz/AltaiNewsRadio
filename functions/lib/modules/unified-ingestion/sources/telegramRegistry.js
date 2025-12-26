"use strict";
// sources/telegramRegistry.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.TELEGRAM_CHANNELS = exports.TELEGRAM_SOURCES = void 0;
exports.getTelegramSourceConfig = getTelegramSourceConfig;
exports.TELEGRAM_SOURCES = {};
exports.TELEGRAM_CHANNELS = {};
function getTelegramSourceConfig(channel) {
    return exports.TELEGRAM_SOURCES[channel];
}
//# sourceMappingURL=telegramRegistry.js.map