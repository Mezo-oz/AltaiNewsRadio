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
/**
 * Region enum
 */
export declare const RegionSchema: z.ZodEnum<["ukraine", "russia", "europe", "middle_east", "asia", "americas", "africa", "global"]>;
/**
 * Source type enum
 */
export declare const SourceTypeSchema: z.ZodEnum<["wire", "analysis", "telegram", "news", "government", "social"]>;
/**
 * Assessment role enum
 */
export declare const AssessmentRoleSchema: z.ZodEnum<["primary_analysis", "primary_reporting", "confirmation_only", "market_context", "experimental"]>;
/**
 * Reliability tier enum
 */
export declare const ReliabilityTierSchema: z.ZodEnum<["tier1", "tier2", "tier3"]>;
/**
 * Assessment request schema
 */
export declare const AssessmentRequestSchema: z.ZodObject<{
    marketId: z.ZodString;
    regions: z.ZodOptional<z.ZodArray<z.ZodEnum<["ukraine", "russia", "europe", "middle_east", "asia", "americas", "africa", "global"]>, "many">>;
    maxAgeHours: z.ZodOptional<z.ZodNumber>;
    forceRefresh: z.ZodOptional<z.ZodBoolean>;
}, "strict", z.ZodTypeAny, {
    marketId?: string;
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    maxAgeHours?: number;
    forceRefresh?: boolean;
}, {
    marketId?: string;
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    maxAgeHours?: number;
    forceRefresh?: boolean;
}>;
export type AssessmentRequest = z.infer<typeof AssessmentRequestSchema>;
/**
 * Newsletter preferences schema
 */
export declare const NewsletterPreferencesSchema: z.ZodObject<{
    regions: z.ZodArray<z.ZodEnum<["ukraine", "russia", "europe", "middle_east", "asia", "americas", "africa", "global"]>, "many">;
    tags: z.ZodArray<z.ZodString, "many">;
    markets: z.ZodArray<z.ZodString, "many">;
    frequency: z.ZodEnum<["daily", "weekly", "none"]>;
    delivery: z.ZodObject<{
        email: z.ZodBoolean;
        push: z.ZodOptional<z.ZodBoolean>;
    }, "strict", z.ZodTypeAny, {
        email?: boolean;
        push?: boolean;
    }, {
        email?: boolean;
        push?: boolean;
    }>;
}, "strict", z.ZodTypeAny, {
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    tags?: string[];
    markets?: string[];
    frequency?: "weekly" | "daily" | "none";
    delivery?: {
        email?: boolean;
        push?: boolean;
    };
}, {
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    tags?: string[];
    markets?: string[];
    frequency?: "weekly" | "daily" | "none";
    delivery?: {
        email?: boolean;
        push?: boolean;
    };
}>;
export type NewsletterPreferences = z.infer<typeof NewsletterPreferencesSchema>;
/**
 * User preferences update schema
 */
export declare const UserPreferencesUpdateSchema: z.ZodObject<{
    regions: z.ZodOptional<z.ZodArray<z.ZodEnum<["ukraine", "russia", "europe", "middle_east", "asia", "americas", "africa", "global"]>, "many">>;
    tags: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    markets: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    frequency: z.ZodOptional<z.ZodEnum<["daily", "weekly", "none"]>>;
    delivery: z.ZodOptional<z.ZodObject<{
        email: z.ZodOptional<z.ZodBoolean>;
        push: z.ZodOptional<z.ZodBoolean>;
    }, "strict", z.ZodTypeAny, {
        email?: boolean;
        push?: boolean;
    }, {
        email?: boolean;
        push?: boolean;
    }>>;
    timezone: z.ZodOptional<z.ZodString>;
}, "strict", z.ZodTypeAny, {
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    tags?: string[];
    markets?: string[];
    frequency?: "weekly" | "daily" | "none";
    delivery?: {
        email?: boolean;
        push?: boolean;
    };
    timezone?: string;
}, {
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    tags?: string[];
    markets?: string[];
    frequency?: "weekly" | "daily" | "none";
    delivery?: {
        email?: boolean;
        push?: boolean;
    };
    timezone?: string;
}>;
export type UserPreferencesUpdate = z.infer<typeof UserPreferencesUpdateSchema>;
/**
 * Article query schema
 */
export declare const ArticleQuerySchema: z.ZodObject<{
    regions: z.ZodOptional<z.ZodArray<z.ZodEnum<["ukraine", "russia", "europe", "middle_east", "asia", "americas", "africa", "global"]>, "many">>;
    sourceTypes: z.ZodOptional<z.ZodArray<z.ZodEnum<["wire", "analysis", "telegram", "news", "government", "social"]>, "many">>;
    minReliability: z.ZodOptional<z.ZodNumber>;
    maxAgeHours: z.ZodOptional<z.ZodNumber>;
    limit: z.ZodOptional<z.ZodNumber>;
}, "strict", z.ZodTypeAny, {
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    maxAgeHours?: number;
    sourceTypes?: ("wire" | "analysis" | "telegram" | "news" | "government" | "social")[];
    minReliability?: number;
    limit?: number;
}, {
    regions?: ("ukraine" | "russia" | "europe" | "middle_east" | "asia" | "americas" | "africa" | "global")[];
    maxAgeHours?: number;
    sourceTypes?: ("wire" | "analysis" | "telegram" | "news" | "government" | "social")[];
    minReliability?: number;
    limit?: number;
}>;
export type ArticleQuery = z.infer<typeof ArticleQuerySchema>;
/**
 * Feedback submission schema
 */
