"use strict";
/**
 * Rate Limiting Middleware (Hardened)
 *
 * Server-side rate limiting for all HTTPS functions.
 * Uses Firestore as backing store (simple, sufficient to start).
 *
 * Policies:
 * - PUBLIC: Per-IP, strict (unauthenticated)
 * - AUTH: Per-UID, moderate (authenticated users)
 * - PREMIUM: Per-UID, generous (premium users)
 * - LLM: Per-UID, very strict (expensive endpoints)
 * - NEWSLETTER: Per-UID, daily (1 per day)
 *
 * RULE: No endpoint should call checkRateLimit() directly.
 * Only use: rateLimitPublic, rateLimitAuth, rateLimitLLM, applyRateLimit
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.RATE_POLICIES = void 0;
exports.rateLimitPublic = rateLimitPublic;
exports.rateLimitAuth = rateLimitAuth;
exports.rateLimitLLM = rateLimitLLM;
exports.rateLimitNewsletter = rateLimitNewsletter;
exports.applyRateLimit = applyRateLimit;
exports.cleanupRateLimits = cleanupRateLimits;
const firebase_functions_1 = require("firebase-functions");
const firestore_1 = require("firebase-admin/firestore");
const crypto = __importStar(require("crypto"));
const firestore = (0, firestore_1.getFirestore)();
// ============================================================
// RATE LIMIT POLICIES
// ============================================================
exports.RATE_POLICIES = {
    // Public (unauthenticated) - strict
    PUBLIC: {
        name: 'public',
        windowMs: 60 * 1000, // 1 minute window
        maxRequests: 20, // 20 requests per minute
        blockDurationMs: 5 * 60 * 1000 // 5 minute block if exceeded
    },
    // Authenticated users - moderate
    AUTH: {
        name: 'auth',
        windowMs: 60 * 1000, // 1 minute window
        maxRequests: 60, // 60 requests per minute
        blockDurationMs: 2 * 60 * 1000 // 2 minute block
    },
    // Premium users - generous
    PREMIUM: {
        name: 'premium',
        windowMs: 60 * 1000, // 1 minute window
        maxRequests: 120, // 120 requests per minute
        blockDurationMs: 60 * 1000 // 1 minute block
    },
    // LLM endpoints - very strict (expensive)
    LLM: {
        name: 'llm',
        windowMs: 60 * 60 * 1000, // 1 hour window
        maxRequests: 10, // 10 requests per hour (free)
        maxRequestsPremium: 100, // 100 requests per hour (premium)
        blockDurationMs: 60 * 60 * 1000 // 1 hour block
    },
    // Newsletter generation - very strict
    NEWSLETTER: {
        name: 'newsletter',
        windowMs: 24 * 60 * 60 * 1000, // 24 hour window
        maxRequests: 1, // 1 per day
        blockDurationMs: 24 * 60 * 60 * 1000
    }
};
// ============================================================
// IP HANDLING
// ============================================================
/**
 * Hash IP for privacy (don't store raw IPs)
 */
function hashIP(ip) {
    return crypto.createHash('sha256').update(ip + 'altai-salt').digest('hex').substring(0, 16);
}
/**
 * Get client IP from request
 * Returns null if IP cannot be determined (security measure)
 */
function getClientIP(req) {
    var _a;
    // Cloudflare
    const cfIP = req.headers['cf-connecting-ip'];
    if (cfIP)
        return Array.isArray(cfIP) ? cfIP[0] : cfIP;
    // X-Forwarded-For (first IP)
    const xff = req.headers['x-forwarded-for'];
    if (xff) {
        const ips = (Array.isArray(xff) ? xff[0] : xff).split(',');
        const firstIp = ips[0].trim();
        if (firstIp && firstIp !== 'unknown')
            return firstIp;
    }
    // Direct connection
    const directIP = req.ip || ((_a = req.socket) === null || _a === void 0 ? void 0 : _a.remoteAddress);
    if (directIP && directIP !== 'unknown')
        return directIP;
    // Cannot determine IP - return null for security
    return null;
}
// ============================================================
// CORE RATE LIMIT CHECK (internal only)
// ============================================================
/**
 * Check and update rate limit
 *
 * INTERNAL: Do not call directly from endpoints.
 * Use rateLimitPublic, rateLimitAuth, rateLimitLLM, or applyRateLimit.
 */
