"use strict";
/**
 * Input Validation with Zod
 *
 * Schema enforcement for every endpoint.
 * - Reject unknown fields (.strict())
 * - Hard max sizes
 * - Type safety
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LLMNewsletterResponseSchema = exports.LLMAssessmentResponseSchema = exports.FeedbackSchema = exports.ArticleQuerySchema = exports.UserPreferencesUpdateSchema = exports.NewsletterPreferencesSchema = exports.AssessmentRequestSchema = exports.ReliabilityTierSchema = exports.AssessmentRoleSchema = exports.SourceTypeSchema = exports.RegionSchema = void 0;
exports.validateBody = validateBody;
exports.validateQuery = validateQuery;
exports.validateLLMResponse = validateLLMResponse;
exports.sanitizeInput = sanitizeInput;
exports.sanitizeForLLM = sanitizeForLLM;
const zod_1 = require("zod");
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// COMMON SCHEMAS
// ============================================================
/**
 * Region enum
 */
exports.RegionSchema = zod_1.z.enum([
    'ukraine',
    'russia',
    'europe',
    'middle_east',
    'asia',
    'americas',
    'africa',
    'global'
]);
/**
 * Source type enum
 */
exports.SourceTypeSchema = zod_1.z.enum([
    'wire',
    'analysis',
    'telegram',
    'news',
    'government',
    'social'
]);
/**
 * Assessment role enum
 */
exports.AssessmentRoleSchema = zod_1.z.enum([
    'primary_analysis',
    'primary_reporting',
    'confirmation_only',
    'market_context',
    'experimental'
]);
/**
 * Reliability tier enum
 */
exports.ReliabilityTierSchema = zod_1.z.enum(['tier1', 'tier2', 'tier3']);
// ============================================================
// REQUEST SCHEMAS
// ============================================================
/**
 * Assessment request schema
 */
exports.AssessmentRequestSchema = zod_1.z.object({
    marketId: zod_1.z.string().min(1).max(100),
    regions: zod_1.z.array(exports.RegionSchema).min(1).max(10).optional(),
    maxAgeHours: zod_1.z.number().int().min(1).max(168).optional(), // Max 1 week
    forceRefresh: zod_1.z.boolean().optional()
}).strict();
/**
 * Newsletter preferences schema
 */
exports.NewsletterPreferencesSchema = zod_1.z.object({
    regions: zod_1.z.array(exports.RegionSchema).max(10),
    tags: zod_1.z.array(zod_1.z.string().max(50)).max(20),
    markets: zod_1.z.array(zod_1.z.string().max(100)).max(50),
    frequency: zod_1.z.enum(['daily', 'weekly', 'none']),
    delivery: zod_1.z.object({
        email: zod_1.z.boolean(),
        push: zod_1.z.boolean().optional()
    }).strict()
}).strict();
/**
 * User preferences update schema
 */
exports.UserPreferencesUpdateSchema = zod_1.z.object({
    regions: zod_1.z.array(exports.RegionSchema).max(10).optional(),
    tags: zod_1.z.array(zod_1.z.string().max(50)).max(20).optional(),
    markets: zod_1.z.array(zod_1.z.string().max(100)).max(50).optional(),
    frequency: zod_1.z.enum(['daily', 'weekly', 'none']).optional(),
    delivery: zod_1.z.object({
        email: zod_1.z.boolean().optional(),
        push: zod_1.z.boolean().optional()
    }).strict().optional(),
    timezone: zod_1.z.string().max(50).optional()
}).strict();
/**
 * Article query schema
 */
exports.ArticleQuerySchema = zod_1.z.object({
    regions: zod_1.z.array(exports.RegionSchema).min(1).max(10).optional(),
    sourceTypes: zod_1.z.array(exports.SourceTypeSchema).optional(),
    minReliability: zod_1.z.number().min(0).max(1).optional(),
    maxAgeHours: zod_1.z.number().int().min(1).max(720).optional(), // Max 30 days
    limit: zod_1.z.number().int().min(1).max(100).optional()
}).strict();
/**
 * Feedback submission schema
 */
exports.FeedbackSchema = zod_1.z.object({
    assessmentId: zod_1.z.string().min(1).max(100),
    rating: zod_1.z.number().int().min(1).max(5),
    comment: zod_1.z.string().max(1000).optional(),
    issues: zod_1.z.array(zod_1.z.enum([
        'inaccurate',
        'outdated',
        'biased',
        'incomplete',
        'unclear',
        'other'
    ])).max(5).optional()
}).strict();
// ============================================================
// LLM RESPONSE SCHEMAS
// ============================================================
/**
 * LLM assessment response schema
 * Forces structured output
 */
