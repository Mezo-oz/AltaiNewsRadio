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

// DO NOT import from 'express' - it causes type conflicts with firebase-functions!
// import { Response } from 'express';  // ← REMOVED

// Initialize Firebase Admin (once)
if (!admin.apps.length) {
  admin.initializeApp();
}

// ============================================================
// DATABASE
// ============================================================

let _db: admin.database.Database | null = null;

/**
 * Get Firebase Realtime Database instance (cached)
 */
export function getDb(): admin.database.Database {
  if (!_db) {
    _db = admin.database();
  }
  return _db;
}

import { getFirestore as getFs } from 'firebase-admin/firestore';

export function getFirestore() {
  return getFs(admin.app(), 'anrai');
}

/**
 * Get Storage bucket
 */
export function getStorage(): admin.storage.Storage {
  return admin.storage();
}

// ============================================================
// CORS - Using 'any' to avoid Express type conflicts
// ============================================================

/**
 * Set CORS headers on response
 * @param req - Express request (typed as any to avoid conflicts)
 * @param res - Express response (typed as any to avoid conflicts)
 */
export function setCorsHeaders(req: any, res: any): void {
  const origin = req?.headers?.origin;
  
  // Allow specific origins
  const allowedOrigins = [
    'https://altainewsrad.io',
    'https://www.altainewsrad.io',
    'https://anrtestmap.web.app',
    'https://anrtestmap.firebaseapp.com',
    'http://localhost:8000',
    'http://localhost:3000',
    'http://localhost:5000'
  ];
  
  if (origin && allowedOrigins.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
  } else {
    res.set('Access-Control-Allow-Origin', '*');
  }
  
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept');
  res.set('Access-Control-Max-Age', '3600');
}

/**
 * Handle CORS preflight - returns true if OPTIONS was handled
 * @param res - Express response (typed as any)
 * @param method - HTTP method string
 */
export function handleCors(res: any, method: string): boolean {
  if (method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }
  return false;
}

// ============================================================
// AUTHENTICATION
// ============================================================

/**
 * Verify Firebase ID token from Authorization header
 */
export async function verifyAuth(authHeader: string | undefined): Promise<admin.auth.DecodedIdToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    return await admin.auth().verifyIdToken(token);
  } catch (error) {
    logger.warn('Auth verification failed:', error);
    return null;
  }
}

/**
 * Check if user is admin by UID or email
 */
export async function isAdmin(uidOrEmail: string): Promise<boolean> {
  const db = getDb();
  
  // Check by UID
  const uidSnap = await db.ref(`admins/${uidOrEmail}`).once('value');
  if (uidSnap.exists()) return true;
  
  // Check admin list for email
  const adminsSnap = await db.ref('admins').once('value');
  const admins = adminsSnap.val() || {};
  
  for (const [uid, data] of Object.entries(admins) as [string, any][]) {
    if (data.email?.toLowerCase() === uidOrEmail.toLowerCase()) {
      return true;
    }
  }
  
  return false;
}

/**
 * Require admin user - returns decoded token or null
 * @param req - Express request object (typed as any)
 */
export async function requireAdminUser(req: any): Promise<admin.auth.DecodedIdToken | null> {
  const authHeader = req?.headers?.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;

  if (!token) {
    return null;
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const uid = decoded.uid;

    // Check admin claim
    if ((decoded as any).admin === true) {
      return decoded;
    }

    // Check if UID or email is admin
    if (await isAdmin(uid) || await isAdmin(email)) {
      return decoded;
    }

    return null;
  } catch (err) {
    logger.warn('requireAdminUser failed:', err);
    return null;
  }
}

/**
 * Require admin - sends 401/403 response if not admin
 * @param req - Express request (typed as any)
 * @param res - Express response (typed as any)
 */
export async function requireAdmin(req: any, res: any): Promise<admin.auth.DecodedIdToken | null> {
  const user = await requireAdminUser(req);
  
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  
  return user;
}

