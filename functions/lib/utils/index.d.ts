/**
 * Shared Utilities Module
 *
 * Core utilities used across all Firebase Functions.
 *
 * IMPORTANT: Uses 'any' type for Request/Response to avoid conflicts
 * between firebase-functions Express types and @types/express
 */
import * as admin from 'firebase-admin';
import { logger } from 'firebase-functions';
/**
 * Get Firebase Realtime Database instance (cached)
 */
export declare function getDb(): admin.database.Database;
/**
 * Get Firestore instance (if needed)
 */
export declare function getFirestore(): admin.firestore.Firestore;
/**
 * Get Storage bucket
 */
export declare function getStorage(): admin.storage.Storage;
/**
 * Set CORS headers on response
 * @param req - Express request (typed as any to avoid conflicts)
 * @param res - Express response (typed as any to avoid conflicts)
 */
export declare function setCorsHeaders(req: any, res: any): void;
/**
 * Handle CORS preflight - returns true if OPTIONS was handled
 * @param res - Express response (typed as any)
 * @param method - HTTP method string
 */
export declare function handleCors(res: any, method: string): boolean;
/**
 * Verify Firebase ID token from Authorization header
 */
export declare function verifyAuth(authHeader: string | undefined): Promise<admin.auth.DecodedIdToken | null>;
/**
 * Check if user is admin by UID or email
 */
export declare function isAdmin(uidOrEmail: string): Promise<boolean>;
/**
 * Require admin user - returns decoded token or null
 * @param req - Express request object (typed as any)
 */
export declare function requireAdminUser(req: any): Promise<admin.auth.DecodedIdToken | null>;
/**
 * Require admin - sends 401/403 response if not admin
 * @param req - Express request (typed as any)
 * @param res - Express response (typed as any)
 */
export declare function requireAdmin(req: any, res: any): Promise<admin.auth.DecodedIdToken | null>;
/**
 * Get OpenAI client instance (lazy loaded)
 */
export declare function getOpenAI(): any;
/**
 * Get Axios instance (lazy loaded)
 */
export declare function getAxios(): any;
/**
 * Get Cheerio instance (lazy loaded)
 */
export declare function getCheerio(): any;
declare function getRedis(): any;
/**
 * Get cached value or fetch fresh
 */
export declare function cachedGet<T>(key: string, fetcher: () => Promise<T>, ttlSeconds?: number): Promise<T>;
/**
 * Invalidate cache key
 */
export declare function cacheInvalidate(key: string): Promise<void>;
/**
 * Check rate limit for a key
 */
export declare function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean;
interface BatchResult<T, R> {
    item: T;
    result: R | null;
    error: string | null;
}
interface BatchOptions {
    concurrency?: number;
    delayMs?: number;
    onProgress?: (progress: {
        completed: number;
        total: number;
        percent: number;
    }) => void;
}
/**
 * Process items in batches with concurrency control
 */
export declare function batchProcess<T, R>(items: T[], processor: (item: T) => Promise<R>, options?: BatchOptions): Promise<BatchResult<T, R>[]>;
/**
 * Record ingestion success
 */
export declare function recordIngestionSuccess(source: string, details?: any): Promise<void>;
/**
 * Record ingestion error
 */
export declare function recordIngestionError(source: string, error: Error | string): Promise<void>;
/**
 * Sleep for specified milliseconds
 */
export declare function sleep(ms: number): Promise<void>;
/**
 * Safely parse JSON
 */
export declare function safeJsonParse<T>(str: string, fallback: T): T;
/**
 * Generate unique ID
 */
export declare function generateId(): string;
/**
 * Clamp number between min and max
 */
export declare function clamp(value: number, min: number, max: number): number;
/**
 * Calculate standard deviation
 */
export declare function standardDeviation(values: number[]): number;
/**
 * Retry async function with exponential backoff
 */
export declare function retry<T>(fn: () => Promise<T>, options?: {
    maxAttempts?: number;
    delayMs?: number;
    backoffMultiplier?: number;
}): Promise<T>;
/**
 * Embed text using OpenAI
 */
export declare function embedText(text: string): Promise<number[]>;
/**
 * Cosine similarity between two vectors
 */
export declare function cosineSimilarity(vecA: number[], vecB: number[]): number;
/**
 * Calculate Brier Score for probability calibration
 * Brier Score = (forecast - outcome)² for single prediction
 * or (1/N) * Σ(forecast - outcome)² for array
 * Lower is better (0 = perfect)
 *
 * @param predictedOrArray - Either a single predicted probability (0-100 or 0-1) or array of predictions
 * @param actual - Actual outcome (0 or 1, or true/false) - only used for single prediction
 */
export declare function calculateBrierScore(predictedOrArray: number | Array<{
    predicted: number;
    actual: 0 | 1;
}>, actual?: boolean | 0 | 1): number;
/**
 * Fetch with timeout
 */
export declare function fetchWithTimeout(url: string, options?: RequestInit, timeoutMs?: number): Promise<Response>;
/**
 * Parse date string to timestamp
 */
export declare function parseDate(dateStr: string | number | Date): number;
export { admin, logger, getRedis };
//# sourceMappingURL=index.d.ts.map