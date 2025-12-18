"use strict";
/**
 * withSecurity - Unified security middleware wrapper
 *
 * Composes: auth, app check, rate limiting, input validation
 * into a single declarative config.
 *
 * Usage:
 *   export const myEndpoint = withSecurity({
 *     auth: 'required',
 *     rateLimit: 'auth',
 *     body: MyRequestSchema,
 *   }, async (req, res, ctx) => {
 *     // ctx.auth is guaranteed
 *     // ctx.body is validated
 *     res.json({ success: true });
 *   });
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.withSecurity = withSecurity;
exports.publicEndpoint = publicEndpoint;
exports.authEndpoint = authEndpoint;
exports.premiumEndpoint = premiumEndpoint;
exports.llmEndpoint = llmEndpoint;
exports.adminEndpoint = adminEndpoint;
const https_1 = require("firebase-functions/v2/https");
const auth_guard_1 = require("./auth-guard");
const rate_limit_1 = require("./rate-limit");
const validation_1 = require("./validation");
const monitoring_1 = require("./monitoring");
// ============================================================
// CORS HANDLING
// ============================================================
function handleCors(req, res, cors) {
    const origin = req.headers.origin || '*';
    if (cors === true) {
        res.set('Access-Control-Allow-Origin', origin);
    }
    else if (typeof cors === 'string') {
        res.set('Access-Control-Allow-Origin', cors);
    }
    else if (Array.isArray(cors)) {
        if (cors.includes(origin)) {
            res.set('Access-Control-Allow-Origin', origin);
        }
    }
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Firebase-AppCheck');
    res.set('Access-Control-Max-Age', '3600');
    // Handle preflight
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return true;
    }
    return false;
}
// ============================================================
// METHOD VALIDATION
// ============================================================
function validateMethod(req, res, methods) {
    if (!methods || methods.length === 0)
        return true;
    if (!methods.includes(req.method)) {
        res.status(405).json({
            error: 'METHOD_NOT_ALLOWED',
            message: `Method ${req.method} not allowed. Use: ${methods.join(', ')}`
        });
        return false;
    }
    return true;
}
// ============================================================
// AUTH HANDLING
// ============================================================
/**
 * Handle authentication - guards enforce and populate req.authContext
 * Returns 'ok' if passed, 'error' if response was sent
 */
async function handleAuth(req, res, mode) {
    switch (mode) {
        case 'none':
            return 'ok';
        case 'optional':
            // getOptionalAuth populates req.authContext if token valid
            await (0, auth_guard_1.getOptionalAuth)(req);
            return 'ok';
        case 'required':
            // requireAuth returns truthy if success, populates req.authContext
            return (await (0, auth_guard_1.requireAuth)(req, res)) ? 'ok' : 'error';
        case 'premium':
            // requirePremium returns truthy if success, populates req.authContext
            return (await (0, auth_guard_1.requirePremium)(req, res)) ? 'ok' : 'error';
        case 'admin':
            // requireAdmin returns truthy if success, populates req.authContext
            return (await (0, auth_guard_1.requireAdmin)(req, res)) ? 'ok' : 'error';
        default:
            return 'ok';
    }
}
// ============================================================
// RATE LIMITING
// ============================================================
async function handleRateLimit(req, res, policy, auth) {
    switch (policy) {
        case 'none':
            return true;
        case 'public':
            return await (0, rate_limit_1.rateLimitPublic)(req, res);
        case 'auth':
            if (!auth) {
                // Fall back to public rate limit if not authenticated
                return await (0, rate_limit_1.rateLimitPublic)(req, res);
            }
            return await (0, rate_limit_1.rateLimitAuth)(req, res, auth.uid);
        case 'llm':
            if (!auth) {
                res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Authentication required for LLM endpoints' });
                return false;
            }
            return await (0, rate_limit_1.rateLimitLLM)(req, res, auth.uid, auth.isPremium);
        case 'newsletter':
            if (!auth) {
                res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Authentication required' });
                return false;
            }
            return await (0, rate_limit_1.rateLimitNewsletter)(req, res, auth.uid);
        default:
            return true;
    }
}
// ============================================================
// MAIN WRAPPER
// ============================================================
/**
 * Create a secure endpoint with declarative config
 *
 * @example
 * // Public endpoint with rate limiting
 * export const getMarkets = withSecurity({
 *   auth: 'none',
 *   rateLimit: 'public',
 *   methods: ['GET'],
 * }, async ({ res }) => {
 *   const markets = await fetchMarkets();
 *   res.json(markets);
 * });
 *
 * @example
 * // Premium endpoint with body validation
 * export const generateAssessment = withSecurity({
 *   auth: 'premium',
 *   rateLimit: 'llm',
 *   body: AssessmentRequestSchema,
 *   methods: ['POST'],
 * }, async ({ auth, body, res }) => {
 *   // auth is guaranteed non-null
 *   // body is validated AssessmentRequest
 *   const result = await generate(body, auth.uid);
 *   res.json(result);
 * });
 */
