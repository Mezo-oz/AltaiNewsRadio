"use strict";
/**
 * Shared Utilities Module
 *
 * Core utilities used across all Firebase Functions.
 *
 * IMPORTANT: Uses 'any' type for Request/Response to avoid conflicts
 * between firebase-functions Express types and @types/express
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = exports.admin = void 0;
exports.getDb = getDb;
exports.getFirestore = getFirestore;
exports.getStorage = getStorage;
exports.setCorsHeaders = setCorsHeaders;
exports.handleCors = handleCors;
exports.verifyAuth = verifyAuth;
exports.isAdmin = isAdmin;
exports.requireAdminUser = requireAdminUser;
exports.requireAdmin = requireAdmin;
exports.getOpenAI = getOpenAI;
exports.getAxios = getAxios;
exports.getCheerio = getCheerio;
exports.cachedGet = cachedGet;
exports.cacheInvalidate = cacheInvalidate;
exports.checkRateLimit = checkRateLimit;
exports.batchProcess = batchProcess;
exports.recordIngestionSuccess = recordIngestionSuccess;
exports.recordIngestionError = recordIngestionError;
exports.sleep = sleep;
exports.safeJsonParse = safeJsonParse;
exports.generateId = generateId;
exports.clamp = clamp;
exports.standardDeviation = standardDeviation;
exports.retry = retry;
exports.embedText = embedText;
exports.cosineSimilarity = cosineSimilarity;
exports.calculateBrierScore = calculateBrierScore;
exports.fetchWithTimeout = fetchWithTimeout;
exports.parseDate = parseDate;
exports.getRedis = getRedis;
const admin = __importStar(require("firebase-admin"));
exports.admin = admin;
const firebase_functions_1 = require("firebase-functions");
Object.defineProperty(exports, "logger", { enumerable: true, get: function () { return firebase_functions_1.logger; } });
// DO NOT import from 'express' - it causes type conflicts with firebase-functions!
// import { Response } from 'express';  // ← REMOVED
// Initialize Firebase Admin (once)
if (!admin.apps.length) {
    admin.initializeApp();
}
// ============================================================
// DATABASE
// ============================================================
let _db = null;
/**
 * Get Firebase Realtime Database instance (cached)
 */
function getDb() {
    if (!_db) {
        _db = admin.database();
    }
    return _db;
}
const firestore_1 = require("firebase-admin/firestore");
function getFirestore() {
    return (0, firestore_1.getFirestore)(admin.app(), 'anrai');
}
/**
 * Get Storage bucket
 */