// ============================================================
// OPENAI CLIENT
// ============================================================

let _openai: any = null;

/**
 * Get OpenAI client instance (lazy loaded)
 */
export function getOpenAI(): any {
  if (!_openai) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not set');
    }
    const OpenAI = require('openai');
    _openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }
  return _openai;
}

// ============================================================
// HTTP CLIENT
// ============================================================

let _axios: any = null;

/**
 * Get Axios instance (lazy loaded)
 */
export function getAxios(): any {
  if (!_axios) {
    _axios = require('axios');
  }
  return _axios;
}

let _cheerio: any = null;

/**
 * Get Cheerio instance (lazy loaded)
 */
export function getCheerio(): any {
  if (!_cheerio) {
    _cheerio = require('cheerio');
  }
  return _cheerio;
}

// ============================================================
// REDIS CACHING (Upstash)
// ============================================================

let _redis: any = null;

function getRedis(): any {
  if (!_redis) {
    if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
      return null;
    }
    const { Redis } = require('@upstash/redis');
    _redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN
    });
  }
  return _redis;
}

/**
 * Get cached value or fetch fresh
 */
export async function cachedGet<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds: number = 300
): Promise<T> {
  const redis = getRedis();
  if (!redis) {
    return await fetcher();
  }

  try {
    const cached = await redis.get(key);
    if (cached !== null) {
      return cached;
    }
    const fresh = await fetcher();
    redis.setex(key, ttlSeconds, JSON.stringify(fresh)).catch((err: any) => {
      console.warn('Redis set failed:', err.message);
    });
    return fresh;
  } catch (err: any) {
    console.warn('Redis error:', err.message);
    return await fetcher();
  }
}

/**
 * Invalidate cache key
 */
export async function cacheInvalidate(key: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.del(key);
  } catch (err: any) {
    console.warn('Cache invalidate failed:', err.message);
  }
}

// ============================================================
// RATE LIMITING
// ============================================================

const rateLimits: Map<string, { count: number; resetAt: number }> = new Map();

/**
 * Check rate limit for a key
 */
export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const limit = rateLimits.get(key);
  
  if (!limit || now > limit.resetAt) {
    rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  
  if (limit.count >= maxRequests) {
    return false;
  }
  
  limit.count++;
  return true;
}

// ============================================================
// BATCH PROCESSING
// ============================================================

interface BatchResult<T, R> {
  item: T;
  result: R | null;
  error: string | null;
}

interface BatchOptions {
  concurrency?: number;
  delayMs?: number;
  onProgress?: (progress: { completed: number; total: number; percent: number }) => void;
}

/**
 * Process items in batches with concurrency control
 */
