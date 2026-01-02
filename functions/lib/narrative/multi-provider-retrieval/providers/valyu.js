"use strict";
/**
 * ValyuProvider - Tier C provider for optional context
 * NEVER used for quantitative or authoritative facts
 * @module narrative/multi-provider-retrieval/providers/valyu
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ValyuProvider = void 0;
exports.isValyuEnabled = isValyuEnabled;
exports.logValyuUsage = logValyuUsage;
const firebase_functions_1 = require("firebase-functions");
const config_1 = require("../config");
const utils_1 = require("../../../utils");
const rtdb_utils_1 = require("../../rtdb-utils");
// ═══════════════════════════════════════════════════════════════════════════════
// RATE LIMITING (RTDB-backed for stateless functions)
// ═══════════════════════════════════════════════════════════════════════════════
function getHourlyKey() {
    const now = new Date();
    return now.toISOString().slice(0, 13); // YYYY-MM-DDTHH
}
function getDailyKey() {
    const now = new Date();
    return now.toISOString().slice(0, 10); // YYYY-MM-DD
}
async function checkValyuRateLimit() {
    try {
        const db = (0, utils_1.getDb)();
        const hourlyKey = getHourlyKey();
        const dailyKey = getDailyKey();
        const hourlyRef = db.ref(`system/rate_limits/valyu/hourly/${hourlyKey}/count`);
        const hourlySnap = await hourlyRef.once('value');
        const hourlyCount = hourlySnap.val() || 0;
        if (hourlyCount >= config_1.VALYU_RATE_LIMIT_HOURLY) {
            return { allowed: false, reason: `hourly limit (${config_1.VALYU_RATE_LIMIT_HOURLY})` };
        }
        const dailyRef = db.ref(`system/rate_limits/valyu/daily/${dailyKey}/count`);
        const dailySnap = await dailyRef.once('value');
        const dailyCount = dailySnap.val() || 0;
        if (dailyCount >= config_1.VALYU_RATE_LIMIT_DAILY) {
            return { allowed: false, reason: `daily limit (${config_1.VALYU_RATE_LIMIT_DAILY})` };
        }
        await hourlyRef.transaction((current) => (current || 0) + 1);
        await dailyRef.transaction((current) => (current || 0) + 1);
        return { allowed: true };
    }
    catch (error) {
        firebase_functions_1.logger.warn('[ValyuProvider] Rate limit check failed, allowing request:', error);
        return { allowed: true };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// VALYU ENABLED CHECK
// ═══════════════════════════════════════════════════════════════════════════════
function isValyuEnabled() {
    var _a, _b;
    try {
        const config = process.env.FIREBASE_CONFIG ? JSON.parse(process.env.FIREBASE_CONFIG) : {};
        if (((_a = config.valyu) === null || _a === void 0 ? void 0 : _a.enabled) === false || ((_b = config.valyu) === null || _b === void 0 ? void 0 : _b.enabled) === 'false') {
            return false;
        }
    }
    catch ( /* ignore */_c) { /* ignore */ }
    const envEnabled = process.env.VALYU_ENABLED;
    if (envEnabled === 'false' || envEnabled === '0') {
        return false;
    }
    try {
        const key = config_1.valyuApiKey.value();
        if (!key || key.trim() === '') {
            return false;
        }
        return true;
    }
    catch (_d) {
        return false;
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// USAGE LOGGING
// ═══════════════════════════════════════════════════════════════════════════════
async function logValyuUsage(context, artifactType, success, durationMs) {
    try {
        const db = (0, utils_1.getDb)();
        const logId = `valyu_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        await db.ref(`narratives/valyu_usage/${logId}`).set((0, rtdb_utils_1.stripUndefinedDeep)({
            timestamp: new Date().toISOString(),
            marketId: context.marketId,
            region: context.region,
            artifactType,
            success,
            durationMs,
            hourlyKey: getHourlyKey(),
            dailyKey: getDailyKey()
        }));
    }
    catch (error) {
        firebase_functions_1.logger.warn('[ValyuProvider] Failed to log usage:', error);
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER CLASS
// ═══════════════════════════════════════════════════════════════════════════════
class ValyuProvider {
    constructor() {
        this.name = 'ValyuProvider';
        this.tier = 'C';
        this.supports = config_1.VALYU_ALLOWED_ARTIFACTS;
    }
    isAvailable() {
        return isValyuEnabled();
    }
    async retrieve(task, context) {
        const startTime = Date.now();
        const artifactType = task.artifactType;
        if (config_1.VALYU_FORBIDDEN_ARTIFACTS.includes(artifactType)) {
            return { success: false, error: `Valyu forbidden for ${artifactType}`, providerName: this.name, durationMs: Date.now() - startTime };
        }
        if (!this.isAvailable()) {
            return { success: false, error: 'Valyu disabled or not configured', providerName: this.name, durationMs: Date.now() - startTime };
        }
        const rateCheck = await checkValyuRateLimit();
        if (!rateCheck.allowed) {
            return { success: false, error: `Valyu rate limited: ${rateCheck.reason}`, providerName: this.name, durationMs: Date.now() - startTime };
        }
        // TODO: Implement actual Valyu API call
        const result = {
            success: false,
            error: 'Valyu API not yet implemented',
            providerName: this.name,
            durationMs: Date.now() - startTime
        };
        await logValyuUsage(context, artifactType, result.success, result.durationMs);
        return result;
    }
}
exports.ValyuProvider = ValyuProvider;
//# sourceMappingURL=valyu.js.map