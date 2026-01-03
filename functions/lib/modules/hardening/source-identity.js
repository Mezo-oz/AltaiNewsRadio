"use strict";
/**
 * Canonical Source Identity Enforcement
 *
 * INVARIANT: Every signal MUST resolve to a canonical sourceId
 * INVARIANT: Missing sourceId = FAIL CLOSED
 * INVARIANT: All source mappings are deterministic
 *
 * Canonical format: {type}:{identifier}
 * Examples:
 * - telegram:rybar
 * - news:reuters
 * - thinktank:isw
 * - gov:mod_ukraine
 * - social:twitter_osint
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSource = resolveSource;
exports.requireCanonicalSource = requireCanonicalSource;
exports.getCanonicalSource = getCanonicalSource;
exports.isKnownSource = isKnownSource;
exports.listCanonicalSources = listCanonicalSources;
exports.registerSource = registerSource;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// CANONICAL SOURCE REGISTRY
// ============================================================
const CANONICAL_SOURCES = new Map([
    // ═══════════════════════════════════════════════════════════
    // TELEGRAM CHANNELS
    // ═══════════════════════════════════════════════════════════
    ['telegram:rybar', {
            sourceId: 'telegram:rybar',
            type: 'telegram',
            identifier: 'rybar',
            displayName: 'Rybar',
            reliability: 0.6,
            bias: 'pro_russia',
            region: 'ukraine',
            verified: true
        }],
    ['telegram:war_monitor', {
            sourceId: 'telegram:war_monitor',
            type: 'telegram',
            identifier: 'war_monitor',
            displayName: 'War Monitor',
            reliability: 0.5,
            bias: 'pro_russia',
            region: 'ukraine',
            verified: true
        }],
    ['telegram:deepstate_ua', {
            sourceId: 'telegram:deepstate_ua',
            type: 'telegram',
            identifier: 'deepstate_ua',
            displayName: 'DeepState UA',
            reliability: 0.65,
            bias: 'pro_ukraine',
            region: 'ukraine',
            verified: true
        }],
    ['telegram:legitimniy', {
            sourceId: 'telegram:legitimniy',
            type: 'telegram',
            identifier: 'legitimniy',
            displayName: 'Legitimniy',
            reliability: 0.55,
            bias: 'pro_russia',
            region: 'ukraine',
            verified: true
        }],
    // ═══════════════════════════════════════════════════════════
    // NEWS AGENCIES
    // ═══════════════════════════════════════════════════════════
    ['news:reuters', {
            sourceId: 'news:reuters',
            type: 'news',
            identifier: 'reuters',
            displayName: 'Reuters',
            reliability: 0.9,
            bias: 'neutral',
            verified: true
        }],
    ['news:ap', {
            sourceId: 'news:ap',
            type: 'news',
            identifier: 'ap',
            displayName: 'Associated Press',
            reliability: 0.9,
            bias: 'neutral',
            verified: true
        }],
    ['news:afp', {
            sourceId: 'news:afp',
            type: 'news',
            identifier: 'afp',
            displayName: 'AFP',
            reliability: 0.85,
            bias: 'neutral',
            verified: true
        }],
    ['news:bbc', {
            sourceId: 'news:bbc',
            type: 'news',
            identifier: 'bbc',
            displayName: 'BBC',
            reliability: 0.85,
            bias: 'pro_west',
            verified: true
        }],
    ['news:nyt', {
            sourceId: 'news:nyt',
            type: 'news',
            identifier: 'nyt',
            displayName: 'New York Times',
            reliability: 0.85,
            bias: 'pro_west',
            verified: true
        }],
    ['news:guardian', {
            sourceId: 'news:guardian',
            type: 'news',
            identifier: 'guardian',
            displayName: 'The Guardian',
            reliability: 0.8,
            bias: 'pro_west',
            verified: true
        }],
    ['news:rt', {
            sourceId: 'news:rt',
            type: 'news',
            identifier: 'rt',
            displayName: 'RT (Russia Today)',
            reliability: 0.3,
            bias: 'pro_russia',
            verified: true
        }],
    ['news:tass', {
            sourceId: 'news:tass',
            type: 'news',
            identifier: 'tass',
            displayName: 'TASS',
            reliability: 0.35,
            bias: 'pro_russia',
            verified: true
        }],
    ['news:ria', {
            sourceId: 'news:ria',
            type: 'news',
            identifier: 'ria',
            displayName: 'RIA Novosti',
            reliability: 0.3,
            bias: 'pro_russia',
            verified: true
        }],
    ['news:xinhua', {
            sourceId: 'news:xinhua',
            type: 'news',
            identifier: 'xinhua',
            displayName: 'Xinhua',
            reliability: 0.4,
            bias: 'neutral',
            region: 'china',
            verified: true
        }],
    ['news:aljazeera', {
            sourceId: 'news:aljazeera',
            type: 'news',
            identifier: 'aljazeera',
            displayName: 'Al Jazeera',
            reliability: 0.7,
            bias: 'neutral',
            verified: true
        }],
    // ═══════════════════════════════════════════════════════════
    // THINK TANKS
    // ═══════════════════════════════════════════════════════════
    ['thinktank:isw', {
            sourceId: 'thinktank:isw',
            type: 'thinktank',
            identifier: 'isw',
            displayName: 'Institute for the Study of War',
            reliability: 0.85,
            bias: 'pro_west',
            verified: true
        }],
    ['thinktank:rusi', {
            sourceId: 'thinktank:rusi',
            type: 'thinktank',
            identifier: 'rusi',
            displayName: 'RUSI',
            reliability: 0.85,
            bias: 'pro_west',
            verified: true
        }],
    ['thinktank:csis', {
            sourceId: 'thinktank:csis',
            type: 'thinktank',
            identifier: 'csis',
            displayName: 'CSIS',
            reliability: 0.8,
            bias: 'pro_west',
            verified: true
        }],
    ['thinktank:iiss', {
            sourceId: 'thinktank:iiss',
            type: 'thinktank',
            identifier: 'iiss',
            displayName: 'IISS',
            reliability: 0.85,
            bias: 'neutral',
            verified: true
        }],
    ['thinktank:rand', {
            sourceId: 'thinktank:rand',
            type: 'thinktank',
            identifier: 'rand',
            displayName: 'RAND Corporation',
            reliability: 0.8,
            bias: 'pro_west',
            verified: true
        }],
    // ═══════════════════════════════════════════════════════════
    // GOVERNMENT SOURCES
    // ═══════════════════════════════════════════════════════════
    ['gov:mod_ukraine', {
            sourceId: 'gov:mod_ukraine',
            type: 'gov',
            identifier: 'mod_ukraine',
            displayName: 'Ukraine Ministry of Defense',
            reliability: 0.5,
            bias: 'pro_ukraine',
            region: 'ukraine',
            verified: true
        }],
    ['gov:mod_russia', {
            sourceId: 'gov:mod_russia',
            type: 'gov',
            identifier: 'mod_russia',
            displayName: 'Russia Ministry of Defense',
            reliability: 0.25,
            bias: 'pro_russia',
            region: 'ukraine',
            verified: true
        }],
    ['gov:pentagon', {
            sourceId: 'gov:pentagon',
            type: 'gov',
            identifier: 'pentagon',
            displayName: 'US Department of Defense',
            reliability: 0.75,
            bias: 'pro_west',
            verified: true
        }],
    ['gov:idf', {
            sourceId: 'gov:idf',
            type: 'gov',
            identifier: 'idf',
            displayName: 'Israel Defense Forces',
            reliability: 0.6,
            bias: 'neutral',
            region: 'israel',
            verified: true
        }],
    // ═══════════════════════════════════════════════════════════
    // WIRE SERVICES
    // ═══════════════════════════════════════════════════════════
    ['wire:interfax', {
            sourceId: 'wire:interfax',
            type: 'wire',
            identifier: 'interfax',
            displayName: 'Interfax',
            reliability: 0.6,
            bias: 'pro_russia',
            verified: true
        }],
    ['wire:ukrinform', {
            sourceId: 'wire:ukrinform',
            type: 'wire',
            identifier: 'ukrinform',
            displayName: 'Ukrinform',
            reliability: 0.6,
            bias: 'pro_ukraine',
            region: 'ukraine',
            verified: true
        }],
]);
// ═══════════════════════════════════════════════════════════
// ALIAS MAPPINGS (Normalize variants to canonical)
// ═══════════════════════════════════════════════════════════
const SOURCE_ALIASES = new Map([
    // Reuters aliases
    ['reuters.com', 'news:reuters'],
    ['reuters', 'news:reuters'],
    ['Reuters', 'news:reuters'],
    // AP aliases
    ['apnews.com', 'news:ap'],
    ['ap news', 'news:ap'],
    ['associated press', 'news:ap'],
    // ISW aliases
    ['understandingwar.org', 'thinktank:isw'],
    ['isw', 'thinktank:isw'],
    ['ISW', 'thinktank:isw'],
    ['Institute for the Study of War', 'thinktank:isw'],
    // Telegram aliases
    ['@ryaborig', 'telegram:rybar'],
    ['rybar', 'telegram:rybar'],
    ['Rybar', 'telegram:rybar'],
    ['deepstateua', 'telegram:deepstate_ua'],
    ['DeepState', 'telegram:deepstate_ua'],
    // News aliases
    ['bbc.com', 'news:bbc'],
    ['bbc.co.uk', 'news:bbc'],
    ['nytimes.com', 'news:nyt'],
    ['theguardian.com', 'news:guardian'],
    ['rt.com', 'news:rt'],
    ['tass.com', 'news:tass'],
    ['ria.ru', 'news:ria'],
    ['aljazeera.com', 'news:aljazeera'],
]);
// ============================================================
// RESOLUTION LOGIC
// ============================================================
/**
 * Resolve a source string to its canonical sourceId.
 *
 * INVARIANT: Missing source = FAIL CLOSED
 * INVARIANT: All resolutions are logged
 */
