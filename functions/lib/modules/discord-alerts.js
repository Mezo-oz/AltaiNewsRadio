"use strict";
/**
 * Discord Alerts for Cloud Functions
 *
 * Add this file to functions/src/modules/discord-alerts.ts
 * Then import and use in unified-ingestion.ts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AlertColor = void 0;
exports.postDiscordAlert = postDiscordAlert;
exports.alertCritical = alertCritical;
exports.alertWarning = alertWarning;
exports.alertSuccess = alertSuccess;
const firebase_functions_1 = require("firebase-functions");
// Get webhook from environment
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK_INGESTION || '';
/**
 * Post alert to Discord
 */
async function postDiscordAlert(title, message, color = 0xFF0000 // Red by default
) {
    if (!DISCORD_WEBHOOK) {
        firebase_functions_1.logger.debug('[Discord] No webhook configured, skipping alert');
        return;
    }
    try {
        const response = await fetch(DISCORD_WEBHOOK, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                embeds: [{
                        title,
                        description: message.slice(0, 4000), // Discord limit
                        color,
                        timestamp: new Date().toISOString(),
                        footer: { text: 'ALTAI Cloud Alert' }
                    }]
            })
        });
        if (!response.ok) {
            firebase_functions_1.logger.warn('[Discord] Alert failed:', response.status);
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('[Discord] Alert error:', error.message);
    }
}
/**
 * Alert colors
 */
exports.AlertColor = {
    RED: 0xFF0000, // Critical/Error
    ORANGE: 0xFF8C00, // Warning
    GREEN: 0x00FF00, // Success
    BLUE: 0x0099FF, // Info
};
/**
 * Pre-formatted alert helpers
 */
async function alertCritical(title, details) {
    await postDiscordAlert(`🚨 ${title}`, '```json\n' + JSON.stringify(details, null, 2).slice(0, 3500) + '\n```', exports.AlertColor.RED);
}
async function alertWarning(title, details) {
    await postDiscordAlert(`⚠️ ${title}`, '```json\n' + JSON.stringify(details, null, 2).slice(0, 3500) + '\n```', exports.AlertColor.ORANGE);
}
async function alertSuccess(title, message) {
    await postDiscordAlert(`✅ ${title}`, message, exports.AlertColor.GREEN);
}
//# sourceMappingURL=discord-alerts.js.map