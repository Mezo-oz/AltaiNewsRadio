/**
 * Input Validation with Zod
 * 
 * Schema enforcement for every endpoint.
 * - Reject unknown fields (.strict())
 * - Hard max sizes
 * - Type safety
 */

import { z } from 'zod';
import { Request, Response } from 'express';
import { logger } from 'firebase-functions';

// ============================================================
// COMMON SCHEMAS
// ============================================================

/**
 * Region enum
 */
export const RegionSchema = z.enum([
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
export const SourceTypeSchema = z.enum([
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
export const AssessmentRoleSchema = z.enum([
  'primary_analysis',
  'primary_reporting',
  'confirmation_only',
  'market_context',
  'experimental'
]);

/**
 * Reliability tier enum
 */
export const ReliabilityTierSchema = z.enum(['tier1', 'tier2', 'tier3']);

// ============================================================
// REQUEST SCHEMAS
// ============================================================

/**
 * Assessment request schema
 */
export const AssessmentRequestSchema = z.object({
  marketId: z.string().min(1).max(100),
  regions: z.array(RegionSchema).min(1).max(10).optional(),
  maxAgeHours: z.number().int().min(1).max(168).optional(),  // Max 1 week
  forceRefresh: z.boolean().optional()
}).strict();

export type AssessmentRequest = z.infer<typeof AssessmentRequestSchema>;

/**
 * Newsletter preferences schema
 */
export const NewsletterPreferencesSchema = z.object({
  regions: z.array(RegionSchema).max(10),
  tags: z.array(z.string().max(50)).max(20),
  markets: z.array(z.string().max(100)).max(50),
  frequency: z.enum(['daily', 'weekly', 'none']),
  delivery: z.object({
    email: z.boolean(),
    push: z.boolean().optional()
  }).strict()
}).strict();

export type NewsletterPreferences = z.infer<typeof NewsletterPreferencesSchema>;

/**
 * User preferences update schema
 */
export const UserPreferencesUpdateSchema = z.object({
  regions: z.array(RegionSchema).max(10).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  markets: z.array(z.string().max(100)).max(50).optional(),
  frequency: z.enum(['daily', 'weekly', 'none']).optional(),
  delivery: z.object({
    email: z.boolean().optional(),
    push: z.boolean().optional()
  }).strict().optional(),
  timezone: z.string().max(50).optional()
}).strict();

export type UserPreferencesUpdate = z.infer<typeof UserPreferencesUpdateSchema>;

/**
 * Article query schema
 */
export const ArticleQuerySchema = z.object({
  regions: z.array(RegionSchema).min(1).max(10).optional(),
  sourceTypes: z.array(SourceTypeSchema).optional(),
  minReliability: z.number().min(0).max(1).optional(),
  maxAgeHours: z.number().int().min(1).max(720).optional(),  // Max 30 days
  limit: z.number().int().min(1).max(100).optional()
}).strict();

export type ArticleQuery = z.infer<typeof ArticleQuerySchema>;

/**
 * Feedback submission schema
 */
export const FeedbackSchema = z.object({
  assessmentId: z.string().min(1).max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
  issues: z.array(z.enum([
    'inaccurate',
    'outdated', 
    'biased',
    'incomplete',
    'unclear',
    'other'
  ])).max(5).optional()
}).strict();

export type Feedback = z.infer<typeof FeedbackSchema>;

// ============================================================
// LLM RESPONSE SCHEMAS
// ============================================================

/**
 * LLM assessment response schema
 * Forces structured output
 */
export const LLMAssessmentResponseSchema = z.object({
  probability: z.number().min(0).max(1),
  confidence: z.enum(['high', 'medium', 'low']),
  reasoning: z.string().min(10).max(5000),
  keyFactors: z.array(z.object({
    factor: z.string().max(200),
    impact: z.enum(['supports', 'opposes', 'neutral']),
    weight: z.number().min(0).max(1)
  })).max(10),
  sources: z.array(z.object({
    source: z.string().max(200),
    claim: z.string().max(500),
    reliability: z.string().max(50)
  })).max(20),
  caveats: z.array(z.string().max(300)).max(5).optional()
}).strict();

export type LLMAssessmentResponse = z.infer<typeof LLMAssessmentResponseSchema>;

/**
 * LLM newsletter response schema
 */
export const LLMNewsletterResponseSchema = z.object({
  summary: z.string().min(50).max(5000),
  sections: z.array(z.object({
    title: z.string().max(200),
    content: z.string().max(2000),
    sources: z.array(z.string().max(200)).max(5)
  })).max(6),
  keyDevelopments: z.array(z.string().max(300)).max(10)
}).strict();

export type LLMNewsletterResponse = z.infer<typeof LLMNewsletterResponseSchema>;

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
export async function validateBody<T>(
  req: Request,
  res: Response,
  schema: z.ZodSchema<T>
): Promise<T | null> {
  // Check content type
  const contentType = req.headers['content-type'];
  if (!contentType?.includes('application/json')) {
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
    
    logger.warn('[Validation] Request validation failed:', errors);
    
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
export async function validateQuery<T>(
  req: Request,
  res: Response,
  schema: z.ZodSchema<T>
): Promise<T | null> {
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
export function validateLLMResponse<T>(
  response: unknown,
  schema: z.ZodSchema<T>,
  context: string
): T | null {
  const result = schema.safeParse(response);
  
  if (!result.success) {
    logger.error(`[LLM] Invalid response for ${context}:`, result.error.errors);
    return null;
  }

  return result.data;
}

/**
 * Sanitize string input (remove potential injection patterns)
 */
export function sanitizeInput(input: string): string {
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
export function sanitizeForLLM(text: string): string {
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