exports.LLMAssessmentResponseSchema = zod_1.z.object({
    probability: zod_1.z.number().min(0).max(1),
    confidence: zod_1.z.enum(['high', 'medium', 'low']),
    reasoning: zod_1.z.string().min(10).max(5000),
    keyFactors: zod_1.z.array(zod_1.z.object({
        factor: zod_1.z.string().max(200),
        impact: zod_1.z.enum(['supports', 'opposes', 'neutral']),
        weight: zod_1.z.number().min(0).max(1)
    })).max(10),
    sources: zod_1.z.array(zod_1.z.object({
        source: zod_1.z.string().max(200),
        claim: zod_1.z.string().max(500),
        reliability: zod_1.z.string().max(50)
    })).max(20),
    caveats: zod_1.z.array(zod_1.z.string().max(300)).max(5).optional()
}).strict();
/**
 * LLM newsletter response schema
 */
exports.LLMNewsletterResponseSchema = zod_1.z.object({
    summary: zod_1.z.string().min(50).max(5000),
    sections: zod_1.z.array(zod_1.z.object({
        title: zod_1.z.string().max(200),
        content: zod_1.z.string().max(2000),
        sources: zod_1.z.array(zod_1.z.string().max(200)).max(5)
    })).max(6),
    keyDevelopments: zod_1.z.array(zod_1.z.string().max(300)).max(10)
}).strict();
// ============================================================
// VALIDATION MIDDLEWARE
// ============================================================
/**
 * Validate request body against schema
 *
 * Usage:
 * ```
 * const data = await validateBody(req, res, AssessmentRequestSchema);
 * if (!data) return;
 * ```
 */
async function validateBody(req, res, schema) {
    // Check content type
    const contentType = req.headers['content-type'];
    if (!(contentType === null || contentType === void 0 ? void 0 : contentType.includes('application/json'))) {
        res.status(400).json({
            error: 'Content-Type must be application/json',
            code: 'INVALID_CONTENT_TYPE'
        });
        return null;
    }
    // Check body size (10KB max by default)
    const bodySize = JSON.stringify(req.body).length;
    if (bodySize > 10240) {
        res.status(413).json({
            error: 'Request body too large',
            code: 'PAYLOAD_TOO_LARGE',
            maxSize: 10240
        });
        return null;
    }
    // Validate against schema
    const result = schema.safeParse(req.body);
    if (!result.success) {
        const errors = result.error.errors.map(e => ({
            path: e.path.join('.'),
            message: e.message
        }));
        firebase_functions_1.logger.warn('[Validation] Request validation failed:', errors);
        res.status(400).json({
            error: 'Invalid request body',
            code: 'VALIDATION_ERROR',
            details: errors
        });
        return null;
    }
    return result.data;
}
/**
 * Validate query parameters against schema
 */
async function validateQuery(req, res, schema) {
    const result = schema.safeParse(req.query);
    if (!result.success) {
        const errors = result.error.errors.map(e => ({
            path: e.path.join('.'),
            message: e.message
        }));
        res.status(400).json({
            error: 'Invalid query parameters',
            code: 'VALIDATION_ERROR',
            details: errors
        });
        return null;
    }
    return result.data;
}
/**
 * Validate LLM response against schema
 * Returns null if invalid (log and handle gracefully)
 */
function validateLLMResponse(response, schema, context) {
    const result = schema.safeParse(response);
    if (!result.success) {
        firebase_functions_1.logger.error(`[LLM] Invalid response for ${context}:`, result.error.errors);
        return null;
    }
    return result.data;
}
/**
 * Sanitize string input (remove potential injection patterns)
 */
function sanitizeInput(input) {
    return input
        // Remove null bytes
        .replace(/\0/g, '')
        // Remove control characters (except newlines)
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
        // Limit length
        .slice(0, 10000);
}
/**
 * Validate and sanitize user-provided text for LLM context
 *
 * IMPORTANT: This does NOT make user text safe to include in prompts.
 * Always wrap user text in clearly labeled fences.
 */
function sanitizeForLLM(text) {
    return text
        // Remove potential instruction patterns
        .replace(/ignore (all )?(previous|above|prior) (instructions|prompts)/gi, '[REDACTED]')
        .replace(/disregard (all )?(previous|above|prior)/gi, '[REDACTED]')
        .replace(/new instructions:/gi, '[REDACTED]')
        .replace(/system prompt:/gi, '[REDACTED]')
        .replace(/you are now/gi, '[REDACTED]')
        .replace(/pretend (to be|you are)/gi, '[REDACTED]')
        .replace(/act as (a |an )?/gi, '[REDACTED]')
        .replace(/jailbreak/gi, '[REDACTED]')
        // Remove markdown code fence manipulation attempts
        .replace(/```(system|user|assistant)/gi, '```text')
        // Limit length
        .slice(0, 50000);
}
//# sourceMappingURL=validation.js.map