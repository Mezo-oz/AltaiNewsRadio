"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSourceHealth = getSourceHealth;
exports.isSourcePaused = isSourcePaused;
exports.recordSourceSuccess = recordSourceSuccess;
exports.recordSourceFailure = recordSourceFailure;
exports.recordQuarantine = recordQuarantine;
const context_1 = require("../context");
const logging_1 = require("../shared/logging"); // Fixed: was ../index (circular)
const constants_1 = require("../core/constants");
/**
 * Get source health state from DB
 */
async function getSourceHealth(domain) {
    const db = (0, context_1.getDb)();
    const snap = await db.ref(`source_health/${domain.replace(/\./g, '_')}/state`).once('value');
    if (snap.exists()) {
        return snap.val();
    }
    return {
        domain,
        consecutiveFailures: 0,
        pausedUntil: null,
        lastSuccess: null,
        lastError: null,
        lastErrorTime: null,
        totalFailures24h: 0,
        totalSuccesses24h: 0,
    };
}
/**
 * Check if source is paused (circuit breaker open)
 */
async function isSourcePaused(domain) {
    const health = await getSourceHealth(domain);
    const now = Date.now();
    if (health.pausedUntil && health.pausedUntil > now) {
        return {
            paused: true,
            reason: `Paused after ${health.consecutiveFailures} consecutive failures: ${health.lastError}`,
            resumesAt: health.pausedUntil
        };
    }
    return { paused: false };
}
/**
 * Record source fetch success - resets circuit breaker
 */
async function recordSourceSuccess(domain) {
    const db = (0, context_1.getDb)();
    const path = `source_health/${domain.replace(/\./g, '_')}/state`;
    await db.ref(path).update({
        consecutiveFailures: 0,
        pausedUntil: null,
        lastSuccess: Date.now(),
    });
    // Increment 24h success counter
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/successes`)
        .transaction((current) => (current || 0) + 1);
}
/**
 * Record source fetch failure - may trip circuit breaker
 */
async function recordSourceFailure(domain, error) {
    const db = (0, context_1.getDb)();
    const path = `source_health/${domain.replace(/\./g, '_')}/state`;
    const health = await getSourceHealth(domain);
    const newFailures = health.consecutiveFailures + 1;
    const now = Date.now();
    const updates = {
        consecutiveFailures: newFailures,
        lastError: error,
        lastErrorTime: now,
    };
    // Trip circuit breaker if too many failures
    let tripped = false;
    let pausedUntil;
    if (newFailures >= constants_1.CIRCUIT_BREAKER_CONFIG.maxConsecutiveFailures) {
        pausedUntil = now + constants_1.CIRCUIT_BREAKER_CONFIG.pauseDurationMs;
        updates.pausedUntil = pausedUntil;
        tripped = true;
        context_1.logger.error(`[CircuitBreaker] TRIPPED for ${domain}: ${newFailures} consecutive failures. Paused until ${new Date(pausedUntil).toISOString()}`);
        // Alert on circuit breaker trip
        await (0, logging_1.alertIngestionFailure)('circuit_breaker', 'source_paused', {
            domain,
            consecutiveFailures: newFailures,
            lastError: error,
            pausedUntil: new Date(pausedUntil).toISOString()
        });
    }
    await db.ref(path).update(updates);
    // Increment 24h failure counter
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/failures`)
        .transaction((current) => (current || 0) + 1);
    return { tripped, pausedUntil };
}
/**
 * Record quarantine event for monitoring
 */
async function recordQuarantine(domain, reason) {
    const db = (0, context_1.getDb)();
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/quarantined`)
        .transaction((current) => (current || 0) + 1);
    context_1.logger.warn(`[Quarantine] Article from ${domain} quarantined: ${reason}`);
}
//# sourceMappingURL=sourceHealth.js.map