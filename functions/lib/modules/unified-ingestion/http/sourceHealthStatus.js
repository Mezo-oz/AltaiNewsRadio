"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sourceHealthStatus = void 0;
const https_1 = require("firebase-functions/v2/https");
const context_1 = require("../context");
const sourceRegistry_1 = require("../sources/sourceRegistry");
/**
 * Source health status - shows circuit breaker state for all sources
 */
exports.sourceHealthStatus = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a, _b, _c;
    if ((0, context_1.handleCors)(res, req.method))
        return;
    const db = (0, context_1.getDb)();
    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];
    try {
        // Get all source health states
        const healthSnap = await db.ref('source_health').once('value');
        const healthData = healthSnap.val() || {};
        const sources = {};
        // Check each registered source
        for (const [domain, config] of Object.entries(sourceRegistry_1.SOURCE_REGISTRY)) {
            const domainKey = domain.replace(/\./g, '_');
            const health = ((_a = healthData[domainKey]) === null || _a === void 0 ? void 0 : _a.state) || {};
            const dailyStats = ((_c = (_b = healthData[domainKey]) === null || _b === void 0 ? void 0 : _b.daily) === null || _c === void 0 ? void 0 : _c[today]) || {};
            const isPaused = health.pausedUntil && health.pausedUntil > now;
            sources[domain] = {
                name: config.name,
                tier: config.reliabilityTier,
                type: config.sourceType,
                status: isPaused ? 'paused' : health.consecutiveFailures > 0 ? 'degraded' : 'healthy',
                consecutiveFailures: health.consecutiveFailures || 0,
                pausedUntil: isPaused ? new Date(health.pausedUntil).toISOString() : null,
                lastSuccess: health.lastSuccess ? new Date(health.lastSuccess).toISOString() : null,
                lastError: health.lastError || null,
                lastErrorTime: health.lastErrorTime ? new Date(health.lastErrorTime).toISOString() : null,
                today: {
                    successes: dailyStats.successes || 0,
                    failures: dailyStats.failures || 0,
                    quarantined: dailyStats.quarantined || 0,
                }
            };
        }
        // Calculate summary
        const pausedSources = Object.values(sources).filter((s) => s.status === 'paused');
        const degradedSources = Object.values(sources).filter((s) => s.status === 'degraded');
        res.json({
            timestamp: now,
            summary: {
                totalSources: Object.keys(sources).length,
                healthy: Object.values(sources).filter((s) => s.status === 'healthy').length,
                degraded: degradedSources.length,
                paused: pausedSources.length,
            },
            pausedSources: pausedSources.map((s) => ({
                name: s.name,
                pausedUntil: s.pausedUntil,
                reason: s.lastError
            })),
            sources
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=sourceHealthStatus.js.map