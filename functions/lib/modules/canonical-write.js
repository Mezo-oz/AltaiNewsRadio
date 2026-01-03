"use strict";
/**
 * Canonical OSINT Write Wrapper (MINIMAL)
 *
 * Purpose: Ensure packets go to osint_packets/{country}/{packetId}
 *
 * NOT included (out of scope):
 * - New schema requirements
 * - Content hashing / dedup
 * - Versioning
 * - New indexes
 *
 * @version 1.1.0 - Added source normalization at write time
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeCanonicalPacket = writeCanonicalPacket;
exports.checkForBadPath = checkForBadPath;
exports.warnIfBadPath = warnIfBadPath;
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const types_1 = require("./precursor/types");
// ════════════════════════════════════════════════════════════════════════════════
// COUNTRY COERCION (not hard-fail)
// ════════════════════════════════════════════════════════════════════════════════
const KNOWN_COUNTRIES = new Set([
    'ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'syria', 'lebanon',
    'china', 'taiwan', 'northkorea', 'southkorea', 'india', 'pakistan',
    'venezuela', 'thailand', 'cambodia', 'myanmar', 'global'
]);
/**
 * Coerce country to valid value. Never throws - returns 'global' if invalid.
 */
function coerceCountry(raw) {
    if (!raw) {
        firebase_functions_1.logger.warn(`[CanonicalWrite] Missing country, defaulting to 'global'`);
        return 'global';
    }
    const normalized = raw.toLowerCase().trim();
    // Known mistake: "telegram" used as country
    if (normalized === 'telegram') {
        firebase_functions_1.logger.warn(`[CanonicalWrite] "telegram" is a source, not country. Defaulting to 'global'`);
        return 'global';
    }
    if (!KNOWN_COUNTRIES.has(normalized)) {
        firebase_functions_1.logger.warn(`[CanonicalWrite] Unknown country "${raw}", defaulting to 'global'`);
        return 'global';
    }
    return normalized;
}
/**
 * Write a packet to the canonical path: osint_packets/{country}/{packetId}
 *
 * Does NOT:
 * - Enforce schema (pass whatever fields you already have)
 * - Deduplicate (caller's responsibility)
 * - Add indexes
 *
 * DOES:
 * - Ensure timestamp exists (adds ts if missing)
 * - Coerce country to valid value
 * - Write to correct path
 */
async function writeCanonicalPacket(country, packetId, packet) {
    var _a, _b, _c, _d;
    const db = (0, utils_1.getDb)();
    // Coerce country (never fails)
    const safeCountry = coerceCountry(country);
    // Ensure timestamp exists
    const ts = (_d = (_c = (_b = (_a = packet.ts) !== null && _a !== void 0 ? _a : packet.ingested_at) !== null && _b !== void 0 ? _b : packet.timestamp) !== null && _c !== void 0 ? _c : packet.published_at) !== null && _d !== void 0 ? _d : Date.now();
    // DATA HYGIENE: Normalize source at write time
    const normalizedSource = (0, types_1.resolvePacketSource)({
        sourceId: packet.sourceId,
        publisher: packet.publisher,
        channelId: packet.channelId,
        channel: packet.channel,
        source: packet.source,
    });
    // Build canonical path
    const path = `osint_packets/${safeCountry}/${packetId}`;
    try {
        await db.ref(path).set(Object.assign(Object.assign({}, packet), { source: normalizedSource, // DATA HYGIENE: Always write normalized source
            ts, country: safeCountry // Store country in packet for aggregation
         }));
        firebase_functions_1.logger.debug(`[CanonicalWrite] ✓ ${path}`);
        return { success: true, path };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[CanonicalWrite] FAILED ${path}: ${error.message}`);
        return { success: false, path, error: error.message };
    }
}
// ════════════════════════════════════════════════════════════════════════════════
// BAD PATH DETECTION (runtime guard)
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Check if a path is a known bad sink. Returns warning message if so.
 *
 * Known bad sinks:
 * - osint_packets/{region}/packets/{id}  (extra /packets/)
 * - osint_packets/telegram/{id}  (source used as country)
 */
function checkForBadPath(path) {
    // Extra /packets/ nesting
    if (/osint_packets\/[^/]+\/packets\//.test(path)) {
        return `BAD PATH: Extra /packets/ nesting detected: ${path}`;
    }
    // "telegram" used as country
    if (path.startsWith('osint_packets/telegram/')) {
        return `BAD PATH: "telegram" is a source, not country: ${path}`;
    }
    return null;
}
/**
 * Log warning if attempting to write to a known bad path.
 * Does NOT throw - just warns loudly.
 */
function warnIfBadPath(path) {
    const warning = checkForBadPath(path);
    if (warning) {
        firebase_functions_1.logger.error(`[CanonicalWrite] ${warning}`);
    }
}
//# sourceMappingURL=canonical-write.js.map