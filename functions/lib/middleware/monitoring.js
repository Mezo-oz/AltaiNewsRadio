"use strict";
/**
 * Monitoring & Alerting
 *
 * Structured logs for:
 * - Rate limit blocks
 * - Auth failures
 * - Premium gating
 * - LLM calls (counts + cost estimates)
 *
 * Alerts via Discord for:
 * - Request spikes
 * - Error spikes
 * - LLM spend thresholds
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.logRateLimit = logRateLimit;
exports.logAuthFailure = logAuthFailure;
exports.logAuthSuccess = logAuthSuccess;
exports.logPremiumGate = logPremiumGate;
exports.logLLMCall = logLLMCall;
exports.logError = logError;
exports.getDailyCost = getDailyCost;
exports.checkAlertThresholds = checkAlertThresholds;
exports.alertCriticalError = alertCriticalError;
exports.alertSecurityEvent = alertSecurityEvent;
const firebase_functions_1 = require("firebase-functions");
const firestore_1 = require("firebase-admin/firestore");
const firestore = (0, firestore_1.getFirestore)();
// Discord webhook for ops alerts
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK_INGESTION || '';
/**
 * Log structured event
 */
function logEvent(event) {
    // Add common fields
    const enriched = Object.assign(Object.assign({}, event), { timestamp: Date.now(), environment: process.env.NODE_ENV || 'development' });
    // Log to Cloud Logging (structured)
    firebase_functions_1.logger.info(JSON.stringify(enriched));
    // Also write to Firestore for querying (optional, disable if cost concern)
    if (event.type === 'error' || event.type === 'llm_call') {
        writeToFirestore(enriched).catch(() => { });
    }
}
/**
 * Write critical events to Firestore for querying
 */
async function writeToFirestore(event) {
    try {
        await firestore.collection('monitoring_events').add(Object.assign(Object.assign({}, event), { createdAt: firestore_1.FieldValue.serverTimestamp() }));
    }
    catch (error) {
        // Don't log recursively
    }
}
// ============================================================
// EVENT LOGGERS
// ============================================================
function logRateLimit(params) {
    logEvent(Object.assign({ type: 'rate_limit', service: 'api' }, params));
}
function logAuthFailure(params) {
    logEvent(Object.assign({ type: 'auth_failure', service: 'auth' }, params));
}
function logAuthSuccess(params) {
    logEvent(Object.assign({ type: 'auth_success', service: 'auth' }, params));
}
function logPremiumGate(params) {
    logEvent(Object.assign({ type: 'premium_gate', service: 'billing' }, params));
}
function logLLMCall(params) {
    const totalTokens = params.promptTokens + params.completionTokens;
    // Estimate cost (rough, update with actual pricing)
    const costPer1kTokens = {
        'gemini-1.5-pro': 0.00125,
        'gemini-1.5-flash': 0.000075,
        'gpt-4-turbo': 0.01,
        'gpt-4o': 0.005,
        'gpt-3.5-turbo': 0.0005
    };
    const rate = costPer1kTokens[params.model] || 0.001;
    const estimatedCost = (totalTokens / 1000) * rate;
    logEvent(Object.assign({ type: 'llm_call', service: 'llm', totalTokens,
        estimatedCost }, params));
    // Update daily cost tracker
    updateDailyCost(estimatedCost).catch(() => { });
}
function logError(params) {
    logEvent(Object.assign({ type: 'error', service: 'api' }, params));
}
// ============================================================
// COST TRACKING
// ============================================================
/**
 * Update daily LLM cost counter
 */
async function updateDailyCost(cost) {
    const today = new Date().toISOString().split('T')[0];
    const docRef = firestore.doc(`monitoring_daily/${today}`);
    try {
        await firestore.runTransaction(async (tx) => {
            const doc = await tx.get(docRef);
            if (doc.exists) {
                tx.update(docRef, {
                    llmCost: firestore_1.FieldValue.increment(cost),
                    llmCalls: firestore_1.FieldValue.increment(1),
                    updatedAt: firestore_1.FieldValue.serverTimestamp()
                });
            }
            else {
                tx.set(docRef, {
                    date: today,
                    llmCost: cost,
                    llmCalls: 1,
                    errors: 0,
                    rateLimitBlocks: 0,
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                    updatedAt: firestore_1.FieldValue.serverTimestamp()
                });
            }
        });
    }
    catch (error) {
        // Non-critical
    }
}
/**
 * Get daily cost summary
 */
async function getDailyCost(date) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    try {
        const doc = await firestore.doc(`monitoring_daily/${targetDate}`).get();
        return doc.exists ? doc.data() : null;
    }
    catch (_a) {
        return null;
    }
}
// ============================================================
// ALERTING
// ============================================================
/**
 * Send alert to Discord
 */
async function sendDiscordAlert(title, message, color = 0xFF0000) {
    if (!DISCORD_WEBHOOK)
        return;
    try {
        await fetch(DISCORD_WEBHOOK, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                embeds: [{
                        title,
                        description: message.slice(0, 4000),
                        color,
                        timestamp: new Date().toISOString(),
                        footer: { text: 'ALTAI Monitoring' }
                    }]
            })
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Monitoring] Failed to send Discord alert');
    }
}
/**
 * Check and alert on thresholds
 * Run this periodically (e.g., every hour)
 */
async function checkAlertThresholds() {
    const today = new Date().toISOString().split('T')[0];
    const stats = await getDailyCost(today);
    if (!stats)
        return;
    // LLM cost threshold ($10/day default)
    const LLM_COST_THRESHOLD = parseFloat(process.env.LLM_COST_ALERT_THRESHOLD || '10');
    if (stats.llmCost > LLM_COST_THRESHOLD) {
        await sendDiscordAlert('💸 LLM Cost Alert', `Daily LLM cost has exceeded $${LLM_COST_THRESHOLD}.\n\nCurrent: $${stats.llmCost.toFixed(2)}\nCalls: ${stats.llmCalls}`, 0xFF8C00);
    }
    // Error spike threshold
    const ERROR_THRESHOLD = parseInt(process.env.ERROR_ALERT_THRESHOLD || '100', 10);
    if (stats.errors > ERROR_THRESHOLD) {
        await sendDiscordAlert('🚨 Error Spike Alert', `Daily error count has exceeded ${ERROR_THRESHOLD}.\n\nCurrent: ${stats.errors}`, 0xFF0000);
    }
}
/**
 * Alert on immediate critical errors
 */
async function alertCriticalError(errorCode, message, context) {
    await sendDiscordAlert(`🚨 Critical Error: ${errorCode}`, `${message}\n\n\`\`\`json\n${JSON.stringify(context || {}, null, 2).slice(0, 1500)}\n\`\`\``, 0xFF0000);
}
/**
 * Alert on security events
 */
async function alertSecurityEvent(eventType, details) {
    await sendDiscordAlert(`🔐 Security Event: ${eventType}`, `\`\`\`json\n${JSON.stringify(details, null, 2).slice(0, 1500)}\n\`\`\``, 0xFF00FF);
}
//# sourceMappingURL=monitoring.js.map