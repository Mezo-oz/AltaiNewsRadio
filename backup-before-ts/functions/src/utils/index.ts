/**
 * Shared Utilities Module
 * 
 * Core utilities used across all Firebase Functions.
 */

import * as admin from 'firebase-admin';
import { Response } from 'express';
import { logger } from 'firebase-functions';

// Initialize Firebase Admin (once)
if (!admin.apps.length) {
  admin.initializeApp();
}

// ============================================================
// DATABASE
// ============================================================

/**
 * Get Firebase Realtime Database instance
 */
export function getDb(): admin.database.Database {
  return admin.database();
}

/**
 * Get Firestore instance (if needed)
 */
export function getFirestore(): admin.firestore.Firestore {
  return admin.firestore();
}

/**
 * Get Storage bucket
 */
export function getStorage(): admin.storage.Storage {
  return admin.storage();
}

// ============================================================
// CORS
// ============================================================

/**
 * Set CORS headers on response
 */
export function setCorsHeaders(res: Response): void {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.set('Access-Control-Max-Age', '3600');
}

/**
 * Handle CORS preflight
 */
export function handleCors(res: Response, method: string): boolean {
  setCorsHeaders(res);
  if (method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }
  return false;
}

// ============================================================
// AUTHENTICATION
// ============================================================

interface DecodedToken {
  uid: string;
  email?: string;
  admin?: boolean;
}

/**
 * Verify Firebase ID token from Authorization header
 */
export async function verifyAuth(authHeader: string | undefined): Promise<DecodedToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      admin: decoded.admin === true
    };
  } catch (error) {
    logger.warn('Auth verification failed:', error);
    return null;
  }
}

/**
 * Check if user is admin
 */
export async function isAdmin(uid: string): Promise<boolean> {
  const db = getDb();
  const snap = await db.ref(`admins/${uid}`).once('value');
  return snap.exists() && snap.val() === true;
}

/**
 * Require admin user - throws if not admin
 */
export async function requireAdminUser(authHeader: string | undefined): Promise<DecodedToken> {
  const user = await verifyAuth(authHeader);
  if (!user) {
    throw new Error('Authentication required');
  }
  
  const adminStatus = await isAdmin(user.uid);
  if (!adminStatus) {
    throw new Error('Admin privileges required');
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

/**
 * Process items in batches with concurrency control
 */
export async function batchProcess<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  options: { batchSize?: number; delayMs?: number } = {}
): Promise<R[]> {
  const { batchSize = 10, delayMs = 100 } = options;
  const results: R[] = [];
  
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(processor));
    results.push(...batchResults);
    
    if (i + batchSize < items.length && delayMs > 0) {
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
  count: number, 
  durationMs: number
): Promise<void> {
  const db = getDb();
  await db.ref(`metrics/ingestion/${source}`).push({
    success: true,
    count,
    durationMs,
    timestamp: Date.now()
  });
}

/**
 * Record ingestion error
 */
export async function recordIngestionError(
  source: string, 
  error: string
): Promise<void> {
  const db = getDb();
  await db.ref(`metrics/ingestion/${source}`).push({
    success: false,
    error,
    timestamp: Date.now()
  });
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

// Export admin for direct access if needed
export { admin };
