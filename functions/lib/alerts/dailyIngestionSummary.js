"use strict";
/**
 * Daily Ingestion Summary - OSINT Packets Only (MEMORY-SAFE v3)
 *
 * Counts ONLY from osint_packets/{country}/* (canonical path)
 *
 * MEMORY-SAFE: Uses orderByKey().limitToLast(N) — O(1) memory, no index required.
 * Time filtering done client-side on bounded result set.
 *
 * @version 3.0.0 - orderByKey() rewrite (truly memory-safe)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.triggerDailySummary = exports.ingestionStats = exports.sloFreshnessCheck = exports.dailyIngestionSummary = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const discord_1 = require("./discord");
// ════════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ════════════════════════════════════════════════════════════════════════════════
const COUNTRIES = [
    'ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'syria', 'lebanon',
    'china', 'taiwan', 'northkorea', 'global'
];
// SLO thresholds (minutes)
const SLO_THRESHOLDS = {
    telegram: 60, // Alert if no telegram packet in 60 min
    isw: 1440 // Alert if no ISW packet in 24h
};
// ════════════════════════════════════════════════════════════════════════════════
// MEMORY-SAFE BOUNDS
// ════════════════════════════════════════════════════════════════════════════════
// Maximum records to fetch per country per query (keeps memory bounded)
const MAX_RECORDS_PER_QUERY = 500;
// ════════════════════════════════════════════════════════════════════════════════
// SOURCE NORMALIZATION
// ════════════════════════════════════════════════════════════════════════════════
function normalizeSource(packet) {
    const raw = packet.source || packet.sourceType || packet.origin || packet.provider || '';
    const lower = String(raw).toLowerCase();
    if (lower.includes('telegram') || lower.startsWith('t.me') || lower.includes('tg:')) {
        return 'telegram';
    }
    if (lower.includes('isw') || lower.includes('understandingwar') || lower.includes('institute for the study of war')) {
        return 'isw';
    }
    if (lower.includes('reuters') || lower.includes('ap news') || lower.includes('afp')) {
        return 'wire';
    }
    if (lower.includes('analysis') || lower.includes('critical threats')) {
        return 'analysis';
    }
    if (lower.includes('rss') || lower.includes('bbc') || lower.includes('guardian') || lower.includes('aljazeera')) {
        return 'news';
    }
    return 'other';
}
function getPacketTimestamp(packet) {
    var _a, _b, _c, _d, _e;
    return (_e = (_d = (_c = (_b = (_a = packet.ts) !== null && _a !== void 0 ? _a : packet.timestamp) !== null && _b !== void 0 ? _b : packet.ingestedAt) !== null && _c !== void 0 ? _c : packet.fetchedAt) !== null && _d !== void 0 ? _d : packet.publishedAt) !== null && _e !== void 0 ? _e : 0;
}
/**
 * Count packets from canonical path: osint_packets/{country}/*
 * MEMORY-SAFE: Uses orderByKey().limitToLast() — no index required
 * Time filtering done client-side on bounded result set
 */
async function countCanonicalPackets(since, until) {
    const db = (0, utils_1.getDb)();
    const result = {
        total: 0,
        bySource: {},
        byCountry: {},
        lastSeen: {},
        isBounded: false
    };
    // Process countries in parallel with bounded reads
    const countPromises = COUNTRIES.map(async (country) => {
        const countryResult = {
            total: 0,
            bySource: {},
            lastSeen: {},
            hitLimit: false
        };
        try {
            // MEMORY-SAFE: orderByKey() is O(1) and needs no index
            const snap = await db.ref(`osint_packets/${country}`)
                .orderByKey()
                .limitToLast(MAX_RECORDS_PER_QUERY)
                .once('value');
            if (!snap.exists()) {
                return { country, result: countryResult };
            }
            // Check if we hit the limit (may be undercounting)
            if (snap.numChildren() >= MAX_RECORDS_PER_QUERY) {
                countryResult.hitLimit = true;
            }
            // Iterate using forEach — no .val() on entire snapshot
            snap.forEach((child) => {
                // Skip the "packets" subfolder (legacy nested path)
                if (child.key === 'packets') {
                    return false; // continue
                }
                const packet = child.val();
                if (!packet || typeof packet !== 'object') {
                    return false; // continue
                }
                const ts = getPacketTimestamp(packet);
                // Filter by time range
                if (ts >= since && ts <= until) {
                    countryResult.total++;
                    const source = normalizeSource(packet);
                    countryResult.bySource[source] = (countryResult.bySource[source] || 0) + 1;
                    if (ts > (countryResult.lastSeen[source] || 0)) {
                        countryResult.lastSeen[source] = ts;
                    }
                }
                return false; // continue iteration
            });
        }
        catch (error) {
            firebase_functions_1.logger.debug(`[DailySummary] Failed to query ${country}: ${error.message}`);
        }
        return { country, result: countryResult };
    });
    // Aggregate results from all countries
    const countResults = await Promise.all(countPromises);
    for (const { country, result: countryResult } of countResults) {
        if (countryResult.total > 0) {
            result.total += countryResult.total;
            result.byCountry[country] = countryResult.total;
            for (const [source, count] of Object.entries(countryResult.bySource)) {
                result.bySource[source] = (result.bySource[source] || 0) + count;
            }
            for (const [source, ts] of Object.entries(countryResult.lastSeen)) {
                if (ts > (result.lastSeen[source] || 0)) {
                    result.lastSeen[source] = ts;
                }
            }
        }
        if (countryResult.hitLimit) {
            result.isBounded = true;
        }
    }
    return result;
}
/**
 * Check SLO freshness using bounded lookback
 */
