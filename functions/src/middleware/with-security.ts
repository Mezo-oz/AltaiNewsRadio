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

import { onRequest, HttpsOptions } from 'firebase-functions/v2/https';
import { Request, Response } from 'express';
import { z } from 'zod';

import {
  requireAuth,
  requirePremium,
  requireAdmin,
  getOptionalAuth,
  AuthContext
} from './auth-guard';

import {
  rateLimitPublic,
  rateLimitAuth,
  rateLimitLLM,
  rateLimitNewsletter
} from './rate-limit';

import { validateBody, validateQuery } from './validation';
import { logError } from './monitoring';

// ============================================================
// TYPES
// ============================================================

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

type SecureHandler<TBody = unknown, TQuery = unknown> = (
  ctx: SecureContext<TBody, TQuery>
) => Promise<void> | void;

// ============================================================
// CORS HANDLING
// ============================================================

function handleCors(req: Request, res: Response, cors: boolean | string | string[]): boolean {
  const origin = req.headers.origin || '*';
  
  if (cors === true) {
    res.set('Access-Control-Allow-Origin', origin);
  } else if (typeof cors === 'string') {
    res.set('Access-Control-Allow-Origin', cors);
  } else if (Array.isArray(cors)) {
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

function validateMethod(
  req: Request, 
  res: Response, 
  methods?: Array<'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'>
): boolean {
  if (!methods || methods.length === 0) return true;
  
  if (!methods.includes(req.method as any)) {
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
async function handleAuth(
  req: Request,
  res: Response,
  mode: AuthMode
): Promise<'ok' | 'error'> {
  switch (mode) {
    case 'none':
      return 'ok';
      
    case 'optional':
      // getOptionalAuth populates req.authContext if token valid
      await getOptionalAuth(req);
      return 'ok';
      
    case 'required':
      // requireAuth returns truthy if success, populates req.authContext
      return (await requireAuth(req, res)) ? 'ok' : 'error';
    
    case 'premium':
      // requirePremium returns truthy if success, populates req.authContext
      return (await requirePremium(req, res)) ? 'ok' : 'error';
    
    case 'admin':
      // requireAdmin returns truthy if success, populates req.authContext
      return (await requireAdmin(req, res)) ? 'ok' : 'error';
    
    default:
      return 'ok';
  }
}

// ============================================================
// RATE LIMITING
// ============================================================

async function handleRateLimit(
  req: Request,
  res: Response,
  policy: RateLimitPolicy,
  auth: AuthContext | null
): Promise<boolean> {
  switch (policy) {
    case 'none':
      return true;
      
    case 'public':
      return await rateLimitPublic(req, res);
      
    case 'auth':
      if (!auth) {
        // Fall back to public rate limit if not authenticated
        return await rateLimitPublic(req, res);
      }
      return await rateLimitAuth(req, res, auth.uid);
      
    case 'llm':
      if (!auth) {
        res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Authentication required for LLM endpoints' });
        return false;
      }
      return await rateLimitLLM(req, res, auth.uid, auth.isPremium);
      
    case 'newsletter':
      if (!auth) {
        res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Authentication required' });
        return false;
      }
      return await rateLimitNewsletter(req, res, auth.uid);
      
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
export function withSecurity<TBody = unknown, TQuery = unknown>(
  config: SecurityConfig<TBody, TQuery>,
  handler: SecureHandler<TBody, TQuery>
) {
  const {
    auth: authMode = 'none',
    rateLimit: rateLimitPolicy = 'none',
    body: bodySchema,
    query: querySchema,
    methods,
    cors = true,
    functionOptions = {}
  } = config;

  return onRequest(functionOptions, async (req: Request, res: Response) => {
    try {
      // 1. CORS
      if (handleCors(req, res, cors)) return;
      
      // 2. Method validation
      if (!validateMethod(req, res, methods)) return;
      
      // 3. Authentication (populates req.authContext)
      const authStatus = await handleAuth(req, res, authMode);
      if (authStatus === 'error') return; // Response already sent
      
      // Read auth from req.authContext (set by guards)
      const auth: AuthContext | null = req.authContext ?? null;
      
      // 4. Rate limiting
      const rateLimitOk = await handleRateLimit(req, res, rateLimitPolicy, auth);
      if (!rateLimitOk) return;
      
      // 5. Body validation
      let body: TBody = undefined as TBody;
      if (bodySchema) {
        const validated = await validateBody(req, res, bodySchema);
        if (validated === null) return;
        body = validated;
      }
      
      // 6. Query validation
      let query: TQuery = undefined as TQuery;
      if (querySchema) {
        const validated = await validateQuery(req, res, querySchema);
        if (validated === null) return;
        query = validated;
      }
      
      // 7. Call handler
      await handler({ auth, body, query, req, res });
      
    } catch (error) {
      // Log and return generic error
      logError({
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
export function publicEndpoint<TBody = unknown, TQuery = unknown>(
  config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>,
  handler: SecureHandler<TBody, TQuery>
) {
  return withSecurity({ ...config, auth: 'none', rateLimit: 'public' }, handler);
}

/** Authenticated endpoint - auth required, auth rate limit */
export function authEndpoint<TBody = unknown, TQuery = unknown>(
  config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>,
  handler: SecureHandler<TBody, TQuery>
) {
  return withSecurity({ ...config, auth: 'required', rateLimit: 'auth' }, handler);
}

/** Premium endpoint - premium required, auth rate limit */
export function premiumEndpoint<TBody = unknown, TQuery = unknown>(
  config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>,
  handler: SecureHandler<TBody, TQuery>
) {
  return withSecurity({ ...config, auth: 'premium', rateLimit: 'auth' }, handler);
}

/** LLM endpoint - premium required, strict LLM rate limit */
export function llmEndpoint<TBody = unknown, TQuery = unknown>(
  config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>,
  handler: SecureHandler<TBody, TQuery>
) {
  return withSecurity({ ...config, auth: 'premium', rateLimit: 'llm' }, handler);
}

/** Admin endpoint - admin required, auth rate limit */
export function adminEndpoint<TBody = unknown, TQuery = unknown>(
  config: Omit<SecurityConfig<TBody, TQuery>, 'auth' | 'rateLimit'>,
  handler: SecureHandler<TBody, TQuery>
) {
  return withSecurity({ ...config, auth: 'admin', rateLimit: 'auth' }, handler);
}