async function checkRateLimit(policyName, key, windowMs, maxRequests, blockDurationMs) {
    const now = Date.now();
    // Prefix with policy name to prevent collisions
    const docRef = firestore.doc(`rate_limits/${policyName}_${key}`);
    try {
        const result = await firestore.runTransaction(async (tx) => {
            const doc = await tx.get(docRef);
            const data = doc.data();
            // Check if currently blocked
            if ((data === null || data === void 0 ? void 0 : data.blockedUntil) && data.blockedUntil > now) {
                return {
                    allowed: false,
                    remaining: 0,
                    resetAt: data.blockedUntil,
                    blocked: true,
                    blockedUntil: data.blockedUntil
                };
            }
            // Check if window has expired
            const windowStart = (data === null || data === void 0 ? void 0 : data.windowStart) || 0;
            const windowExpired = now - windowStart > windowMs;
            if (windowExpired || !data) {
                // New window
                tx.set(docRef, {
                    count: 1,
                    windowStart: now,
                    blockedUntil: null,
                    policy: policyName,
                    updatedAt: firestore_1.FieldValue.serverTimestamp()
                });
                return {
                    allowed: true,
                    remaining: maxRequests - 1,
                    resetAt: now + windowMs,
                    blocked: false
                };
            }
            // Within window
            const newCount = (data.count || 0) + 1;
            if (newCount > maxRequests) {
                // Rate limit exceeded - block
                const blockedUntil = now + blockDurationMs;
                tx.update(docRef, {
                    count: newCount,
                    blockedUntil,
                    updatedAt: firestore_1.FieldValue.serverTimestamp()
                });
                return {
                    allowed: false,
                    remaining: 0,
                    resetAt: blockedUntil,
                    blocked: true,
                    blockedUntil
                };
            }
            // Allowed
            tx.update(docRef, {
                count: newCount,
                updatedAt: firestore_1.FieldValue.serverTimestamp()
            });
            return {
                allowed: true,
                remaining: maxRequests - newCount,
                resetAt: windowStart + windowMs,
                blocked: false
            };
        });
        return result;
    }
    catch (error) {
        firebase_functions_1.logger.error('[RateLimit] Transaction failed:', error.message);
        // Fail open (allow) on errors to avoid blocking legitimate traffic
        return {
            allowed: true,
            remaining: -1,
            resetAt: now + windowMs,
            blocked: false
        };
    }
}
/**
 * Set standard rate limit headers on response
 */
function setRateLimitHeaders(res, result) {
    res.set('X-RateLimit-Remaining', String(result.remaining));
    res.set('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
    if (!result.allowed) {
        const retryAfterSeconds = Math.ceil((result.resetAt - Date.now()) / 1000);
        res.set('Retry-After', String(retryAfterSeconds));
    }
}
// ============================================================
// PUBLIC API: Rate Limit Middleware
// ============================================================
/**
 * Rate limit middleware for public (unauthenticated) endpoints
 *
 * Blocks requests with unknown IP for security.
 */
async function rateLimitPublic(req, res) {
    const ip = getClientIP(req);
    // Block unknown IPs - prevents abuse via shared bucket
    if (!ip) {
        firebase_functions_1.logger.warn('[RateLimit] Blocking request with unknown IP');
        res.status(400).json({
            error: 'Unable to process request',
            code: 'INVALID_REQUEST'
        });
        return false;
    }
    const key = hashIP(ip);
    const policy = exports.RATE_POLICIES.PUBLIC;
    const result = await checkRateLimit(policy.name, key, policy.windowMs, policy.maxRequests, policy.blockDurationMs);
    setRateLimitHeaders(res, result);
    if (!result.allowed) {
        firebase_functions_1.logger.warn(`[RateLimit] Public rate limit exceeded for IP hash ${key.substring(0, 8)}...`);
        const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);
        res.status(429).json({
            error: 'Too many requests',
            code: 'RATE_LIMITED',
            retryAfter
        });
        return false;
    }
    return true;
}
/**
 * Rate limit middleware for authenticated endpoints
 */
