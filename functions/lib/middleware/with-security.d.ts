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
import { HttpsOptions } from 'firebase-functions/v2/https';
import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthContext } from './auth-guard';
type AuthMode = 'none' | 'optional' | 'required' | 'premium' | 'admin';
type RateLimitPolicy = 'none' | 'public' | 'auth' | 'llm' | 'newsletter';
interface SecurityConfig<TBody = unknown, TQuery = unknown> {
    /** Authentication requirement */
    auth?: AuthMode;
    /** Rate limiting policy */
    rateLimit?: RateLimitPolicy;
    /** Zod schema for request body validation */
    body?: z.ZodType<TBody>;
    /** Zod schema for query parameter validation */
    query?: z.ZodType<TQuery>;
    /** Allowed HTTP methods (default: all) */
    methods?: Array<'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'>;
    /** CORS origin (default: true for all) */
    cors?: boolean | string | string[];
    /** Firebase Functions options */
    functionOptions?: HttpsOptions;
}
interface SecureContext<TBody = unknown, TQuery = unknown> {
    /** Authenticated user context (null if auth is 'none' or 'optional' and not logged in) */
    auth: AuthContext | null;
    /** Validated request body */
    body: TBody;
    /** Validated query parameters */
    query: TQuery;
    /** Raw request */
    req: Request;
    /** Response object */
    res: Response;
}
type SecureHandler<TBody = unknown, TQuery = unknown> = (ctx: SecureContext<TBody, TQuery>) => Promise<void> | void;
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
export declare function withSecurity<TBody = unknown, TQuery = unknown>(config: SecurityConfig<TBody, TQuery>, handler: SecureHandler<TBody, TQuery>): import("firebase-functions/v2/https").HttpsFunction;
/** Public endpoint - no auth, public rate limit */
export declare function publicEndpoint<TBody = unknown, TQuery = unknown>(config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>, handler: SecureHandler<TBody, TQuery>): import("firebase-functions/v2/https").HttpsFunction;
/** Authenticated endpoint - auth required, auth rate limit */
export declare function authEndpoint<TBody = unknown, TQuery = unknown>(config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>, handler: SecureHandler<TBody, TQuery>): import("firebase-functions/v2/https").HttpsFunction;
/** Premium endpoint - premium required, auth rate limit */
export declare function premiumEndpoint<TBody = unknown, TQuery = unknown>(config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>, handler: SecureHandler<TBody, TQuery>): import("firebase-functions/v2/https").HttpsFunction;
/** LLM endpoint - premium required, strict LLM rate limit */
export declare function llmEndpoint<TBody = unknown, TQuery = unknown>(config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>, handler: SecureHandler<TBody, TQuery>): import("firebase-functions/v2/https").HttpsFunction;
/** Admin endpoint - admin required, auth rate limit */
export declare function adminEndpoint<TBody = unknown, TQuery = unknown>(config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>, handler: SecureHandler<TBody, TQuery>): import("firebase-functions/v2/https").HttpsFunction;
export {};
//# sourceMappingURL=with-security.d.ts.map