export declare const FeedbackSchema: z.ZodObject<{
    assessmentId: z.ZodString;
    rating: z.ZodNumber;
    comment: z.ZodOptional<z.ZodString>;
    issues: z.ZodOptional<z.ZodArray<z.ZodEnum<["inaccurate", "outdated", "biased", "incomplete", "unclear", "other"]>, "many">>;
}, "strict", z.ZodTypeAny, {
    issues?: ("inaccurate" | "outdated" | "biased" | "incomplete" | "unclear" | "other")[];
    assessmentId?: string;
    rating?: number;
    comment?: string;
}, {
    issues?: ("inaccurate" | "outdated" | "biased" | "incomplete" | "unclear" | "other")[];
    assessmentId?: string;
    rating?: number;
    comment?: string;
}>;
export type Feedback = z.infer<typeof FeedbackSchema>;
/**
 * LLM assessment response schema
 * Forces structured output
 */
export declare const LLMAssessmentResponseSchema: z.ZodObject<{
    probability: z.ZodNumber;
    confidence: z.ZodEnum<["high", "medium", "low"]>;
    reasoning: z.ZodString;
    keyFactors: z.ZodArray<z.ZodObject<{
        factor: z.ZodString;
        impact: z.ZodEnum<["supports", "opposes", "neutral"]>;
        weight: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        factor?: string;
        impact?: "supports" | "opposes" | "neutral";
        weight?: number;
    }, {
        factor?: string;
        impact?: "supports" | "opposes" | "neutral";
        weight?: number;
    }>, "many">;
    sources: z.ZodArray<z.ZodObject<{
        source: z.ZodString;
        claim: z.ZodString;
        reliability: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        source?: string;
        claim?: string;
        reliability?: string;
    }, {
        source?: string;
        claim?: string;
        reliability?: string;
    }>, "many">;
    caveats: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
}, "strict", z.ZodTypeAny, {
    probability?: number;
    confidence?: "high" | "medium" | "low";
    reasoning?: string;
    keyFactors?: {
        factor?: string;
        impact?: "supports" | "opposes" | "neutral";
        weight?: number;
    }[];
    sources?: {
        source?: string;
        claim?: string;
        reliability?: string;
    }[];
    caveats?: string[];
}, {
    probability?: number;
    confidence?: "high" | "medium" | "low";
    reasoning?: string;
    keyFactors?: {
        factor?: string;
        impact?: "supports" | "opposes" | "neutral";
        weight?: number;
    }[];
    sources?: {
        source?: string;
        claim?: string;
        reliability?: string;
    }[];
    caveats?: string[];
}>;
export type LLMAssessmentResponse = z.infer<typeof LLMAssessmentResponseSchema>;
/**
 * LLM newsletter response schema
 */
export declare const LLMNewsletterResponseSchema: z.ZodObject<{
    summary: z.ZodString;
    sections: z.ZodArray<z.ZodObject<{
        title: z.ZodString;
        content: z.ZodString;
        sources: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        sources?: string[];
        title?: string;
        content?: string;
    }, {
        sources?: string[];
        title?: string;
        content?: string;
    }>, "many">;
    keyDevelopments: z.ZodArray<z.ZodString, "many">;
}, "strict", z.ZodTypeAny, {
    summary?: string;
    sections?: {
        sources?: string[];
        title?: string;
        content?: string;
    }[];
    keyDevelopments?: string[];
}, {
    summary?: string;
    sections?: {
        sources?: string[];
        title?: string;
        content?: string;
    }[];
    keyDevelopments?: string[];
}>;
export type LLMNewsletterResponse = z.infer<typeof LLMNewsletterResponseSchema>;
/**
 * Validate request body against schema
 *
 * Usage:
 * ```
 * const data = await validateBody(req, res, AssessmentRequestSchema);
 * if (!data) return;
 * ```
 */
export declare function validateBody<T>(req: Request, res: Response, schema: z.ZodSchema<T>): Promise<T | null>;
/**
 * Validate query parameters against schema
 */
export declare function validateQuery<T>(req: Request, res: Response, schema: z.ZodSchema<T>): Promise<T | null>;
/**
 * Validate LLM response against schema
 * Returns null if invalid (log and handle gracefully)
 */
export declare function validateLLMResponse<T>(response: unknown, schema: z.ZodSchema<T>, context: string): T | null;
/**
 * Sanitize string input (remove potential injection patterns)
 */
export declare function sanitizeInput(input: string): string;
/**
 * Validate and sanitize user-provided text for LLM context
 *
 * IMPORTANT: This does NOT make user text safe to include in prompts.
 * Always wrap user text in clearly labeled fences.
 */
export declare function sanitizeForLLM(text: string): string;
//# sourceMappingURL=validation.d.ts.map