async function rateLimitAuth(req, res, uid, isPremium = false) {
    const policy = isPremium ? exports.RATE_POLICIES.PREMIUM : exports.RATE_POLICIES.AUTH;
    const result = await checkRateLimit(policy.name, uid, policy.windowMs, policy.maxRequests, policy.blockDurationMs);
    setRateLimitHeaders(res, result);
    if (!result.allowed) {
        firebase_functions_1.logger.warn(`[RateLimit] Auth rate limit exceeded for user ${uid}`);
        const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);
        res.status(429).json({
            error: 'Too many requests',
            code: 'RATE_LIMITED',
            retryAfter
        });
        return false;
    }
    return true;
}
/**
 * Rate limit middleware for LLM endpoints (very strict)
 */
async function rateLimitLLM(req, res, uid, isPremium = false) {
    const policy = exports.RATE_POLICIES.LLM;
    const maxRequests = isPremium ? policy.maxRequestsPremium : policy.maxRequests;
    const result = await checkRateLimit(policy.name, uid, policy.windowMs, maxRequests, policy.blockDurationMs);
    setRateLimitHeaders(res, result);
    res.set('X-RateLimit-Policy', 'llm');
    if (!result.allowed) {
        firebase_functions_1.logger.warn(`[RateLimit] LLM rate limit exceeded for user ${uid} (premium: ${isPremium})`);
        const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);
        res.status(429).json({
            error: 'LLM rate limit exceeded',
            code: 'LLM_RATE_LIMITED',
            retryAfter,
            upgradeUrl: isPremium ? undefined : '/pricing'
        });
        return false;
    }
    return true;
}
/**
 * Rate limit middleware for newsletter generation
 * Should only be called from authenticated + premium contexts
 */
async function rateLimitNewsletter(req, res, uid) {
    const policy = exports.RATE_POLICIES.NEWSLETTER;
    const result = await checkRateLimit(policy.name, uid, policy.windowMs, policy.maxRequests, policy.blockDurationMs);
    setRateLimitHeaders(res, result);
    res.set('X-RateLimit-Policy', 'newsletter');
    if (!result.allowed) {
        firebase_functions_1.logger.info(`[RateLimit] Newsletter limit reached for user ${uid}`);
        const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);
        res.status(429).json({
            error: 'Newsletter already generated today',
            code: 'NEWSLETTER_RATE_LIMITED',
            retryAfter
        });
        return false;
    }
    return true;
}
/**
 * Combined middleware: Apply appropriate rate limit based on policy
 *
 * Usage:
 * ```
 * const allowed = await applyRateLimit(req, res, auth?.uid, 'auth', isPremium);
 * if (!allowed) return;
 * ```
 */
async function applyRateLimit(req, res, uid, policy = 'public', isPremium = false) {
    switch (policy) {
        case 'public':
            return rateLimitPublic(req, res);
        case 'auth':
            if (!uid)
                return rateLimitPublic(req, res);
            return rateLimitAuth(req, res, uid, isPremium);
        case 'llm':
            if (!uid) {
                res.status(401).json({ error: 'Authentication required for LLM endpoints' });
                return false;
            }
            return rateLimitLLM(req, res, uid, isPremium);
        case 'newsletter':
            if (!uid) {
                res.status(401).json({ error: 'Authentication required' });
                return false;
            }
            return rateLimitNewsletter(req, res, uid);
        default:
            return rateLimitPublic(req, res);
    }
}
// ============================================================
// CLEANUP UTILITY
// ============================================================
/**
 * Cleanup old rate limit documents (run periodically)
 * Can be triggered by a scheduled function
 */
async function cleanupRateLimits() {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000; // 24 hours ago
    const snapshot = await firestore.collection('rate_limits')
        .where('updatedAt', '<', new Date(cutoff))
        .limit(500)
        .get();
    if (snapshot.empty) {
        return 0;
    }
    const batch = firestore.batch();
    snapshot.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    firebase_functions_1.logger.info(`[RateLimit] Cleaned up ${snapshot.size} old rate limit documents`);
    return snapshot.size;
}
//# sourceMappingURL=rate-limit.js.map