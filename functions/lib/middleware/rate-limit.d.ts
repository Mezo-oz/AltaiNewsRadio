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
import { Request, Response } from 'express';
export declare const RATE_POLICIES: {
    readonly PUBLIC: {
        readonly name: "public";
        readonly windowMs: number;
        readonly maxRequests: 20;
        readonly blockDurationMs: number;
    };
    readonly AUTH: {
        readonly name: "auth";
        readonly windowMs: number;
        readonly maxRequests: 60;
        readonly blockDurationMs: number;
    };
    readonly PREMIUM: {
        readonly name: "premium";
        readonly windowMs: number;
        readonly maxRequests: 120;
        readonly blockDurationMs: number;
    };
    readonly LLM: {
        readonly name: "llm";
        readonly windowMs: number;
        readonly maxRequests: 10;
        readonly maxRequestsPremium: 100;
        readonly blockDurationMs: number;
    };
    readonly NEWSLETTER: {
        readonly name: "newsletter";
        readonly windowMs: number;
        readonly maxRequests: 1;
        readonly blockDurationMs: number;
    };
};
/**
 * Rate limit middleware for public (unauthenticated) endpoints
 *
 * Blocks requests with unknown IP for security.
 */
export declare function rateLimitPublic(req: Request, res: Response): Promise<boolean>;
/**
 * Rate limit middleware for authenticated endpoints
 */
export declare function rateLimitAuth(req: Request, res: Response, uid: string, isPremium?: boolean): Promise<boolean>;
/**
 * Rate limit middleware for LLM endpoints (very strict)
 */
export declare function rateLimitLLM(req: Request, res: Response, uid: string, isPremium?: boolean): Promise<boolean>;
/**
 * Rate limit middleware for newsletter generation
 * Should only be called from authenticated + premium contexts
 */
export declare function rateLimitNewsletter(req: Request, res: Response, uid: string): Promise<boolean>;
/**
 * Combined middleware: Apply appropriate rate limit based on policy
 *
 * Usage:
 * ```
 * const allowed = await applyRateLimit(req, res, auth?.uid, 'auth', isPremium);
 * if (!allowed) return;
 * ```
 */
export declare function applyRateLimit(req: Request, res: Response, uid: string | null, policy?: 'public' | 'auth' | 'llm' | 'newsletter', isPremium?: boolean): Promise<boolean>;
/**
 * Cleanup old rate limit documents (run periodically)
 * Can be triggered by a scheduled function
 */
export declare function cleanupRateLimits(): Promise<number>;
//# sourceMappingURL=rate-limit.d.ts.map