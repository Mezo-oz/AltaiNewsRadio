"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dailyAttestationSummary = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const utils_1 = require("../utils");
const discord_1 = require("./discord");
exports.dailyAttestationSummary = (0, scheduler_1.onSchedule)({
    schedule: '0 9 * * *', // 09:00 UTC daily
    timeZone: 'UTC',
}, async () => {
    const db = (0, utils_1.getDb)();
    const today = new Date().toISOString().split('T')[0];
    const cfgSnap = await db.ref('system/alerts/discord').once('value');
    const cfg = cfgSnap.val();
    if (!(cfg === null || cfg === void 0 ? void 0 : cfg.enabled) || !cfg.webhookUrl) {
        return;
    }
    const sources = ['telegram', 'isw'];
    const lines = [
        '📊 **Daily Ingestion Summary**',
        `Date: **${today}**`,
        '',
    ];
    for (const source of sources) {
        const snap = await db
            .ref(`system/attestations/${source}/${today}`)
            .once('value');
        const att = snap.val();
        if (!att) {
            lines.push(`• **${source}**: ⚠️ MISSING`);
            continue;
        }
        const status = String(att.status || 'unknown').toUpperCase();
        const articles = typeof att.articlesIngested === 'number'
            ? ` — articles: ${att.articlesIngested}`
            : '';
        lines.push(`• **${source}**: **${status}**${articles}`);
    }
    await (0, discord_1.sendDiscord)(cfg.webhookUrl, lines.join('\n'));
});
//# sourceMappingURL=dailyAttestationSummary.js.map