function resolveSource(rawSource) {
    const timestamp = Date.now();
    // Check: Missing source
    if (!rawSource || rawSource.trim() === '') {
        const result = {
            success: false,
            error: 'Source is missing or empty',
            errorCode: 'MISSING_SOURCE',
            rawInput: rawSource || '',
            resolvedAt: timestamp
        };
        logResolutionFailure(result);
        return result;
    }
    const normalized = rawSource.trim().toLowerCase();
    // Try direct canonical lookup
    if (CANONICAL_SOURCES.has(rawSource)) {
        return {
            success: true,
            source: CANONICAL_SOURCES.get(rawSource),
            rawInput: rawSource,
            resolvedAt: timestamp
        };
    }
    // Try alias lookup
    for (const [alias, canonicalId] of SOURCE_ALIASES.entries()) {
        if (normalized === alias.toLowerCase() || normalized.includes(alias.toLowerCase())) {
            const source = CANONICAL_SOURCES.get(canonicalId);
            if (source) {
                firebase_functions_1.logger.info('[SourceResolver] Resolved via alias', {
                    rawInput: rawSource,
                    alias,
                    canonicalId
                });
                return {
                    success: true,
                    source,
                    rawInput: rawSource,
                    resolvedAt: timestamp
                };
            }
        }
    }
    // Try pattern matching for known types
    const typeMatch = tryInferSourceType(rawSource);
    if (typeMatch) {
        // Create ad-hoc source (unverified)
        const adHocSource = {
            sourceId: `${typeMatch.type}:${typeMatch.identifier}`,
            type: typeMatch.type,
            identifier: typeMatch.identifier,
            displayName: rawSource,
            reliability: 0.5, // Default reliability for unknown sources
            verified: false
        };
        firebase_functions_1.logger.warn('[SourceResolver] Created unverified source', {
            rawInput: rawSource,
            inferred: adHocSource.sourceId
        });
        return {
            success: true,
            source: adHocSource,
            rawInput: rawSource,
            resolvedAt: timestamp
        };
    }
    // FAIL CLOSED: Unresolvable source
    const result = {
        success: false,
        error: `Cannot resolve source: "${rawSource}"`,
        errorCode: 'UNRESOLVABLE_SOURCE',
        rawInput: rawSource,
        resolvedAt: timestamp
    };
    logResolutionFailure(result);
    return result;
}
/**
 * Try to infer source type from URL or name patterns
 */