function withSecurity(config, handler) {
    const { auth: authMode = 'none', rateLimit: rateLimitPolicy = 'none', body: bodySchema, query: querySchema, methods, cors = true, functionOptions = {} } = config;
    return (0, https_1.onRequest)(functionOptions, async (req, res) => {
        var _a;
        try {
            // 1. CORS
            if (handleCors(req, res, cors))
                return;
            // 2. Method validation
            if (!validateMethod(req, res, methods))
                return;
            // 3. Authentication (populates req.authContext)
            const authStatus = await handleAuth(req, res, authMode);
            if (authStatus === 'error')
                return; // Response already sent
            // Read auth from req.authContext (set by guards)
            const auth = (_a = req.authContext) !== null && _a !== void 0 ? _a : null;
            // 4. Rate limiting
            const rateLimitOk = await handleRateLimit(req, res, rateLimitPolicy, auth);
            if (!rateLimitOk)
                return;
            // 5. Body validation
            let body = undefined;
            if (bodySchema) {
                const validated = await (0, validation_1.validateBody)(req, res, bodySchema);
                if (validated === null)
                    return;
                body = validated;
            }
            // 6. Query validation
            let query = undefined;
            if (querySchema) {
                const validated = await (0, validation_1.validateQuery)(req, res, querySchema);
                if (validated === null)
                    return;
                query = validated;
            }
            // 7. Call handler
            await handler({ auth, body, query, req, res });
        }
        catch (error) {
            // Log and return generic error
            (0, monitoring_1.logError)({
                errorCode: 'ENDPOINT_ERROR',
                errorMessage: error instanceof Error ? error.message : String(error),
                endpoint: req.path,
                stack: error instanceof Error ? error.stack : undefined
            });
            if (!res.headersSent) {
                res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
            }
        }
    });
}
// ============================================================
// CONVENIENCE EXPORTS
// ============================================================
/** Public endpoint - no auth, public rate limit */
function publicEndpoint(config, handler) {
    return withSecurity(Object.assign(Object.assign({}, config), { auth: 'none', rateLimit: 'public' }), handler);
}
/** Authenticated endpoint - auth required, auth rate limit */
function authEndpoint(config, handler) {
    return withSecurity(Object.assign(Object.assign({}, config), { auth: 'required', rateLimit: 'auth' }), handler);
}
/** Premium endpoint - premium required, auth rate limit */
function premiumEndpoint(config, handler) {
    return withSecurity(Object.assign(Object.assign({}, config), { auth: 'premium', rateLimit: 'auth' }), handler);
}
/** LLM endpoint - premium required, strict LLM rate limit */
function llmEndpoint(config, handler) {
    return withSecurity(Object.assign(Object.assign({}, config), { auth: 'premium', rateLimit: 'llm' }), handler);
}
/** Admin endpoint - admin required, auth rate limit */
function adminEndpoint(config, handler) {
    return withSecurity(Object.assign(Object.assign({}, config), { auth: 'admin', rateLimit: 'auth' }), handler);
}
//# sourceMappingURL=with-security.js.map