async function checkSLOFreshness() {
    const now = Date.now();
    const lookback = now - (48 * 60 * 60 * 1000); // 48h lookback to find last packet
    const counts = await countCanonicalPackets(lookback, now);
    const statuses = [];
    for (const [source, thresholdMinutes] of Object.entries(SLO_THRESHOLDS)) {
        const lastSeen = counts.lastSeen[source] || null;
        const minutesSince = lastSeen ? Math.round((now - lastSeen) / 60000) : null;
        const breached = lastSeen === null || minutesSince > thresholdMinutes;
        statuses.push({
            source,
            threshold: thresholdMinutes,
            lastSeen,
            minutesSince,
            breached
        });
    }
    return statuses;
}
// ════════════════════════════════════════════════════════════════════════════════
// DISCORD FORMATTING
// ════════════════════════════════════════════════════════════════════════════════
function formatSummaryForDiscord(counts, sloStatuses, date) {
    const lines = [
        '📊 **Daily Ingestion Summary**',
        `Date: **${date}**`,
        `Total Packets (24h): **${counts.total}**${counts.isBounded ? '+' : ''}`,
        ''
    ];
    // Source breakdown
    lines.push('**By Source:**');
    const sources = Object.entries(counts.bySource).sort((a, b) => b[1] - a[1]);
    if (sources.length === 0) {
        lines.push('• ⚠️ No packets in last 24h');
    }
    else {
        for (const [source, count] of sources) {
            const emoji = source === 'telegram' ? '📱' : source === 'isw' ? '🔍' : '📄';
            lines.push(`• ${emoji} **${source}**: ${count}`);
        }
    }
    // SLO Status
    lines.push('', '**Freshness SLO:**');
    for (const slo of sloStatuses) {
        if (slo.breached) {
            const since = slo.minutesSince !== null ? `${slo.minutesSince}m ago` : 'NEVER';
            lines.push(`• 🚨 **${slo.source}**: BREACH (last: ${since}, SLO: ${slo.threshold}m)`);
        }
        else {
            lines.push(`• ✅ **${slo.source}**: OK (${slo.minutesSince}m ago)`);
        }
    }
    // Top countries
    lines.push('', '**Top Countries:**');
    const countries = Object.entries(counts.byCountry)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
    for (const [country, count] of countries) {
        lines.push(`• ${country}: ${count}`);
    }
    if (counts.isBounded) {
        lines.push('', `_(Counts may be approximate due to sampling limit of ${MAX_RECORDS_PER_QUERY} per region)_`);
    }
    return lines.join('\n');
}
// ════════════════════════════════════════════════════════════════════════════════
// SCHEDULED JOBS
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Daily summary at 09:00 UTC
 */
exports.dailyIngestionSummary = (0, scheduler_1.onSchedule)({
    schedule: '0 9 * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 120
}, async () => {
    firebase_functions_1.logger.info('[DailySummary] Starting (orderByKey, memory-safe)...');
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const yesterday = now - (24 * 60 * 60 * 1000);
    const date = new Date().toISOString().split('T')[0];
    try {
        const counts = await countCanonicalPackets(yesterday, now);
        const sloStatuses = await checkSLOFreshness();
        firebase_functions_1.logger.info(`[DailySummary] Total: ${counts.total}${counts.isBounded ? '+' : ''}, bySource: ${JSON.stringify(counts.bySource)}`);
        // Store summary
        await db.ref(`system/ingestion/dailySummary/${date}`).set(Object.assign(Object.assign({}, counts), { generatedAt: now }));
        await db.ref('system/ingestion/dailySummary/latest').set(Object.assign(Object.assign({}, counts), { date, generatedAt: now }));
        // Update attestations (backward compat)
        // V1 DISABLED: Non-authoritative Telegram attestation writer
        // This Cloud Function counts canonical packets, not actual ingestion.
        // The RPi MTProto pipeline is authoritative for Telegram ingestion.
        // await db.ref(`system/attestations/telegram/${date}`).set({
        //   status: (counts.bySource.telegram || 0) > 0 ? 'OK' : 'MISSING',
        //   articlesIngested: counts.bySource.telegram || 0,
        //   timestamp: now
        // });
        await db.ref(`system/attestations/isw/${date}`).set({
            status: (counts.bySource.isw || 0) > 0 ? 'OK' : 'MISSING',
            articlesIngested: counts.bySource.isw || 0,
            timestamp: now
        });
        // Send to Discord
        const cfgSnap = await db.ref('system/alerts/discord').once('value');
        const cfg = cfgSnap.val();
        if ((cfg === null || cfg === void 0 ? void 0 : cfg.enabled) && cfg.webhookUrl) {
            const message = formatSummaryForDiscord(counts, sloStatuses, date);
            await (0, discord_1.sendDiscord)(cfg.webhookUrl, message);
        }
        firebase_functions_1.logger.info('[DailySummary] Complete');
    }
    catch (error) {
        firebase_functions_1.logger.error('[DailySummary] Error:', error);
    }
});
/**
 * SLO check every 15 minutes (state-change alerts only)
 */
