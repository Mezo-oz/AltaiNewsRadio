"use strict";
/**
 * RUNTIME CONFIG - TUNABLE CONSTANTS
 *
 * All tunable constants in one place.
 * Supports Firebase Remote Config override.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CONFIG = void 0;
exports.getConfig = getConfig;
exports.getConfigSync = getConfigSync;
exports.updateConfig = updateConfig;
exports.getEvidenceMassNormalization = getEvidenceMassNormalization;
exports.getTierWeight = getTierWeight;
exports.getSlackWebhookUrl = getSlackWebhookUrl;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
exports.DEFAULT_CONFIG = {
    // Evidence scoring
    evidenceMassNormalization: 5.0,
    tierWeights: { tier1: 1.0, tier2: 0.7, tier3: 0.4 },
    recencyWeights: { veryFresh: 1.0, fresh: 0.8, recent: 0.5, aging: 0.3, stale: 0.1 },
    // Eligibility thresholds
    minEvidenceMassToAssess: 0.25,
    minEvidenceMassForTriage: 0.10,
    minSourceDiversity: 0.2,
    maxDaysStale: 7,
    minRecentPackets: 2,
    recentWindowHours: 72,
    // Fallback limits
    maxFallbackPerMarketPerWeek: 1,
    minHoursBetweenAssessments: 6,
    // Source attribution
    maxSourcesDisplayed: 8,
    minSourcesDisplayed: 2,
    // Cost estimates
    costDeepAssessment: 0.08,
    costTriageAssessment: 0.02,
    costFallbackAssessment: 0.05,
    // Freshness SLO
    freshnessSLOWindowHours: 24,
    // Alerting
    alertOnStaleCountries: true,
    alertOnAnomalies: true,
    slackWebhookUrl: undefined
};
// ═══════════════════════════════════════════════════════════════════════════════
// RUNTIME CONFIG CACHE
// ═══════════════════════════════════════════════════════════════════════════════
let cachedConfig = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
async function getConfig() {
    const now = Date.now();
    if (cachedConfig && (now - cacheTimestamp) < CACHE_TTL_MS) {
        return cachedConfig;
    }
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref('config/runtime').once('value');
        if (snapshot.exists()) {
            const remoteConfig = snapshot.val();
            cachedConfig = Object.assign(Object.assign({}, exports.DEFAULT_CONFIG), remoteConfig);
        }
        else {
            cachedConfig = exports.DEFAULT_CONFIG;
        }
        cacheTimestamp = now;
        return cachedConfig;
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[Config] Failed to load remote config: ${error.message}`);
        return exports.DEFAULT_CONFIG;
    }
}
function getConfigSync() {
    return cachedConfig || exports.DEFAULT_CONFIG;
}
async function updateConfig(updates) {
    try {
        const db = (0, utils_1.getDb)();
        await db.ref('config/runtime').update(Object.assign(Object.assign({}, updates), { updatedAt: new Date().toISOString() }));
        cachedConfig = null; // Invalidate cache
        firebase_functions_1.logger.info(`[Config] Updated: ${Object.keys(updates).join(', ')}`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Config] Update failed: ${error.message}`);
        throw error;
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// CONVENIENCE GETTERS
// ═══════════════════════════════════════════════════════════════════════════════
async function getEvidenceMassNormalization() {
    const config = await getConfig();
    return config.evidenceMassNormalization;
}
async function getTierWeight(tier) {
    const config = await getConfig();
    const key = `tier${tier}`;
    return config.tierWeights[key];
}
async function getSlackWebhookUrl() {
    const config = await getConfig();
    return config.slackWebhookUrl;
}
//# sourceMappingURL=config.js.map