export async function batchProcess<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  options: BatchOptions = {}
): Promise<BatchResult<T, R>[]> {
  const { concurrency = 3, delayMs = 500, onProgress = null } = options;
  const results: BatchResult<T, R>[] = [];
  let completed = 0;

  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    const chunkResults = await Promise.all(
      chunk.map(async (item) => {
        try {
          const result = await processor(item);
          return { item, result, error: null };
        } catch (error: any) {
          return { item, result: null, error: error.message };
        }
      })
    );

    results.push(...chunkResults);
    completed += chunk.length;

    if (onProgress) {
      onProgress({ completed, total: items.length, percent: Math.round(completed / items.length * 100) });
    }

    if (i + concurrency < items.length && delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return results;
}

// ============================================================
// LOGGING & METRICS
// ============================================================

/**
 * Record ingestion success
 */
export async function recordIngestionSuccess(
  source: string, 
  details: any = {}
): Promise<void> {
  const db = getDb();
  const now = Date.now();
  const today = new Date().toISOString().split('T')[0];
  
  await db.ref(`ingestionStatus/${source}`).update({
    lastSuccessAt: now,
    lastSuccessDetails: { ...details, timestamp: now }
  });
  
  await db.ref(`ingestionStatus/${source}/dailyCounts/${today}`)
    .transaction((current: number | null) => (current || 0) + (details.packetCount || 1));
}

/**
 * Record ingestion error
 */
export async function recordIngestionError(
  source: string, 
  error: Error | string
): Promise<void> {
  const db = getDb();
  const now = Date.now();
  const today = new Date().toISOString().split('T')[0];
  
  await db.ref(`ingestionStatus/${source}`).update({
    lastErrorAt: now,
    lastErrorMessage: error instanceof Error ? error.message : String(error)
  });
  
  await db.ref(`ingestionStatus/${source}/errorCounts/${today}`)
    .transaction((current: number | null) => (current || 0) + 1);
}

// ============================================================
// HELPERS
// ============================================================

/**
 * Sleep for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Safely parse JSON
 */
export function safeJsonParse<T>(str: string, fallback: T): T {
  try {
    return JSON.parse(str) as T;
  } catch {
    return fallback;
  }
}

/**
 * Generate unique ID
 */
export function generateId(): string {
  return getDb().ref().push().key || `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Clamp number between min and max
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Calculate standard deviation
 */
export function standardDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
  const avgSquaredDiff = squaredDiffs.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(avgSquaredDiff);
}

/**
 * Retry async function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: { maxAttempts?: number; delayMs?: number; backoffMultiplier?: number } = {}
): Promise<T> {
  const { maxAttempts = 3, delayMs = 1000, backoffMultiplier = 2 } = options;
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      logger.warn(`Attempt ${attempt}/${maxAttempts} failed:`, error);
      
      if (attempt < maxAttempts) {
        const waitTime = delayMs * Math.pow(backoffMultiplier, attempt - 1);
        await sleep(waitTime);
      }
    }
  }
  
  throw lastError;
}

/**
 * Embed text using OpenAI
 */
export async function embedText(text: string): Promise<number[]> {
  const openai = getOpenAI();
  const resp = await openai.embeddings.create({
    model: 'text-embedding-3-large',
    input: text
  });
  return resp.data[0].embedding;
}

/**
 * Cosine similarity between two vectors
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    magA += vecA[i] * vecA[i];
    magB += vecB[i] * vecB[i];
  }
  magA = Math.sqrt(magA);
  magB = Math.sqrt(magB);
  return magA && magB ? dot / (magA * magB) : 0;
}

/**
 * Calculate Brier Score for probability calibration
 * Brier Score = (forecast - outcome)² for single prediction
 * or (1/N) * Σ(forecast - outcome)² for array
 * Lower is better (0 = perfect)
 * 
 * @param predictedOrArray - Either a single predicted probability (0-100 or 0-1) or array of predictions
 * @param actual - Actual outcome (0 or 1, or true/false) - only used for single prediction
 */
export function calculateBrierScore(
  predictedOrArray: number | Array<{ predicted: number; actual: 0 | 1 }>,
  actual?: boolean | 0 | 1
): number {
  // Array overload
  if (Array.isArray(predictedOrArray)) {
    if (predictedOrArray.length === 0) return 1;
    const sum = predictedOrArray.reduce((acc, p) => {
      const error = p.predicted - p.actual;
      return acc + (error * error);
    }, 0);
    return sum / predictedOrArray.length;
  }
  
  // Single prediction overload
  const predicted = predictedOrArray > 1 ? predictedOrArray / 100 : predictedOrArray;
  const outcome = actual === true || actual === 1 ? 1 : 0;
  const error = predicted - outcome;
  return error * error;
}

/**
 * Fetch with timeout
 */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = 30000
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    return response;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Parse date string to timestamp
 */
export function parseDate(dateStr: string | number | Date): number {
  if (typeof dateStr === 'number') return dateStr;
  if (dateStr instanceof Date) return dateStr.getTime();
  
  const parsed = Date.parse(dateStr);
  return isNaN(parsed) ? Date.now() : parsed;
}

// Export admin for direct access if needed
export { admin, logger, getRedis };