exports.sloFreshnessCheck = (0, scheduler_1.onSchedule)({
    schedule: '*/15 * * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60
}, async () => {
    const db = (0, utils_1.getDb)();
    try {
        const sloStatuses = await checkSLOFreshness();
        // Get previous state
        const prevSnap = await db.ref('system/slo/lastState').once('value');
        const prevState = prevSnap.val() || {};
        // Check for state changes
        const alerts = [];
        const newState = {};
        for (const slo of sloStatuses) {
            newState[slo.source] = slo.breached;
            const wasBreached = prevState[slo.source] === true;
            if (slo.breached && !wasBreached) {
                const since = slo.minutesSince !== null ? `${slo.minutesSince}m ago` : 'NEVER';
                alerts.push(`🚨 **${slo.source.toUpperCase()} SLO BREACH**: Last packet ${since} (threshold: ${slo.threshold}m)`);
            }
            else if (!slo.breached && wasBreached) {
                alerts.push(`✅ **${slo.source.toUpperCase()} RECOVERED**: Last packet ${slo.minutesSince}m ago`);
            }
        }
        // Save new state
        await db.ref('system/slo/lastState').set(newState);
        await db.ref('system/slo/lastCheck').set({
            timestamp: Date.now(),
            statuses: sloStatuses
        });
        // Send alerts on state change only
        if (alerts.length > 0) {
            const cfgSnap = await db.ref('system/alerts/discord').once('value');
            const cfg = cfgSnap.val();
            if ((cfg === null || cfg === void 0 ? void 0 : cfg.enabled) && cfg.webhookUrl) {
                await (0, discord_1.sendDiscord)(cfg.webhookUrl, alerts.join('\n\n'));
            }
            firebase_functions_1.logger.warn(`[SLO] State changes: ${alerts.join(' | ')}`);
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('[SLO] Error:', error);
    }
});
// ════════════════════════════════════════════════════════════════════════════════
// HTTP ENDPOINTS
// ════════════════════════════════════════════════════════════════════════════════
/**
 * GET /ingestionStats?hours=24
 * MEMORY-SAFE: Uses orderByKey().limitToLast() — no index required
 */
exports.ingestionStats = (0, https_1.onRequest)({ cors: true, memory: '256MiB', timeoutSeconds: 60 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const hours = Math.min(parseInt(req.query.hours) || 24, 168); // Max 7 days
        const now = Date.now();
        const since = now - (hours * 60 * 60 * 1000);
        const counts = await countCanonicalPackets(since, now);
        const sloStatuses = await checkSLOFreshness();
        res.json(Object.assign(Object.assign({ memorySafe: true, queryMethod: 'orderByKey', maxRecordsPerCountry: MAX_RECORDS_PER_QUERY, isApproximate: counts.isBounded, hours, since: new Date(since).toISOString(), until: new Date(now).toISOString() }, counts), { slo: sloStatuses, note: counts.isBounded
                ? `Counts may be approximate (sampled max ${MAX_RECORDS_PER_QUERY} per region)`
                : 'Counts are exact within the time window' }));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Manual trigger
 */
exports.triggerDailySummary = (0, https_1.onRequest)({ cors: true, memory: '256MiB', timeoutSeconds: 120 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const now = Date.now();
        const yesterday = now - (24 * 60 * 60 * 1000);
        const date = new Date().toISOString().split('T')[0];
        const counts = await countCanonicalPackets(yesterday, now);
        const sloStatuses = await checkSLOFreshness();
        if (req.query.discord === 'true') {
            const db = (0, utils_1.getDb)();
            const cfgSnap = await db.ref('system/alerts/discord').once('value');
            const cfg = cfgSnap.val();
            if ((cfg === null || cfg === void 0 ? void 0 : cfg.enabled) && cfg.webhookUrl) {
                const message = formatSummaryForDiscord(counts, sloStatuses, date);
                await (0, discord_1.sendDiscord)(cfg.webhookUrl, message);
            }
        }
        res.json(Object.assign(Object.assign({ memorySafe: true, queryMethod: 'orderByKey', isApproximate: counts.isBounded, date }, counts), { slo: sloStatuses }));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=dailyIngestionSummary.js.map