function getStorage() {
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
function setCorsHeaders(req, res) {
    var _a;
    const origin = (_a = req === null || req === void 0 ? void 0 : req.headers) === null || _a === void 0 ? void 0 : _a.origin;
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
    }
    else {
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
function handleCors(res, method) {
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
async function verifyAuth(authHeader) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    const token = authHeader.split('Bearer ')[1];
    try {
        return await admin.auth().verifyIdToken(token);
    }
    catch (error) {
        firebase_functions_1.logger.warn('Auth verification failed:', error);
        return null;
    }
}
/**
 * Check if user is admin by UID or email
 */
async function isAdmin(uidOrEmail) {
    var _a;
    const db = getDb();
    // Check by UID
    const uidSnap = await db.ref(`admins/${uidOrEmail}`).once('value');
    if (uidSnap.exists())
        return true;
    // Check admin list for email
    const adminsSnap = await db.ref('admins').once('value');
    const admins = adminsSnap.val() || {};
    for (const [uid, data] of Object.entries(admins)) {
        if (((_a = data.email) === null || _a === void 0 ? void 0 : _a.toLowerCase()) === uidOrEmail.toLowerCase()) {
            return true;
        }
    }
    return false;
}
/**
 * Require admin user - returns decoded token or null
 * @param req - Express request object (typed as any)
 */
async function requireAdminUser(req) {
    var _a;
    const authHeader = ((_a = req === null || req === void 0 ? void 0 : req.headers) === null || _a === void 0 ? void 0 : _a.authorization) || '';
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
        if (decoded.admin === true) {
            return decoded;
        }
        // Check if UID or email is admin
        if (await isAdmin(uid) || await isAdmin(email)) {
            return decoded;
        }
        return null;
    }
    catch (err) {
        firebase_functions_1.logger.warn('requireAdminUser failed:', err);
        return null;
    }
}
/**
 * Require admin - sends 401/403 response if not admin
 * @param req - Express request (typed as any)
 * @param res - Express response (typed as any)
 */
async function requireAdmin(req, res) {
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
let _openai = null;
/**
 * Get OpenAI client instance (lazy loaded)
 */
function getOpenAI() {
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
let _axios = null;
/**
 * Get Axios instance (lazy loaded)
 */
function getAxios() {
    if (!_axios) {
        _axios = require('axios');
    }
    return _axios;
}
let _cheerio = null;
/**
 * Get Cheerio instance (lazy loaded)
 */
function getCheerio() {
    if (!_cheerio) {
        _cheerio = require('cheerio');
    }
    return _cheerio;
}
// ============================================================
// REDIS CACHING (Upstash)
// ============================================================
let _redis = null;
function getRedis() {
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
async function cachedGet(key, fetcher, ttlSeconds = 300) {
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
        redis.setex(key, ttlSeconds, JSON.stringify(fresh)).catch((err) => {
            console.warn('Redis set failed:', err.message);
        });
        return fresh;
    }
    catch (err) {
        console.warn('Redis error:', err.message);
        return await fetcher();
    }
}
/**
 * Invalidate cache key
 */
async function cacheInvalidate(key) {
    const redis = getRedis();
    if (!redis)
        return;
    try {
        await redis.del(key);
    }
    catch (err) {
        console.warn('Cache invalidate failed:', err.message);
    }
}
// ============================================================
// RATE LIMITING
// ============================================================
const rateLimits = new Map();
/**
 * Check rate limit for a key
 */
function checkRateLimit(key, maxRequests, windowMs) {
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
/**
 * Process items in batches with concurrency control
 */
async function batchProcess(items, processor, options = {}) {
    const { concurrency = 3, delayMs = 500, onProgress = null } = options;
    const results = [];
    let completed = 0;
    for (let i = 0; i < items.length; i += concurrency) {
        const chunk = items.slice(i, i + concurrency);
        const chunkResults = await Promise.all(chunk.map(async (item) => {
            try {
                const result = await processor(item);
                return { item, result, error: null };
            }
            catch (error) {
                return { item, result: null, error: error.message };
            }
        }));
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
async function recordIngestionSuccess(source, details = {}) {
    const db = getDb();
    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`ingestionStatus/${source}`).update({
        lastSuccessAt: now,
        lastSuccessDetails: Object.assign(Object.assign({}, details), { timestamp: now })
    });
    await db.ref(`ingestionStatus/${source}/dailyCounts/${today}`)
        .transaction((current) => (current || 0) + (details.packetCount || 1));
}
/**
 * Record ingestion error
 */
async function recordIngestionError(source, error) {
    const db = getDb();
    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`ingestionStatus/${source}`).update({
        lastErrorAt: now,
        lastErrorMessage: error instanceof Error ? error.message : String(error)
    });
    await db.ref(`ingestionStatus/${source}/errorCounts/${today}`)
        .transaction((current) => (current || 0) + 1);
}
// ============================================================
// HELPERS
// ============================================================
/**
 * Sleep for specified milliseconds
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
/**
 * Safely parse JSON
 */
function safeJsonParse(str, fallback) {
    try {
        return JSON.parse(str);
    }
    catch (_a) {
        return fallback;
    }
}
/**
 * Generate unique ID
 */
function generateId() {
    return getDb().ref().push().key || `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}
/**
 * Clamp number between min and max
 */
function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}
/**
 * Calculate standard deviation
 */
function standardDeviation(values) {
    if (values.length === 0)
        return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    const avgSquaredDiff = squaredDiffs.reduce((a, b) => a + b, 0) / values.length;
    return Math.sqrt(avgSquaredDiff);
}
/**
 * Retry async function with exponential backoff
 */
async function retry(fn, options = {}) {
    const { maxAttempts = 3, delayMs = 1000, backoffMultiplier = 2 } = options;
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await fn();
        }
        catch (error) {
            lastError = error;
            firebase_functions_1.logger.warn(`Attempt ${attempt}/${maxAttempts} failed:`, error);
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
async function embedText(text) {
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
function cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length !== vecB.length)
        return 0;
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
function calculateBrierScore(predictedOrArray, actual) {
    // Array overload
    if (Array.isArray(predictedOrArray)) {
        if (predictedOrArray.length === 0)
            return 1;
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
async function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, Object.assign(Object.assign({}, options), { signal: controller.signal }));
        return response;
    }
    finally {
        clearTimeout(timeout);
    }
}
/**
 * Parse date string to timestamp
 */
function parseDate(dateStr) {
    if (typeof dateStr === 'number')
        return dateStr;
    if (dateStr instanceof Date)
        return dateStr.getTime();
    const parsed = Date.parse(dateStr);
    return isNaN(parsed) ? Date.now() : parsed;
}
//# sourceMappingURL=index.js.map