function tryInferSourceType(source) {
    const lower = source.toLowerCase();
    // Telegram patterns
    if (lower.includes('t.me/') || lower.startsWith('@')) {
        const match = source.match(/(?:t\.me\/|@)(\w+)/);
        if (match) {
            return { type: 'telegram', identifier: match[1] };
        }
    }
    // URL patterns
    if (lower.includes('.com') || lower.includes('.org') || lower.includes('.gov')) {
        const domainMatch = source.match(/(?:https?:\/\/)?(?:www\.)?([^\/]+)/);
        if (domainMatch) {
            const domain = domainMatch[1].replace(/\.(com|org|net|gov|co\.uk)$/, '');
            return { type: 'news', identifier: domain };
        }
    }
    return null;
}
/**
 * Log resolution failures
 */
function logResolutionFailure(result) {
    firebase_functions_1.logger.error('[SourceResolver] RESOLUTION FAILED', {
        rawInput: result.rawInput,
        errorCode: result.errorCode,
        error: result.error,
        timestamp: result.resolvedAt
    });
}
/**
 * Enforce that a packet has a valid canonical source.
 *
 * INVARIANT: Throws if source cannot be resolved
 */
function requireCanonicalSource(packet) {
    const rawSource = packet.sourceId || packet.source;
    const result = resolveSource(rawSource);
    if (!result.success || !result.source) {
        const error = new Error(`Source resolution failed: ${result.error}`);
        error.code = result.errorCode;
        error.rawInput = result.rawInput;
        throw error;
    }
    return result.source;
}
/**
 * Get canonical source by ID
 */
function getCanonicalSource(sourceId) {
    return CANONICAL_SOURCES.get(sourceId);
}
/**
 * Check if a source is in the registry
 */
function isKnownSource(sourceId) {
    return CANONICAL_SOURCES.has(sourceId);
}
/**
 * List all canonical sources
 */
function listCanonicalSources() {
    return Array.from(CANONICAL_SOURCES.values());
}
/**
 * Add a new canonical source to the registry
 */
function registerSource(source) {
    if (CANONICAL_SOURCES.has(source.sourceId)) {
        firebase_functions_1.logger.warn('[SourceResolver] Overwriting existing source', { sourceId: source.sourceId });
    }
    CANONICAL_SOURCES.set(source.sourceId, source);
    firebase_functions_1.logger.info('[SourceResolver] Registered source', { sourceId: source.sourceId });
}
//# sourceMappingURL=source-identity.js.map