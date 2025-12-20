"use strict";
/**
 * UNIFIED INGESTION SYSTEM
 *
 * Single source of truth for ALL intelligence ingestion.
 *
 * Design Principles:
 * 1. EVERY WORD is captured - no truncation anywhere
 * 2. Raw HTML stored for auditability
 * 3. One storage location: /articles/{id}
 * 4. Complete audit trail for every ingestion
 *
 * Replaces: scrapers.ts, rss-feeds.ts, full-text-ingestion.ts,
 *           isw-audit.ts (ingestion parts), longform-scrapers.ts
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
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.QUARANTINE_THRESHOLDS = exports.CIRCUIT_BREAKER_CONFIG = exports.scheduledMtprotoIngestion = exports.scheduledTelegramIngestion = exports.scheduledAnalysisIngestion = exports.scheduledNewsIngestion = exports.scheduledWireIngestion = exports.scheduledHealthCheck = exports.sourceHealthStatus = exports.systemHealth = exports.ingestionStatus = exports.testExtract = exports.ingest = exports.TELEGRAM_CHANNELS = exports.SOURCE_REGISTRY = void 0;
exports.ingestFromRSS = ingestFromRSS;
exports.ingestFromList = ingestFromList;
exports.ingestFromTelegram = ingestFromTelegram;
exports.extractArticle = extractArticle;
exports.extractTelegramChannel = extractTelegramChannel;
exports.storeArticle = storeArticle;
exports.fetchRSSFeed = fetchRSSFeed;
exports.detectRegions = detectRegions;
exports.ingestMtprotoSnapshots = ingestMtprotoSnapshots;
exports.requestMtprotoIngestion = requestMtprotoIngestion;
exports.getSourceHealth = getSourceHealth;
exports.isSourcePaused = isSourcePaused;
exports.recordSourceSuccess = recordSourceSuccess;
exports.recordSourceFailure = recordSourceFailure;
exports.recordQuarantine = recordQuarantine;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
// ============================================================
// TELEGRAM-FIRST IMPORTS (Unicode-aware content validation)
// ============================================================
const telegram_sources_1 = require("./telegram-sources");
const content_validation_1 = require("./content-validation");
const curated_parser_1 = require("./curated-parser");
// ============================================================
// GUARDRAILS & THRESHOLDS
// ============================================================
const COVERAGE_THRESHOLD = 0.80; // Fail if below 80% coverage
const MIN_WORD_COUNT = 100; // Reject articles below this
const MIN_CONTENT_RATIO = 0.7; // Letters vs total chars (catches boilerplate)
/**
 * Check content cleanliness - Unicode-aware version
 * Uses \p{L} for any Unicode letter (Latin, Cyrillic, Arabic, etc.)
 */
function checkContentCleanliness(text, source) {
    const issues = [];
    // Detect script type for appropriate thresholds
    const script = (0, content_validation_1.detectScript)(text);
    // Use Unicode-aware letter ratio
    const ratio = (0, content_validation_1.calculateLetterRatio)(text);
    // Script-specific thresholds
    const SCRIPT_THRESHOLDS = {
        latin: 0.55,
        cyrillic: 0.15, // Cyrillic-heavy content has different ratio
        arabic: 0.10,
        cjk: 0.05,
        mixed: 0.20,
        other: 0.10
    };
    const threshold = SCRIPT_THRESHOLDS[script] || 0.55;
    if (ratio < threshold) {
        issues.push(`Low letter ratio for ${script}: ${(ratio * 100).toFixed(1)}% < ${(threshold * 100)}%`);
    }
    // Check for repeated lines (navigation, footers)
    const lines = text.split('\n').filter(l => l.trim().length > 20);
    const uniqueLines = new Set(lines);
    if (lines.length > 5 && uniqueLines.size / lines.length < 0.7) {
        issues.push(`High repetition: ${lines.length} lines, only ${uniqueLines.size} unique`);
    }
    // Check for common boilerplate phrases
    const boilerplate = [
        'cookie', 'privacy policy', 'subscribe to', 'sign up for',
        'advertisement', 'sponsored content', 'read more', 'related articles'
    ];
    const lowerText = text.toLowerCase();
    const boilerplateCount = boilerplate.filter(b => lowerText.includes(b)).length;
    if (boilerplateCount > 3) {
        issues.push(`Boilerplate detected: ${boilerplateCount} markers`);
    }
    return {
        clean: issues.length === 0,
        ratio,
        issues,
        script
    };
}
/**
 * Alert on ingestion failures
 */
async function alertIngestionFailure(category, reason, details) {
    const db = (0, utils_1.getDb)();
    const alert = {
        category,
        reason,
        details,
        timestamp: Date.now(),
        status: 'unresolved'
    };
    await db.ref(`alerts/ingestion/${Date.now()}`).set(alert);
    firebase_functions_1.logger.error(`[ALERT] Ingestion failure: ${category} - ${reason}`, details);
}
// ============================================================
// CIRCUIT BREAKER FUNCTIONS
// ============================================================
/**
 * Get source health state from DB
 */
async function getSourceHealth(domain) {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref(`source_health/${domain.replace(/\./g, '_')}/state`).once('value');
    if (snap.exists()) {
        return snap.val();
    }
    return {
        domain,
        consecutiveFailures: 0,
        pausedUntil: null,
        lastSuccess: null,
        lastError: null,
        lastErrorTime: null,
        totalFailures24h: 0,
        totalSuccesses24h: 0,
    };
}
/**
 * Check if source is paused (circuit breaker open)
 */
async function isSourcePaused(domain) {
    const health = await getSourceHealth(domain);
    const now = Date.now();
    if (health.pausedUntil && health.pausedUntil > now) {
        return {
            paused: true,
            reason: `Paused after ${health.consecutiveFailures} consecutive failures: ${health.lastError}`,
            resumesAt: health.pausedUntil
        };
    }
    return { paused: false };
}
/**
 * Record source fetch success - resets circuit breaker
 */
async function recordSourceSuccess(domain) {
    const db = (0, utils_1.getDb)();
    const path = `source_health/${domain.replace(/\./g, '_')}/state`;
    await db.ref(path).update({
        consecutiveFailures: 0,
        pausedUntil: null,
        lastSuccess: Date.now(),
    });
    // Increment 24h success counter
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/successes`)
        .transaction((current) => (current || 0) + 1);
}
/**
 * Record source fetch failure - may trip circuit breaker
 */
async function recordSourceFailure(domain, error) {
    const db = (0, utils_1.getDb)();
    const path = `source_health/${domain.replace(/\./g, '_')}/state`;
    const health = await getSourceHealth(domain);
    const newFailures = health.consecutiveFailures + 1;
    const now = Date.now();
    const updates = {
        consecutiveFailures: newFailures,
        lastError: error,
        lastErrorTime: now,
    };
    // Trip circuit breaker if too many failures
    let tripped = false;
    let pausedUntil;
    if (newFailures >= CIRCUIT_BREAKER_CONFIG.maxConsecutiveFailures) {
        pausedUntil = now + CIRCUIT_BREAKER_CONFIG.pauseDurationMs;
        updates.pausedUntil = pausedUntil;
        tripped = true;
        firebase_functions_1.logger.error(`[CircuitBreaker] TRIPPED for ${domain}: ${newFailures} consecutive failures. Paused until ${new Date(pausedUntil).toISOString()}`);
        // Alert on circuit breaker trip
        await alertIngestionFailure('circuit_breaker', 'source_paused', {
            domain,
            consecutiveFailures: newFailures,
            lastError: error,
            pausedUntil: new Date(pausedUntil).toISOString()
        });
    }
    await db.ref(path).update(updates);
    // Increment 24h failure counter
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/failures`)
        .transaction((current) => (current || 0) + 1);
    return { tripped, pausedUntil };
}
/**
 * Record quarantine event for monitoring
 */
async function recordQuarantine(domain, reason) {
    const db = (0, utils_1.getDb)();
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`source_health/${domain.replace(/\./g, '_')}/daily/${today}/quarantined`)
        .transaction((current) => (current || 0) + 1);
    firebase_functions_1.logger.warn(`[Quarantine] Article from ${domain} quarantined: ${reason}`);
}
/**
 * Get assessmentRole for a source, with smart defaults
 */
function getAssessmentRole(config) {
    if (config.assessmentRole)
        return config.assessmentRole;
    // Default based on sourceType
    switch (config.sourceType) {
        case 'analysis':
        case 'government':
            return 'primary_analysis';
        case 'wire':
        case 'news':
            return 'primary_reporting';
        case 'telegram':
            return 'confirmation_only';
        default:
            return 'primary_reporting';
    }
}
const CIRCUIT_BREAKER_CONFIG = {
    maxConsecutiveFailures: 5, // Pause after 5 failures
    pauseDurationMs: 6 * 60 * 60 * 1000, // 6 hours
    maxArticlesPerSourcePerRun: 15,
    maxTotalFetchesPerCategoryRun: 100,
};
exports.CIRCUIT_BREAKER_CONFIG = CIRCUIT_BREAKER_CONFIG;
// Quarantine thresholds
const QUARANTINE_THRESHOLDS = {
    minLetterRatio: 0.55, // Below this = quarantine
    maxBoilerplateCount: 4, // Above this = quarantine
    minUniqueLineRatio: 0.5, // Below this = quarantine
};
exports.QUARANTINE_THRESHOLDS = QUARANTINE_THRESHOLDS;
// ============================================================
// SOURCE REGISTRY - All sources in one place
// ============================================================
exports.SOURCE_REGISTRY = {
    // === TIER 1: Wire Services & Primary Analysis ===
    // NOTE: AFP intentionally disabled public RSS/scraping - they sell content through syndication
    // Use AP + BBC as tier1 wire replacements instead
    // NOTE: Reuters is currently blocked (403/401 on all endpoints)
    // Tabled for now - using AP + BBC as replacement tier1 wires
    'apnews.com': {
        name: 'AP News',
        domain: 'apnews.com',
        reliability: 0.93,
        reliabilityTier: 'tier1',
        sourceType: 'wire',
        assessmentRole: 'primary_reporting',
        // RSS unreliable - use list-based ingestion instead
        listUrl: 'https://apnews.com/world-news',
        listSelector: 'a[href*="/article/"]',
        baseUrl: 'https://apnews.com',
        selectors: {
            title: ['h1.Page-headline', 'h1[class*="Headline"]', 'article h1', 'h1'],
            content: ['.RichTextStoryBody p', '.Article p', 'article p', '[class*="StoryBody"] p', 'main p'],
            date: ['.Timestamp', 'time[datetime]', '[class*="Timestamp"]'],
            author: ['.Page-authors', '.byline', '[class*="Author"]']
        },
        removeSelectors: ['.ad', '.related', 'aside', 'script', 'style', 'nav', 'footer'],
        delayMs: 2500
    },
    'understandingwar.org': {
        name: 'ISW',
        domain: 'understandingwar.org',
        reliability: 0.90,
        reliabilityTier: 'tier1',
        sourceType: 'analysis',
        assessmentRole: 'primary_analysis', // Think tank analysis
        listUrl: 'https://www.understandingwar.org/publications',
        listSelector: 'a[href*="/backgrounder/"], a[href*="/research/"], .views-row a, .view-content a',
        baseUrl: 'https://www.understandingwar.org',
        selectors: {
            title: ['h1.page-title', 'h1'],
            content: ['.field-name-body p', '.body-content p', 'article p', '.node-content p', '.entry-content p', 'main p'],
            date: ['.field-name-post-date', '.date', 'time'],
            author: ['.field-name-field-author']
        },
        removeSelectors: ['.sidebar', 'nav', 'footer', 'script', 'style', '.share-buttons', '.social', '.related-posts'],
        delayMs: 2000
    },
    // === TIER 1: News ===
    'bbc.com': {
        name: 'BBC',
        domain: 'bbc.com',
        reliability: 0.88,
        reliabilityTier: 'tier1',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        rssUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml',
        selectors: {
            title: ['h1#main-heading', 'h1[id*="heading"]', 'article h1', 'h1'],
            content: ['[data-component="text-block"] p', '[data-testid="paragraph"] p', 'article p', '.ssrcss-uf6wea-RichTextComponentWrapper p', '.article__body p', 'main p'],
            date: ['time[datetime]', '[data-testid="timestamp"]'],
            author: ['[data-testid="byline"]', '.author-name']
        },
        removeSelectors: ['.ad', 'aside', 'nav', 'footer', 'script', 'style', '[data-component="links-block"]', '[data-component="image-block"]'],
        delayMs: 2000
    },
    // === TIER 2: Regional & Specialized ===
    'aljazeera.com': {
        name: 'Al Jazeera',
        domain: 'aljazeera.com',
        reliability: 0.82,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        rssUrl: 'https://www.aljazeera.com/xml/rss/all.xml',
        selectors: {
            title: ['h1.article__title', 'header h1', 'article h1', 'h1'],
            content: ['.wysiwyg p', '.article__body p', 'article p', '[class*="article-body"] p', 'main p'],
            date: ['.article__date time', 'time[datetime]', '[class*="date"]'],
            author: ['.article__author-name', '[class*="author"]', '.byline']
        },
        removeSelectors: ['.ad', 'aside', '.related', 'script', 'style', 'nav', 'footer', '.more-on'],
        delayMs: 2000
    },
    // 🚫 DISABLED: Guardian blocks aggressively, ToS restrictive
    'theguardian.com': {
        name: 'The Guardian',
        domain: 'theguardian.com',
        reliability: 0.85,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'experimental', // 🚫 DISABLED - blocks scrapers, ToS issues
        rssUrl: 'https://www.theguardian.com/world/rss',
        selectors: {
            title: ['h1[class*="headline"]', 'article h1', 'h1'],
            content: ['.article-body-commercial-selector p', '[data-gu-name="body"] p', 'article p', '#maincontent p', 'main p'],
            date: ['time[datetime]', '[class*="timestamp"]'],
            author: ['address a', '[rel="author"]', '[class*="byline"]']
        },
        removeSelectors: ['.ad', 'aside', 'script', 'style', 'nav', 'footer', '.related', 'figure'],
        delayMs: 1500
    },
    'criticalthreats.org': {
        name: 'Critical Threats',
        domain: 'criticalthreats.org',
        reliability: 0.87,
        reliabilityTier: 'tier1',
        sourceType: 'analysis',
        assessmentRole: 'primary_analysis', // Think tank analysis
        listUrl: 'https://www.criticalthreats.org/analysis',
        listSelector: '.view-content a[href*="/analysis/"], .views-row a[href*="/analysis/"], article a[href*="/analysis/"], a[href*="/analysis/"]',
        baseUrl: 'https://www.criticalthreats.org',
        selectors: {
            title: ['h1.entry-title', 'h1'],
            content: ['.entry-content p', 'article p', 'main p'],
            date: ['.entry-date', 'time[datetime]'],
            author: ['.author']
        },
        removeSelectors: ['.sidebar', 'script', 'style', 'nav', 'footer'],
        delayMs: 2000
    },
    // === NEW TIER 1: Analysis & Think Tanks ===
    // 🚫 DISABLED: Axios blocks aggressively (403 errors in logs)
    'axios.com': {
        name: 'Axios',
        domain: 'axios.com',
        reliability: 0.88,
        reliabilityTier: 'tier1',
        sourceType: 'analysis',
        assessmentRole: 'experimental', // 🚫 DISABLED - blocks all requests
        // List page blocked - use RSS feed instead
        rssUrl: 'https://api.axios.com/feed/',
        selectors: {
            title: ['h1', 'article h1', '[class*="headline"]'],
            content: ['[class*="story-body"] p', 'article p', 'main p', '[class*="content"] p'],
            date: ['time[datetime]', '[class*="date"]'],
            author: ['[class*="author"]', '.byline']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.ad', '[class*="newsletter"]', '[class*="related"]'],
        delayMs: 2000
    },
    'csis.org': {
        name: 'CSIS',
        domain: 'csis.org',
        reliability: 0.89,
        reliabilityTier: 'tier1',
        sourceType: 'analysis',
        assessmentRole: 'primary_analysis', // Think tank analysis
        listUrl: 'https://www.csis.org/analysis',
        listSelector: 'a[href*="/analysis/"]',
        baseUrl: 'https://www.csis.org',
        selectors: {
            title: ['h1.page-title', 'h1', 'article h1'],
            content: ['.body-content p', '.field-body p', 'article p', 'main p'],
            date: ['.date', 'time[datetime]', '[class*="date"]'],
            author: ['.author', '[class*="author"]', '.byline']
        },
        removeSelectors: ['.sidebar', 'aside', 'nav', 'footer', 'script', 'style', '.related'],
        delayMs: 2500
    },
    'rusi.org': {
        name: 'RUSI',
        domain: 'rusi.org',
        reliability: 0.88,
        reliabilityTier: 'tier1',
        sourceType: 'analysis',
        assessmentRole: 'primary_analysis', // Think tank analysis
        listUrl: 'https://www.rusi.org/explore-our-research/publications/commentary',
        listSelector: 'a[href*="/explore-our-research/"], a[href*="/publications/"]',
        baseUrl: 'https://www.rusi.org',
        selectors: {
            title: ['h1', 'article h1', '.page-title'],
            content: ['.article-content p', '.body p', 'article p', 'main p'],
            date: ['time[datetime]', '.date', '[class*="date"]'],
            author: ['.author', '[class*="author"]']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.sidebar'],
        delayMs: 2500
    },
    // === TIER 1: Government Sources ===
    'gov.uk': {
        name: 'UK MoD Defence Intelligence',
        domain: 'gov.uk',
        reliability: 0.92,
        reliabilityTier: 'tier1',
        sourceType: 'government',
        assessmentRole: 'primary_analysis', // Government sources
        listUrl: 'https://www.gov.uk/government/collections/defence-intelligence-updates',
        listSelector: 'a[href*="/government/publications/"]',
        baseUrl: 'https://www.gov.uk',
        selectors: {
            title: ['h1', '.gem-c-title__text', 'article h1'],
            content: ['.govspeak p', '.gem-c-govspeak p', 'article p', 'main p'],
            date: ['time[datetime]', '.gem-c-metadata__definition'],
            author: ['.gem-c-metadata__definition']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related'],
        delayMs: 2000
    },
    // === NEW TIER 1: News ===
    'npr.org': {
        name: 'NPR',
        domain: 'npr.org',
        reliability: 0.87,
        reliabilityTier: 'tier1',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        listUrl: 'https://www.npr.org/sections/world/',
        listSelector: 'a[href*="/2025/"], a[href*="/2024/"]',
        baseUrl: 'https://www.npr.org',
        selectors: {
            title: ['h1', 'article h1', '.storytitle'],
            content: ['.storytext p', '#storytext p', 'article p', 'main p'],
            date: ['time[datetime]', '.dateblock', '[class*="date"]'],
            author: ['.byline', '[class*="author"]']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '#ad'],
        delayMs: 2000
    },
    'pbs.org': {
        name: 'PBS NewsHour',
        domain: 'pbs.org',
        reliability: 0.87,
        reliabilityTier: 'tier1',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        listUrl: 'https://www.pbs.org/newshour/world',
        listSelector: 'a[href*="/newshour/world/"]',
        baseUrl: 'https://www.pbs.org',
        selectors: {
            title: ['h1', 'article h1', '.post-title'],
            content: ['.body-text p', '.post-body p', 'article p', 'main p'],
            date: ['time[datetime]', '.post-date', '[class*="date"]'],
            author: ['.byline', '[class*="author"]']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related'],
        delayMs: 2000
    },
    // === NEW TIER 2: Regional News ===
    'france24.com': {
        name: 'France 24',
        domain: 'france24.com',
        reliability: 0.84,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        rssUrl: 'https://www.france24.com/en/rss',
        selectors: {
            title: ['h1', 'article h1', '.article__title'],
            content: ['.article__text p', '.t-content__body p', 'article p', 'main p'],
            date: ['time[datetime]', '.article__date', '[class*="date"]'],
            author: ['.article__author', '[class*="author"]']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
        delayMs: 2000
    },
    'dw.com': {
        name: 'Deutsche Welle',
        domain: 'dw.com',
        reliability: 0.85,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        rssUrl: 'https://rss.dw.com/rdf/rss-en-world',
        selectors: {
            title: ['h1', 'article h1', '.article-header h1'],
            content: ['.rich-text p', '.article-body p', 'article p', 'main p'],
            date: ['time[datetime]', '[class*="date"]'],
            author: ['.author', '[class*="author"]']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
        delayMs: 2000
    },
    'politico.eu': {
        name: 'Politico Europe',
        domain: 'politico.eu',
        reliability: 0.84,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        listUrl: 'https://www.politico.eu/section/foreign-affairs/',
        listSelector: 'a[href*="/article/"]',
        baseUrl: 'https://www.politico.eu',
        selectors: {
            title: ['h1', 'article h1', '.article-header h1'],
            content: ['.article__content p', '.story-text p', 'article p', 'main p'],
            date: ['time[datetime]', '[class*="date"]'],
            author: ['.author', '[class*="author"]', '.byline']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad', '.paywall'],
        delayMs: 2500
    },
    'japantimes.co.jp': {
        name: 'Japan Times',
        domain: 'japantimes.co.jp',
        reliability: 0.82,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        listUrl: 'https://www.japantimes.co.jp/news/world/',
        listSelector: 'a[href*="/news/"]',
        baseUrl: 'https://www.japantimes.co.jp',
        selectors: {
            title: ['h1', 'article h1', '.article-title'],
            content: ['.article-body p', '.jtarticle p', 'article p', 'main p'],
            date: ['time[datetime]', '.date', '[class*="date"]'],
            author: ['.author', '[class*="author"]', '.byline']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
        delayMs: 2000
    },
    // === TIER 2: Ukraine-Specific ===
    'kyivindependent.com': {
        name: 'Kyiv Independent',
        domain: 'kyivindependent.com',
        reliability: 0.83,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        // List page blocked - use RSS feed instead
        rssUrl: 'https://kyivindependent.com/feed/',
        selectors: {
            title: ['h1', 'article h1', '.post-title'],
            content: ['.post-content p', '.article-content p', 'article p', 'main p'],
            date: ['time[datetime]', '.post-date', '[class*="date"]'],
            author: ['.author', '[class*="author"]', '.byline']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad', '.newsletter'],
        delayMs: 2000
    },
    'kyivpost.com': {
        name: 'Kyiv Post',
        domain: 'kyivpost.com',
        reliability: 0.80,
        reliabilityTier: 'tier2',
        sourceType: 'news',
        assessmentRole: 'primary_reporting', // News source
        listUrl: 'https://www.kyivpost.com/war',
        listSelector: 'a[href*="/post/"]',
        baseUrl: 'https://www.kyivpost.com',
        selectors: {
            title: ['h1', 'article h1', '.article-title'],
            content: ['.article-body p', '.post-content p', 'article p', 'main p'],
            date: ['time[datetime]', '.date', '[class*="date"]'],
            author: ['.author', '[class*="author"]', '.byline']
        },
        removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
        delayMs: 2000
    }
};
// ============================================================
// TELEGRAM CHANNELS - Built from TELEGRAM_SOURCES (45 channels)
// ============================================================
// Build TELEGRAM_CHANNELS from the new TELEGRAM_SOURCES registry
// This maintains backward compatibility with existing code
exports.TELEGRAM_CHANNELS = {};
// Region mapping for channels (default regions)
const CHANNEL_REGIONS = {
    // Ukraine/Russia focused
    'astrapress': 'russia', 'kommersant': 'russia', 'interfaxonline': 'russia',
    'meduzalive': 'ukraine', 'rbc_news': 'russia', 'DeepStateUA': 'ukraine',
    'CITeam': 'ukraine', 'ButusovPlus': 'ukraine', 'GeneralStaffZSU': 'ukraine',
    'svobodnieslova': 'russia', 'istories_media': 'russia', 'theinsider': 'russia',
    'mediazzzona': 'russia', 'novaya_europe': 'russia', 'novaya_pishet': 'russia',
    'moscowtimes_ru': 'russia', 'bbcrussian': 'ukraine', 'dwglavnoe': 'ukraine',
    'BILD_Russian': 'ukraine', 'radiosvoboda': 'ukraine', 'tvrain': 'russia',
    'mozhemobyasnit': 'russia', 'rybar': 'ukraine', 'dva_majors': 'ukraine',
    'bbbreaking': 'global', 'ru2ch': 'russia', 'ivan_utenkov13': 'ukraine',
    'milinfolive': 'ukraine', 'readovkanews': 'russia', 'voin_dv': 'ukraine',
    'mash': 'russia', 'motopatriot78': 'ukraine', 'oko_goro': 'ukraine',
    'exilenova_plus': 'russia', 'supernova_plus': 'russia', 'Ateobreaking': 'global',
    'bazabazon': 'russia', 'sotaproject': 'russia', 'ostorozhno_moskva': 'russia',
    'kontext_channel': 'russia', 'wargonzo': 'ukraine', 'voenacher': 'ukraine',
    'tass_agency': 'russia', 'mod_russia': 'russia',
    // Middle East / Iran
    'IranintlTV': 'iran', 'Middle_East_Spectator': 'israel',
    // Curated news wire
    'altainewsradio': 'global',
};
// Initialize TELEGRAM_CHANNELS from TELEGRAM_SOURCES
for (const [channelName, config] of Object.entries(telegram_sources_1.TELEGRAM_SOURCES)) {
    exports.TELEGRAM_CHANNELS[channelName] = {
        name: ((_a = config.description) === null || _a === void 0 ? void 0 : _a.split(' - ')[0]) || channelName,
        region: CHANNEL_REGIONS[channelName] || 'global',
        reliability: config.weight, // Use weight as reliability proxy
        tier: config.tier,
        bias: config.bias
    };
}
// ============================================================
// REGION DETECTION (moved before MTProto for dependency order)
// ============================================================
const REGION_KEYWORDS = {
    ukraine: ['ukraine', 'ukrainian', 'kyiv', 'kiev', 'zelensky', 'zelenskyy', 'donbas', 'donbass', 'crimea', 'kharkiv', 'odesa', 'odessa', 'pokrovsk', 'bakhmut', 'avdiivka', 'kherson', 'zaporizhzhia'],
    russia: ['russia', 'russian', 'putin', 'kremlin', 'moscow', 'lavrov', 'shoigu', 'gerasimov'],
    iran: ['iran', 'iranian', 'tehran', 'irgc', 'khamenei', 'raisi', 'persian gulf'],
    israel: ['israel', 'israeli', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'west bank'],
    gaza: ['gaza', 'hamas', 'palestinian', 'rafah', 'khan younis', 'jabalia'],
    yemen: ['yemen', 'yemeni', 'houthi', 'sanaa', 'aden', 'red sea'],
    syria: ['syria', 'syrian', 'assad', 'damascus', 'idlib', 'aleppo'],
    china: ['china', 'chinese', 'beijing', 'pla', 'xi jinping', 'taiwan strait'],
    taiwan: ['taiwan', 'taiwanese', 'taipei', 'tsai'],
    korea: ['north korea', 'dprk', 'pyongyang', 'kim jong', 'korean peninsula'],
    lebanon: ['lebanon', 'lebanese', 'hezbollah', 'beirut', 'nasrallah'],
    iraq: ['iraq', 'iraqi', 'baghdad', 'mosul', 'basra'],
    afghanistan: ['afghanistan', 'afghan', 'kabul', 'taliban'],
};
function detectRegions(text) {
    const lowerText = text.toLowerCase();
    const detected = [];
    for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
        if (keywords.some(kw => lowerText.includes(kw))) {
            detected.push(region);
        }
    }
    return detected.length > 0 ? detected : ['global'];
}
// ============================================================
// MTPROTO FALLBACK SYSTEM
// ============================================================
/**
 * Request MTProto ingestion for a channel
 *
 * This is now the PRIMARY ingestion path, not a fallback.
 * Called by scheduler for ALL channels.
 * Rate limited: 1 request per channel per 30 minutes
 */
async function requestMtprotoIngestion(channel, tier, reason) {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const key = `${now}`;
    // Rate limit: 1 request per channel per 30 minutes
    const last = await db.ref(`system/mtproto/lastRequestByChannel/${channel}`).once('value');
    if (last.exists() && now - last.val() < 30 * 60 * 1000) {
        firebase_functions_1.logger.debug(`[MTProto] Rate limited for ${channel}`);
        return;
    }
    await db.ref(`mtproto_requests/telegram/${channel}/${key}`).set({
        channel,
        tier,
        reason,
        requestedAt: now,
        status: 'pending',
        limit: 50,
        windowMinutes: 240
    });
    await db.ref(`system/mtproto/lastRequestByChannel/${channel}`).set(now);
    firebase_functions_1.logger.info(`[MTProto] Request enqueued for ${channel}: ${reason}`);
}
/**
 * Expire stale MTProto requests that Pi never processed
 * Prevents zombie "pending" state if Pi is down
 */
async function expireStaleRequests() {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const EXPIRE_AFTER_MS = 30 * 60 * 1000; // 30 minutes
    let expired = 0;
    const requestsSnap = await db.ref('mtproto_requests/telegram').once('value');
    const requests = requestsSnap.val() || {};
    for (const [channel, channelRequests] of Object.entries(requests)) {
        for (const [reqId, req] of Object.entries(channelRequests || {})) {
            if (req.status !== 'pending')
                continue;
            const age = now - req.requestedAt;
            if (age > EXPIRE_AFTER_MS) {
                await db.ref(`mtproto_requests/telegram/${channel}/${reqId}/status`).set('expired');
                await db.ref(`mtproto_requests/telegram/${channel}/${reqId}/expiredAt`).set(now);
                firebase_functions_1.logger.warn(`[MTProto] Expired stale request for ${channel}/${reqId} (age: ${Math.round(age / 60000)}min)`);
                expired++;
            }
        }
    }
    if (expired > 0) {
        firebase_functions_1.logger.info(`[MTProto] Expired ${expired} stale requests`);
    }
    return expired;
}
/**
 * Record MTProto usage for proof-of-non-use auditing
 * Tracks daily totals at /system/mtproto/usage/{YYYY-MM-DD}
 */
async function recordMtprotoUsage(ingested, curated = 0) {
    if (ingested === 0 && curated === 0)
        return; // Don't write zeros
    const db = (0, utils_1.getDb)();
    const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    await db.ref(`system/mtproto/usage/${date}`).transaction((current) => {
        const existing = current || { totalArticles: 0, totalCurated: 0, runs: 0 };
        return {
            totalArticles: existing.totalArticles + ingested,
            totalCurated: existing.totalCurated + curated,
            runs: existing.runs + 1,
            lastRunAt: Date.now()
        };
    });
    firebase_functions_1.logger.info(`[MTProto] Recorded usage: +${ingested} articles (+${curated} curated) for ${date}`);
}
/**
 * Ingest MTProto snapshots into /articles
 *
 * Converts snapshots written by Pi into Article objects
 * using the same storeArticle() pipeline.
 *
 * MTProto is the CANONICAL ingestion path. Content is labeled with:
 * - source: "Telegram: {channel}" or "{origin} (via {channel})" for curated
 * - audit.extractionMethod: "mtproto" or "mtproto-curated"
 *
 * Includes curated message parsing for altainewsradio.
 */
async function ingestMtprotoSnapshots() {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref('mtproto_snapshots/telegram').once('value');
    const data = snap.val() || {};
    let ingested = 0;
    let errors = 0;
    let curated = 0;
    // First, expire any stale requests
    const expired = await expireStaleRequests();
    for (const [channel, requests] of Object.entries(data)) {
        for (const [reqId, snapshot] of Object.entries(requests)) {
            // Skip already ingested or failed
            if (snapshot.ingestedAt || snapshot.status !== 'ok')
                continue;
            const channelConfig = exports.TELEGRAM_CHANNELS[channel];
            const sourceConfig = (0, telegram_sources_1.getTelegramSourceConfig)(channel);
            for (const msg of snapshot.messages || []) {
                // Skip very short messages (unless they have media)
                if (!msg.text || msg.text.trim().length < 20) {
                    if (!msg.hasMedia)
                        continue;
                }
                try {
                    const messageText = msg.text || '';
                    // =====================================================
                    // 📰 CURATED MESSAGE DETECTION (for altainewsradio)
                    // =====================================================
                    let curatedMetadata;
                    let processedText = messageText;
                    let curatedHeadline = '';
                    if ((0, curated_parser_1.isCuratedMessage)(messageText)) {
                        const parsed = (0, curated_parser_1.parseCuratedMessage)(messageText, channel, (channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.reliability) || 0.85);
                        if (parsed.metadata) {
                            curatedMetadata = parsed.metadata;
                            processedText = parsed.cleanContent;
                            curatedHeadline = parsed.headline;
                            curated++;
                            firebase_functions_1.logger.info(`[MTProto] Curated message in ${channel}/${msg.id}: ` +
                                `origin=${curatedMetadata.originSource}, ` +
                                `region=${curatedMetadata.originRegion}, ` +
                                `reliability=${curatedMetadata.combinedReliability.toFixed(2)}`);
                        }
                    }
                    // =====================================================
                    const contentHash = crypto.createHash('sha256').update(processedText).digest('hex').slice(0, 16);
                    // Effective values (curated overrides channel defaults)
                    const effectiveReliability = curatedMetadata
                        ? curatedMetadata.combinedReliability
                        : ((channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.reliability) || 0.8);
                    const effectiveTier = curatedMetadata
                        ? (curatedMetadata.originSourceReliability >= 0.90 ? 1 : 2)
                        : ((sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier) || (snapshot.tier || 2));
                    let effectiveRegions = curatedMetadata
                        ? [curatedMetadata.originRegion]
                        : detectRegions(processedText);
                    // Add detected regions from text as secondary
                    if (curatedMetadata) {
                        const textRegions = detectRegions(processedText).filter(r => r !== (curatedMetadata === null || curatedMetadata === void 0 ? void 0 : curatedMetadata.originRegion));
                        effectiveRegions = [...effectiveRegions, ...textRegions];
                    }
                    if (effectiveRegions.length === 0) {
                        effectiveRegions = [(channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.region) || 'global'];
                    }
                    const effectiveTitle = curatedHeadline || processedText.slice(0, 120);
                    const article = {
                        id: `mtproto-${channel}-${msg.id}`,
                        url: `https://t.me/${channel}/${msg.id}`,
                        canonicalUrl: curatedMetadata
                            ? `https://t.me/${channel}/${msg.id}#via-${curatedMetadata.originSource.toLowerCase().replace(/\s+/g, '-')}`
                            : `https://t.me/${channel}/${msg.id}`,
                        // Source attribution - show origin for curated
                        source: curatedMetadata
                            ? `${curatedMetadata.originSource} (via ${(channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.name) || channel})`
                            : `Telegram: ${(channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.name) || channel}`,
                        sourceDomain: curatedMetadata
                            ? `curated:${curatedMetadata.originSource.toLowerCase().replace(/\s+/g, '-')}`
                            : `t.me/${channel}`,
                        sourceType: 'telegram',
                        reliability: effectiveReliability,
                        reliabilityTier: effectiveTier === 1 ? 'tier1' : effectiveTier === 2 ? 'tier2' : 'tier3',
                        assessmentRole: curatedMetadata
                            ? (curatedMetadata.originSourceReliability >= 0.90 ? 'primary_reporting' : 'confirmation_only')
                            : (effectiveTier === 1 ? 'primary_reporting' : 'confirmation_only'),
                        title: effectiveTitle,
                        fullText: processedText,
                        rawHtml: '', // MTProto doesn't have HTML
                        wordCount: processedText.split(/\s+/).filter(w => w.length > 0).length,
                        media: msg.hasMedia ? { type: 'photo' } : undefined,
                        // 📰 CURATED METADATA
                        _curatedMetadata: curatedMetadata,
                        _sourceMetadata: sourceConfig ? {
                            tier: sourceConfig.tier,
                            bias: sourceConfig.bias,
                            weight: sourceConfig.weight,
                            bypassQuarantine: sourceConfig.bypassQuarantine || curatedMetadata !== undefined
                        } : channelConfig ? {
                            tier: effectiveTier,
                            bias: channelConfig.bias || 'unknown',
                            weight: channelConfig.reliability || 0.8,
                            bypassQuarantine: curatedMetadata !== undefined
                        } : undefined,
                        regions: effectiveRegions,
                        extractionStatus: 'ok',
                        language: curatedMetadata ? 'en' : 'ru',
                        publishedAt: msg.date,
                        fetchedAt: Date.now(),
                        audit: {
                            extractionMethod: curatedMetadata ? 'mtproto-curated' : 'mtproto',
                            selectorsUsed: [], // MTProto doesn't use selectors
                            contentHash,
                            fetchDurationMs: 0,
                            fingerprint: crypto.createHash('sha256').update(effectiveTitle + processedText.slice(0, 400)).digest('hex').slice(0, 16)
                        }
                    };
                    // Log cleanliness issues (no quarantine for MTProto, just visibility)
                    const cleanliness = checkContentCleanliness(article.fullText, article.source);
                    if (!cleanliness.clean) {
                        firebase_functions_1.logger.warn(`[MTProto] Cleanliness issues for ${channel}/${msg.id}:`, {
                            ratio: cleanliness.ratio,
                            script: cleanliness.script,
                            issues: cleanliness.issues
                        });
                    }
                    await storeArticle(article);
                    ingested++;
                }
                catch (error) {
                    firebase_functions_1.logger.error(`[MTProto] Error ingesting ${channel}/${msg.id}: ${error.message}`);
                    errors++;
                }
            }
            // Mark snapshot as ingested
            await db.ref(`mtproto_snapshots/telegram/${channel}/${reqId}/ingestedAt`).set(Date.now());
            await db.ref(`mtproto_snapshots/telegram/${channel}/${reqId}/ingestedCount`).set(ingested);
        }
    }
    firebase_functions_1.logger.info(`[MTProto] Ingestion complete: ${ingested} articles (${curated} curated), ${errors} errors, ${expired} expired requests`);
    // Record usage for proof-of-non-use auditing
    await recordMtprotoUsage(ingested, curated);
    return { ingested, errors, expired, curated };
}
// ============================================================
// CONTENT EXTRACTION
// ============================================================
function generateContentHash(text) {
    return crypto.createHash('sha256').update(text.trim().toLowerCase()).digest('hex').substring(0, 16);
}
function canonicalizeUrl(url) {
    try {
        const parsed = new URL(url);
        // Remove tracking parameters
        ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'fbclid', 'gclid', 'mc_cid', 'mc_eid'].forEach(p => {
            parsed.searchParams.delete(p);
        });
        // Remove hash/fragment
        parsed.hash = '';
        // Remove www, m., amp. prefixes
        parsed.hostname = parsed.hostname.replace(/^(www\.|m\.|amp\.)/, '');
        // Remove trailing slash
        parsed.pathname = parsed.pathname.replace(/\/$/, '');
        return parsed.toString();
    }
    catch (_a) {
        return url;
    }
}
async function fetchWithRetry(url, retries = 2) {
    const axios = (0, utils_1.getAxios)();
    const startTime = Date.now();
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const response = await axios.get(url, {
                timeout: 30000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.5',
                },
                maxRedirects: 5
            });
            return {
                html: response.data,
                durationMs: Date.now() - startTime
            };
        }
        catch (error) {
            firebase_functions_1.logger.warn(`[Fetch] Attempt ${attempt + 1} failed for ${url}: ${error.message}`);
            if (attempt < retries) {
                await (0, utils_1.sleep)(1000 * (attempt + 1));
            }
        }
    }
    return null;
}
/**
 * Extract full article content - NEVER TRUNCATES
 */
async function extractArticle(url, config) {
    const fetchResult = await fetchWithRetry(url);
    if (!fetchResult) {
        firebase_functions_1.logger.error(`[Extract] Failed to fetch: ${url}`);
        return null;
    }
    const { html, durationMs } = fetchResult;
    const cheerio = (0, utils_1.getCheerio)();
    const $ = cheerio.load(html);
    // Remove unwanted elements
    config.removeSelectors.forEach(sel => $(sel).remove());
    // Extract title
    let title = '';
    for (const selector of config.selectors.title) {
        const found = $(selector).first().text().trim();
        if (found) {
            title = found;
            break;
        }
    }
    if (!title) {
        firebase_functions_1.logger.warn(`[Extract] No title found: ${url}`);
        return null;
    }
    // Extract content - FIRST SUCCESSFUL SELECTOR WINS
    const paragraphs = [];
    const selectorsUsed = [];
    for (const selector of config.selectors.content) {
        const temp = [];
        $(selector).each((_, el) => {
            const text = $(el).text().trim();
            // Include any paragraph with meaningful content
            if (text && text.length > 20) {
                // Avoid exact duplicates
                if (!temp.includes(text)) {
                    temp.push(text);
                }
            }
        });
        if (temp.length > 0) {
            paragraphs.push(...temp);
            selectorsUsed.push(selector);
            break; // CRITICAL: Stop after first successful selector
        }
    }
    // Calculate word count from primary selectors
    const primaryWordCount = paragraphs.join(' ').split(/\s+/).length;
    // Fallback: ONLY if primary selectors found very little (< 100 words)
    // AND we don't already have decent content (< 300 words)
    if (primaryWordCount < 100) {
        firebase_functions_1.logger.info(`[Extract] Primary selectors found only ${primaryWordCount} words, trying fallback for ${url}`);
        const fallbackSelectors = ['.field-name-body', '.body-content', '.entry-content', '.article-body', 'article', 'main'];
        for (const selector of fallbackSelectors) {
            const el = $(selector).first(); // Only first match to avoid duplicates
            if (el.length) {
                const text = el.text().trim();
                const words = text.split(/\s+/).length;
                // Gate: only use fallback if reasonable size (not entire page)
                if (words > 150 && words < 5000) {
                    text.split(/\n\n+/).forEach(p => {
                        const trimmed = p.trim();
                        if (trimmed.length > 30 && !paragraphs.includes(trimmed)) {
                            paragraphs.push(trimmed);
                        }
                    });
                    selectorsUsed.push(`${selector} (fallback)`);
                    break; // Stop after first successful fallback too
                }
            }
        }
    }
    // Join ALL paragraphs - NO TRUNCATION
    const fullText = paragraphs.join('\n\n');
    const wordCount = fullText.split(/\s+/).filter(w => w.length > 0).length;
    // Minimum quality gate
    if (wordCount < 50) {
        firebase_functions_1.logger.warn(`[Extract] Too short (${wordCount} words): ${url}`);
        return null;
    }
    // Extract date
    let publishedAt = null;
    for (const selector of config.selectors.date) {
        const el = $(selector).first();
        if (el.length) {
            const datetime = el.attr('datetime') || el.text().trim();
            if (datetime) {
                const parsed = Date.parse(datetime);
                if (!isNaN(parsed)) {
                    publishedAt = parsed;
                    break;
                }
            }
        }
    }
    // Detect regions from content
    const regions = detectRegions(title + ' ' + fullText);
    // Generate article ID and hashes
    const contentHash = generateContentHash(fullText);
    const fingerprint = generateContentHash(title + ' ' + fullText.substring(0, 400)); // For dedup
    const articleId = `${config.domain.replace(/\./g, '-')}-${Date.now()}-${contentHash.substring(0, 6)}`;
    // Determine extraction status
    let extractionStatus = 'ok';
    if (wordCount < 100)
        extractionStatus = 'too_short';
    else if (selectorsUsed.some(s => s.includes('fallback')))
        extractionStatus = 'partial';
    return {
        id: articleId,
        url,
        canonicalUrl: canonicalizeUrl(url),
        source: config.name,
        sourceDomain: config.domain,
        sourceType: config.sourceType,
        reliability: config.reliability,
        reliabilityTier: config.reliabilityTier,
        assessmentRole: config.assessmentRole, // 🔒 For narrative filtering
        title,
        fullText, // COMPLETE - NEVER TRUNCATED
        rawHtml: html, // Stored for audit
        wordCount,
        regions,
        extractionStatus,
        language: 'en', // TODO: detect language
        publishedAt,
        fetchedAt: Date.now(),
        audit: {
            extractionMethod: selectorsUsed.length > 0 ? 'selectors' : 'fallback',
            selectorsUsed,
            contentHash,
            fetchDurationMs: durationMs,
            fingerprint
        }
    };
}
/**
 * Extract Telegram message - FULL MESSAGE WITH MEDIA SUPPORT
 * NOW USES: New TELEGRAM_SOURCES with tier, bias, and weight info
 */
async function extractTelegramChannel(username) {
    const axios = (0, utils_1.getAxios)();
    const channelConfig = exports.TELEGRAM_CHANNELS[username];
    // Also get extended config from TELEGRAM_SOURCES
    const sourceConfig = (0, telegram_sources_1.getTelegramSourceConfig)(username);
    if (!channelConfig) {
        firebase_functions_1.logger.warn(`[Telegram] Unknown channel: ${username}`);
        return [];
    }
    try {
        const url = `https://t.me/s/${username}`;
        const response = await axios.get(url, {
            timeout: 15000,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        const html = response.data;
        const articles = [];
        // Parse messages from HTML - more permissive regex to catch all message types
        const messageMatches = html.match(/<div class="tgme_widget_message[^"]*"[^>]*data-post="[^"]+"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi) || [];
        for (const msgHtml of messageMatches.slice(0, 20)) {
            const idMatch = msgHtml.match(/data-post="[^/]+\/(\d+)"/i);
            const dateMatch = msgHtml.match(/datetime="([^"]+)"/i);
            if (!idMatch)
                continue;
            const messageId = idMatch[1];
            const publishedAt = dateMatch ? new Date(dateMatch[1]).getTime() : Date.now();
            // Extract text content (may be empty for video-only posts)
            const textMatch = msgHtml.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
            let fullText = '';
            if (textMatch) {
                fullText = textMatch[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            }
            // =====================================================
            // 📰 CURATED MESSAGE DETECTION & PARSING
            // =====================================================
            let curatedMetadata;
            let processedText = fullText;
            let curatedHeadline = '';
            if ((0, curated_parser_1.isCuratedMessage)(fullText)) {
                const parsed = (0, curated_parser_1.parseCuratedMessage)(fullText, username, channelConfig.reliability);
                if (parsed.metadata) {
                    curatedMetadata = parsed.metadata;
                    processedText = parsed.cleanContent;
                    curatedHeadline = parsed.headline;
                    firebase_functions_1.logger.info(`[Telegram] Curated message detected in ${username}/${messageId}: ` +
                        `origin=${curatedMetadata.originSource}, ` +
                        `region=${curatedMetadata.originRegion}, ` +
                        `reliability=${curatedMetadata.combinedReliability.toFixed(2)}`);
                }
            }
            // =====================================================
            // 🎬 DETECT VIDEO
            let media;
            // Check for video
            const videoMatch = msgHtml.match(/class="tgme_widget_message_video_player[^"]*"/i);
            const videoThumbMatch = msgHtml.match(/background-image:url\('([^']+)'\)/i);
            const videoDurationMatch = msgHtml.match(/class="message_video_duration[^"]*"[^>]*>([^<]+)</i);
            if (videoMatch) {
                media = {
                    type: 'video',
                    thumbnailUrl: videoThumbMatch ? videoThumbMatch[1] : undefined,
                    duration: videoDurationMatch ? videoDurationMatch[1].trim() : undefined,
                    // Direct video URL requires authentication, so we store the post URL
                    url: `https://t.me/${username}/${messageId}`,
                };
                firebase_functions_1.logger.info(`[Telegram] Found video in ${username}/${messageId}, duration: ${media.duration || 'unknown'}`);
            }
            // Check for photo (if no video)
            if (!media) {
                const photoMatch = msgHtml.match(/class="tgme_widget_message_photo_wrap[^"]*"[^>]*style="[^"]*background-image:url\('([^']+)'\)/i);
                if (photoMatch) {
                    media = {
                        type: 'photo',
                        url: photoMatch[1],
                    };
                }
            }
            // Skip if no text AND no media
            if (processedText.length < 10 && !media)
                continue;
            // =====================================================
            // BUILD ARTICLE WITH CURATED OVERRIDES
            // =====================================================
            // Use curated headline if available
            const effectiveTitle = curatedHeadline || (processedText.length > 10
                ? processedText.substring(0, 100) + (processedText.length > 100 ? '...' : '')
                : (media === null || media === void 0 ? void 0 : media.type) === 'video'
                    ? `[Video${media.duration ? ` ${media.duration}` : ''}] from ${channelConfig.name}`
                    : `[Media] from ${channelConfig.name}`);
            // Use combined reliability for curated content
            const effectiveReliability = curatedMetadata
                ? curatedMetadata.combinedReliability
                : channelConfig.reliability;
            // Override region if curated
            let effectiveRegions = curatedMetadata
                ? [curatedMetadata.originRegion]
                : detectRegions(processedText);
            // Add detected regions from text as secondary
            if (curatedMetadata) {
                const textRegions = detectRegions(processedText).filter(r => r !== (curatedMetadata === null || curatedMetadata === void 0 ? void 0 : curatedMetadata.originRegion));
                effectiveRegions = [...effectiveRegions, ...textRegions];
            }
            if (effectiveRegions.length === 0 || effectiveRegions[0] === 'global') {
                effectiveRegions.unshift(channelConfig.region);
            }
            // Determine reliability tier
            const tier = (sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier) || (effectiveReliability >= 0.85 ? 1 : effectiveReliability >= 0.75 ? 2 : 3);
            const reliabilityTier = tier === 1 ? 'tier1' : tier === 2 ? 'tier2' : 'tier3';
            // Assessment role - curated tier-1 sources can be primary
            const assessmentRole = curatedMetadata
                ? (curatedMetadata.originSourceReliability >= 0.90 ? 'primary_reporting' : 'confirmation_only')
                : (tier === 1 ? 'primary_reporting' : 'confirmation_only');
            const contentHash = generateContentHash(processedText || `media-${messageId}`);
            articles.push({
                id: `telegram-${username}-${messageId}`,
                url: `https://t.me/${username}/${messageId}`,
                canonicalUrl: curatedMetadata
                    ? `https://t.me/${username}/${messageId}#via-${curatedMetadata.originSource.toLowerCase().replace(/\s+/g, '-')}`
                    : `https://t.me/${username}/${messageId}`,
                // Source attribution - show origin for curated
                source: curatedMetadata
                    ? `${curatedMetadata.originSource} (via ${channelConfig.name})`
                    : `Telegram: ${channelConfig.name}`,
                sourceDomain: curatedMetadata
                    ? `curated:${curatedMetadata.originSource.toLowerCase().replace(/\s+/g, '-')}`
                    : `t.me/${username}`,
                sourceType: 'telegram',
                reliability: effectiveReliability,
                reliabilityTier,
                assessmentRole,
                title: effectiveTitle,
                fullText: processedText || `[${(media === null || media === void 0 ? void 0 : media.type) || 'media'}]`,
                rawHtml: msgHtml,
                wordCount: processedText.split(/\s+/).filter(w => w.length > 0).length,
                // 🎬 MEDIA - Store video/photo info
                media,
                regions: effectiveRegions,
                extractionStatus: 'ok',
                language: curatedMetadata ? 'en' : 'ru', // Curated content is typically English
                publishedAt,
                fetchedAt: Date.now(),
                // 📰 CURATED METADATA
                _curatedMetadata: curatedMetadata,
                // 📊 NEW: Source metadata for bias/corroboration tracking
                _sourceMetadata: sourceConfig ? {
                    tier: sourceConfig.tier,
                    bias: sourceConfig.bias,
                    weight: sourceConfig.weight,
                    bypassQuarantine: sourceConfig.bypassQuarantine
                } : undefined,
                audit: {
                    extractionMethod: curatedMetadata ? 'telegram-curated' : 'telegram-web',
                    selectorsUsed: media ? ['tgme_widget_message_text', `tgme_widget_message_${media.type}`] : ['tgme_widget_message_text'],
                    contentHash,
                    fetchDurationMs: 0,
                    fingerprint: generateContentHash(effectiveTitle + (processedText || '').substring(0, 400))
                }
            });
        }
        firebase_functions_1.logger.info(`[Telegram] Extracted ${articles.length} messages from ${username} (${articles.filter(a => a.media).length} with media, ${articles.filter(a => a._curatedMetadata).length} curated)`);
        // NOTE: Web scraping is now SECONDARY only.
        // MTProto is the primary ingestion path (handled by scheduledTelegramIngestion).
        // No fallback triggers needed here.
        return articles;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Telegram] Failed to fetch ${username}: ${error.message}`);
        // NOTE: Web scraping is now SECONDARY only.
        // MTProto is the primary ingestion path.
        return [];
    }
}
async function fetchRSSFeed(rssUrl) {
    var _a, _b, _c;
    const axios = (0, utils_1.getAxios)();
    const items = [];
    try {
        const response = await axios.get(rssUrl, {
            timeout: 15000,
            headers: {
                'Accept': 'application/rss+xml, application/xml, text/xml',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.5'
            }
        });
        const xml = response.data;
        // Parse RSS items
        const itemMatches = xml.match(/<item[^>]*>[\s\S]*?<\/item>/gi) || [];
        for (const itemXml of itemMatches.slice(0, 30)) {
            const title = ((_a = (itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1]) === null || _a === void 0 ? void 0 : _a.trim()) || '';
            const link = ((_b = (itemXml.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i) || [])[1]) === null || _b === void 0 ? void 0 : _b.trim()) || '';
            const pubDate = ((_c = (itemXml.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1]) === null || _c === void 0 ? void 0 : _c.trim()) || '';
            if (title && link) {
                items.push({ title, link, pubDate });
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[RSS] Failed to fetch ${rssUrl}: ${error.message}`);
    }
    return items;
}
// ============================================================
// STORAGE - GUARDRAIL: Multi-level deduplication
// ============================================================
/**
 * Check for duplicates using URL + hash + fingerprint
 * Per ChatGPT review: some sources republish with tiny changes
 */
async function checkDuplicate(article) {
    const db = (0, utils_1.getDb)();
    // Level 1: Canonical URL (primary)
    const urlKey = article.canonicalUrl.replace(/[.#$\/\[\]]/g, '_');
    const urlSnap = await db.ref(`dedup/urls/${urlKey}`).once('value');
    if (urlSnap.exists()) {
        return { isDuplicate: true, reason: 'canonical_url' };
    }
    // Level 2: Content hash (secondary)
    const hashSnap = await db.ref(`content_hashes/${article.audit.contentHash}`).once('value');
    if (hashSnap.exists()) {
        return { isDuplicate: true, reason: 'content_hash' };
    }
    // Level 3: Fingerprint - title + first 400 chars (tertiary)
    if (article.audit.fingerprint) {
        const fpSnap = await db.ref(`dedup/fingerprints/${article.audit.fingerprint}`).once('value');
        if (fpSnap.exists()) {
            return { isDuplicate: true, reason: 'fingerprint' };
        }
    }
    return { isDuplicate: false };
}
/**
 * Store article with full deduplication, cleanliness validation, and quarantine
 * NOW USES: Unicode-aware content validation + Telegram source bypass
 */
async function storeArticle(article) {
    const db = (0, utils_1.getDb)();
    // ============================================================
    // GUARDRAIL 1: Unicode-aware content validation with Telegram bypass
    // ============================================================
    // Use new shouldQuarantineContent from content-validation.ts
    const { quarantine, reason: quarantineReason, summary } = (0, content_validation_1.shouldQuarantineContent)(article.fullText, article.source, {
        hasMedia: !!article.media,
        isTelegram: article.sourceType === 'telegram'
    });
    // Also run legacy cleanliness check for backward compatibility
    const cleanliness = checkContentCleanliness(article.fullText, article.source);
    // QUARANTINE DECISION
    if (quarantine) {
        article.extractionStatus = 'quarantined';
        article.quarantineReason = quarantineReason;
        await recordQuarantine(article.sourceDomain, quarantineReason);
        firebase_functions_1.logger.warn(`[Store] QUARANTINED ${article.url}: ${quarantineReason}`, {
            script: summary === null || summary === void 0 ? void 0 : summary.script,
            letterRatio: summary === null || summary === void 0 ? void 0 : summary.letterRatio,
            threshold: summary === null || summary === void 0 ? void 0 : summary.threshold,
            bypassQuarantine: summary === null || summary === void 0 ? void 0 : summary.bypassQuarantine,
            sourceConfig: (summary === null || summary === void 0 ? void 0 : summary.sourceConfig) ? {
                tier: summary.sourceConfig.tier,
                bias: summary.sourceConfig.bias
            } : null
        });
    }
    else if (!cleanliness.clean && article.extractionStatus === 'ok') {
        // Not bad enough to quarantine, but flag as partial
        firebase_functions_1.logger.warn(`[Store] Content cleanliness issues for ${article.url}: ${cleanliness.issues.join(', ')}`);
        article.extractionStatus = 'partial';
    }
    // GUARDRAIL 2: Multi-level duplicate check
    const dupCheck = await checkDuplicate(article);
    if (dupCheck.isDuplicate) {
        firebase_functions_1.logger.debug(`[Store] Duplicate skipped (${dupCheck.reason}): ${article.url}`);
        return { stored: false, reason: `duplicate_${dupCheck.reason}` };
    }
    // Store article (including quarantined ones for audit trail)
    await db.ref(`articles/${article.id}`).set(Object.assign(Object.assign({}, article), { 
        // Compress rawHtml for storage
        rawHtml: article.rawHtml.length > 100000 ? article.rawHtml.substring(0, 100000) + '...[truncated for storage]' : article.rawHtml, 
        // Add cleanliness metadata (enhanced with script detection)
        _cleanliness: {
            ratio: cleanliness.ratio,
            script: cleanliness.script,
            issues: cleanliness.issues,
            quarantineReasons: quarantine ? [quarantineReason] : undefined,
            validationSummary: summary
        } }));
    // Store all dedup keys
    const dedupData = {
        articleId: article.id,
        url: article.url,
        storedAt: Date.now()
    };
    // URL key
    const urlKey = article.canonicalUrl.replace(/[.#$\/\[\]]/g, '_');
    await db.ref(`dedup/urls/${urlKey}`).set(dedupData);
    // Content hash
    await db.ref(`content_hashes/${article.audit.contentHash}`).set(dedupData);
    // Fingerprint
    if (article.audit.fingerprint) {
        await db.ref(`dedup/fingerprints/${article.audit.fingerprint}`).set(dedupData);
    }
    // Index by region for fast queries (include quarantined for tracking, but they'll be filtered in assessment)
    for (const region of article.regions) {
        await db.ref(`articles_by_region/${region}/${article.id}`).set({
            title: article.title,
            source: article.source,
            sourceType: article.sourceType,
            reliability: article.reliability,
            reliabilityTier: article.reliabilityTier,
            wordCount: article.wordCount,
            extractionStatus: article.extractionStatus,
            publishedAt: article.publishedAt,
            fetchedAt: article.fetchedAt
        });
    }
    const statusEmoji = article.extractionStatus === 'quarantined' ? '⚠️' : '✓';
    firebase_functions_1.logger.info(`[Store] ${statusEmoji} Saved: ${article.source} - "${article.title.substring(0, 50)}..." (${article.wordCount} words, ${article.extractionStatus})`);
    return { stored: true, quarantined: article.extractionStatus === 'quarantined' };
}
async function logIngestionRun(run) {
    const db = (0, utils_1.getDb)();
    await db.ref(`ingestion_runs/${run.id}`).set(run);
    await db.ref(`ingestion_runs/latest/${run.source}`).set(run);
}
// ============================================================
// MAIN INGESTION FUNCTIONS
// ============================================================
/**
 * Ingest from RSS-based source (Reuters, AP, BBC, etc)
 * Includes circuit breaker protection
 */
async function ingestFromRSS(sourceDomain, limit = 15) {
    const config = exports.SOURCE_REGISTRY[sourceDomain];
    if (!config || !config.rssUrl) {
        throw new Error(`No RSS config for ${sourceDomain}`);
    }
    // CIRCUIT BREAKER: Check if source is paused
    const pauseCheck = await isSourcePaused(sourceDomain);
    if (pauseCheck.paused) {
        firebase_functions_1.logger.warn(`[Ingest] SKIPPED ${config.name}: ${pauseCheck.reason}`);
        return {
            id: `${sourceDomain.replace(/\./g, '-')}-${Date.now()}-paused`,
            startedAt: Date.now(),
            completedAt: Date.now(),
            source: config.name,
            category: config.sourceType === 'wire' ? 'wire' : config.sourceType === 'analysis' ? 'analysis' : 'news',
            trigger: 'manual',
            stats: {
                articlesFoundTotal: 0,
                articlesPlanned: 0,
                articlesIngested: 0,
                articlesDuplicate: 0,
                articlesFailedExtraction: 0,
                totalWordsIngested: 0,
                coverageRatio: 0
            },
            articles: [],
            errors: [`Source paused until ${new Date(pauseCheck.resumesAt).toISOString()}: ${pauseCheck.reason}`]
        };
    }
    // Determine category from sourceType
    const category = config.sourceType === 'wire' ? 'wire' :
        config.sourceType === 'analysis' ? 'analysis' : 'news';
    // Enforce max articles per source
    const effectiveLimit = Math.min(limit, CIRCUIT_BREAKER_CONFIG.maxArticlesPerSourcePerRun);
    const sanitizedDomain = sourceDomain.replace(/\./g, '-');
    const runId = `${sanitizedDomain}-${Date.now()}`;
    const run = {
        id: runId,
        startedAt: Date.now(),
        source: config.name,
        category,
        trigger: 'manual',
        stats: {
            articlesFoundTotal: 0,
            articlesPlanned: 0,
            articlesIngested: 0,
            articlesDuplicate: 0,
            articlesFailedExtraction: 0,
            totalWordsIngested: 0,
            coverageRatio: 0
        },
        byRegion: {},
        articles: [],
        errors: []
    };
    firebase_functions_1.logger.info(`[Ingest] Starting RSS ingestion: ${config.name}`);
    let overallSuccess = false;
    try {
        const rssItems = await fetchRSSFeed(config.rssUrl);
        run.stats.articlesFoundTotal = rssItems.length;
        run.stats.articlesPlanned = Math.min(rssItems.length, effectiveLimit);
        // RSS feed fetched successfully
        overallSuccess = rssItems.length > 0;
        let processed = 0;
        for (const item of rssItems) {
            if (processed >= effectiveLimit)
                break;
            try {
                const article = await extractArticle(item.link, config);
                if (!article) {
                    run.stats.articlesFailedExtraction++;
                    run.articles.push({ url: item.link, status: 'failed', error: 'Extraction failed' });
                    continue;
                }
                const storeResult = await storeArticle(article);
                if (storeResult.stored) {
                    run.stats.articlesIngested++;
                    run.stats.totalWordsIngested += article.wordCount;
                    run.articles.push({ url: item.link, status: 'ingested', wordCount: article.wordCount });
                    // Track by region
                    for (const region of article.regions) {
                        run.byRegion[region] = (run.byRegion[region] || 0) + 1;
                    }
                }
                else {
                    run.stats.articlesDuplicate++;
                    run.articles.push({ url: item.link, status: 'duplicate', skipReason: storeResult.reason });
                }
                processed++;
                await (0, utils_1.sleep)(config.delayMs);
            }
            catch (error) {
                run.errors.push(`${item.link}: ${error.message}`);
                run.articles.push({ url: item.link, status: 'failed', error: error.message });
            }
        }
    }
    catch (error) {
        run.errors.push(`RSS fetch failed: ${error.message}`);
        overallSuccess = false;
    }
    // CIRCUIT BREAKER: Record success or failure
    if (overallSuccess && run.stats.articlesIngested > 0) {
        await recordSourceSuccess(sourceDomain);
    }
    else if (run.stats.articlesFoundTotal === 0) {
        // No items found = potential source issue
        await recordSourceFailure(sourceDomain, run.errors.join('; ') || 'No articles found');
    }
    // Calculate coverage ratio based on PLANNED, not total
    // (We don't want to fail because RSS has 100 items but we only intended to process 10)
    run.stats.coverageRatio = run.stats.articlesPlanned > 0
        ? run.stats.articlesIngested / run.stats.articlesPlanned
        : 0;
    run.completedAt = Date.now();
    await logIngestionRun(run);
    firebase_functions_1.logger.info(`[Ingest] Completed ${config.name}: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} planned (${run.stats.articlesFoundTotal} total on feed), ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
    return run;
}
/**
 * Ingest from list-based source (ISW, Critical Threats)
 * Includes circuit breaker protection
 */
async function ingestFromList(sourceDomain, limit = 10) {
    const config = exports.SOURCE_REGISTRY[sourceDomain];
    if (!config || !config.listUrl) {
        throw new Error(`No list config for ${sourceDomain}`);
    }
    // CIRCUIT BREAKER: Check if source is paused
    const pauseCheck = await isSourcePaused(sourceDomain);
    if (pauseCheck.paused) {
        firebase_functions_1.logger.warn(`[Ingest] SKIPPED ${config.name}: ${pauseCheck.reason}`);
        return {
            id: `${sourceDomain.replace(/\./g, '-')}-${Date.now()}-paused`,
            startedAt: Date.now(),
            completedAt: Date.now(),
            source: config.name,
            category: 'analysis',
            trigger: 'manual',
            stats: {
                articlesFoundTotal: 0,
                articlesPlanned: 0,
                articlesIngested: 0,
                articlesDuplicate: 0,
                articlesFailedExtraction: 0,
                totalWordsIngested: 0,
                coverageRatio: 0
            },
            articles: [],
            errors: [`Source paused until ${new Date(pauseCheck.resumesAt).toISOString()}: ${pauseCheck.reason}`]
        };
    }
    // Enforce max articles per source
    const effectiveLimit = Math.min(limit, CIRCUIT_BREAKER_CONFIG.maxArticlesPerSourcePerRun);
    const sanitizedDomain = sourceDomain.replace(/\./g, '-');
    const runId = `${sanitizedDomain}-${Date.now()}`;
    const run = {
        id: runId,
        startedAt: Date.now(),
        source: config.name,
        category: 'analysis', // List-based sources are typically analysis
        trigger: 'manual',
        stats: {
            articlesFoundTotal: 0,
            articlesPlanned: 0,
            articlesIngested: 0,
            articlesDuplicate: 0,
            articlesFailedExtraction: 0,
            totalWordsIngested: 0,
            coverageRatio: 0
        },
        byRegion: {},
        articles: [],
        errors: []
    };
    firebase_functions_1.logger.info(`[Ingest] Starting list ingestion: ${config.name}`);
    let overallSuccess = false;
    try {
        const fetchResult = await fetchWithRetry(config.listUrl);
        if (!fetchResult) {
            throw new Error(`Failed to fetch list page: ${config.listUrl}`);
        }
        firebase_functions_1.logger.info(`[Ingest] ${config.name}: Fetched list page (${fetchResult.html.length} chars, ${fetchResult.durationMs}ms)`);
        const cheerio = (0, utils_1.getCheerio)();
        const $ = cheerio.load(fetchResult.html);
        const links = [];
        $(config.listSelector).each((_, el) => {
            let href = $(el).attr('href');
            if (href) {
                if (!href.startsWith('http')) {
                    href = `${config.baseUrl || `https://${config.domain}`}${href}`;
                }
                if (!links.includes(href)) {
                    links.push(href);
                }
            }
        });
        firebase_functions_1.logger.info(`[Ingest] ${config.name}: Found ${links.length} links using selector "${config.listSelector}"`);
        if (links.length > 0) {
            firebase_functions_1.logger.info(`[Ingest] ${config.name}: First 3 links: ${links.slice(0, 3).join(', ')}`);
        }
        run.stats.articlesFoundTotal = links.length;
        run.stats.articlesPlanned = Math.min(links.length, effectiveLimit);
        // List page fetched and links found = success
        overallSuccess = links.length > 0;
        let processed = 0;
        for (const link of links.slice(0, effectiveLimit)) {
            try {
                const article = await extractArticle(link, config);
                if (!article) {
                    run.stats.articlesFailedExtraction++;
                    run.articles.push({ url: link, status: 'failed', error: 'Extraction failed' });
                    continue;
                }
                const storeResult = await storeArticle(article);
                if (storeResult.stored) {
                    run.stats.articlesIngested++;
                    run.stats.totalWordsIngested += article.wordCount;
                    run.articles.push({ url: link, status: 'ingested', wordCount: article.wordCount });
                    // Track by region
                    for (const region of article.regions) {
                        run.byRegion[region] = (run.byRegion[region] || 0) + 1;
                    }
                }
                else {
                    run.stats.articlesDuplicate++;
                    run.articles.push({ url: link, status: 'duplicate', skipReason: storeResult.reason });
                }
                processed++;
                await (0, utils_1.sleep)(config.delayMs);
            }
            catch (error) {
                run.errors.push(`${link}: ${error.message}`);
                run.articles.push({ url: link, status: 'failed', error: error.message });
            }
        }
    }
    catch (error) {
        run.errors.push(`List fetch failed: ${error.message}`);
        overallSuccess = false;
    }
    // CIRCUIT BREAKER: Record success or failure
    if (overallSuccess && run.stats.articlesIngested > 0) {
        await recordSourceSuccess(sourceDomain);
    }
    else if (run.stats.articlesFoundTotal === 0 || run.errors.length > 0) {
        // No links found or errors = potential source issue
        await recordSourceFailure(sourceDomain, run.errors.join('; ') || 'No articles found');
    }
    // Calculate coverage ratio based on PLANNED, not total
    // This avoids false-alarming when index page has 50 items but we only intended to process 5
    run.stats.coverageRatio = run.stats.articlesPlanned > 0
        ? run.stats.articlesIngested / run.stats.articlesPlanned
        : 0;
    // GUARDRAIL: Fail-closed if coverage is bad for analysis sources
    // Note: This now correctly checks against what we PLANNED to ingest
    if (run.stats.articlesPlanned > 0 && run.stats.coverageRatio < COVERAGE_THRESHOLD) {
        await alertIngestionFailure(run.category, 'low_coverage', {
            source: config.name,
            foundTotal: run.stats.articlesFoundTotal,
            planned: run.stats.articlesPlanned,
            ingested: run.stats.articlesIngested,
            coverageRatio: run.stats.coverageRatio,
            threshold: COVERAGE_THRESHOLD
        });
        firebase_functions_1.logger.warn(`[Ingest] LOW COVERAGE: ${config.name} only ${Math.round(run.stats.coverageRatio * 100)}% of planned (threshold: ${COVERAGE_THRESHOLD * 100}%)`);
    }
    run.completedAt = Date.now();
    await logIngestionRun(run);
    firebase_functions_1.logger.info(`[Ingest] Completed ${config.name}: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} planned (${run.stats.articlesFoundTotal} total on index), ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
    return run;
}
// ============================================================
// ⚠️ DEBUG / SECONDARY ONLY
// Production Telegram ingestion is MTProto-primary.
// This function uses web scraping and should NOT be used by schedulers.
// Retained for: manual testing, preview, fallback debugging.
// ============================================================
/**
 * Ingest from Telegram channels (WEB SCRAPING - SECONDARY)
 *
 * ⚠️ NOT FOR PRODUCTION USE
 * Production uses MTProto via scheduledTelegramIngestion + scheduledMtprotoIngestion
 *
 * This function is retained for:
 * - Manual testing
 * - Preview/thumbnail extraction
 * - Debugging
 */
async function ingestFromTelegram(channels) {
    const channelList = channels || Object.keys(exports.TELEGRAM_CHANNELS);
    const runId = `telegram-${Date.now()}`;
    const run = {
        id: runId,
        startedAt: Date.now(),
        source: 'Telegram',
        category: 'telegram',
        trigger: 'manual',
        stats: {
            articlesFoundTotal: 0,
            articlesPlanned: 0, // For Telegram, planned = found (we process all)
            articlesIngested: 0,
            articlesDuplicate: 0,
            articlesFailedExtraction: 0,
            totalWordsIngested: 0,
            coverageRatio: 0
        },
        byRegion: {},
        articles: [],
        errors: []
    };
    firebase_functions_1.logger.info(`[Ingest] Starting Telegram ingestion: ${channelList.length} channels`);
    for (const username of channelList) {
        try {
            const messages = await extractTelegramChannel(username);
            run.stats.articlesFoundTotal += messages.length;
            run.stats.articlesPlanned += messages.length; // Telegram: we process all found
            for (const article of messages) {
                const storeResult = await storeArticle(article);
                if (storeResult.stored) {
                    run.stats.articlesIngested++;
                    run.stats.totalWordsIngested += article.wordCount;
                    run.articles.push({ url: article.url, status: 'ingested', wordCount: article.wordCount });
                    // Track by region
                    for (const region of article.regions) {
                        run.byRegion[region] = (run.byRegion[region] || 0) + 1;
                    }
                }
                else {
                    run.stats.articlesDuplicate++;
                    run.articles.push({ url: article.url, status: 'duplicate', skipReason: storeResult.reason });
                }
            }
            await (0, utils_1.sleep)(2000);
        }
        catch (error) {
            run.errors.push(`${username}: ${error.message}`);
        }
    }
    // Calculate coverage ratio
    run.stats.coverageRatio = run.stats.articlesPlanned > 0
        ? run.stats.articlesIngested / run.stats.articlesPlanned
        : 0;
    run.completedAt = Date.now();
    await logIngestionRun(run);
    firebase_functions_1.logger.info(`[Ingest] Completed Telegram: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} messages, ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
    return run;
}
// ============================================================
// HTTP ENDPOINTS
// ============================================================
/**
 * Manual trigger for any source
 */
exports.ingest = (0, https_1.onRequest)({ cors: true, memory: '1GiB', timeoutSeconds: 540 }, async (req, res) => {
    var _a, _b, _c;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const source = req.query.source || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.source);
    const limit = parseInt(req.query.limit) || 10;
    if (!source) {
        res.status(400).json({
            error: 'Missing source parameter',
            availableSources: {
                rss: Object.entries(exports.SOURCE_REGISTRY).filter(([_, c]) => c.rssUrl).map(([d]) => d),
                list: Object.entries(exports.SOURCE_REGISTRY).filter(([_, c]) => c.listUrl).map(([d]) => d),
                telegram: Object.keys(exports.TELEGRAM_CHANNELS)
            }
        });
        return;
    }
    try {
        let run;
        if (source === 'telegram' || exports.TELEGRAM_CHANNELS[source]) {
            run = await ingestFromTelegram(source === 'telegram' ? undefined : [source]);
        }
        else if ((_b = exports.SOURCE_REGISTRY[source]) === null || _b === void 0 ? void 0 : _b.rssUrl) {
            run = await ingestFromRSS(source, limit);
        }
        else if ((_c = exports.SOURCE_REGISTRY[source]) === null || _c === void 0 ? void 0 : _c.listUrl) {
            run = await ingestFromList(source, limit);
        }
        else {
            res.status(400).json({ error: `Unknown source: ${source}` });
            return;
        }
        res.json({
            success: true,
            run: {
                id: run.id,
                source: run.source,
                duration: `${((run.completedAt || Date.now()) - run.startedAt) / 1000}s`,
                stats: run.stats,
                errors: run.errors.length > 0 ? run.errors : undefined
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Ingest] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Test extraction without storing
 */
exports.testExtract = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 60 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const url = req.query.url;
    if (!url) {
        res.status(400).json({ error: 'Missing url parameter' });
        return;
    }
    try {
        // Find matching source config
        const domain = new URL(url).hostname.replace(/^www\./, '');
        const config = exports.SOURCE_REGISTRY[domain] || exports.SOURCE_REGISTRY[domain.split('.').slice(-2).join('.')];
        if (!config) {
            res.status(400).json({
                error: `Unknown source domain: ${domain}`,
                availableSources: Object.keys(exports.SOURCE_REGISTRY)
            });
            return;
        }
        const article = await extractArticle(url, config);
        if (!article) {
            res.status(422).json({ error: 'Extraction failed - could not extract content' });
            return;
        }
        res.json({
            success: true,
            article: {
                source: article.source,
                title: article.title,
                wordCount: article.wordCount,
                regions: article.regions,
                reliability: article.reliability,
                reliabilityTier: article.reliabilityTier,
                publishedAt: article.publishedAt,
                audit: article.audit,
                // Show full text preview (first 2000 chars) + indicator of total length
                fullTextPreview: article.fullText.substring(0, 2000),
                fullTextTotalChars: article.fullText.length,
                fullTextTotalWords: article.wordCount
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get ingestion status and history
 */
exports.ingestionStatus = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    try {
        // Get latest runs by source
        const latestSnap = await db.ref('ingestion_runs/latest').once('value');
        const latest = latestSnap.val() || {};
        // Get article counts by region
        const regionCounts = {};
        for (const region of Object.keys(REGION_KEYWORDS)) {
            const countSnap = await db.ref(`articles_by_region/${region}`).once('value');
            regionCounts[region] = countSnap.numChildren();
        }
        // Get total article count
        const totalSnap = await db.ref('articles').once('value');
        const totalCount = totalSnap.numChildren();
        res.json({
            totalArticles: totalCount,
            articlesByRegion: regionCounts,
            latestIngestionRuns: Object.entries(latest).map(([source, run]) => {
                var _a, _b;
                return ({
                    source,
                    completedAt: run.completedAt,
                    articlesIngested: (_a = run.stats) === null || _a === void 0 ? void 0 : _a.articlesIngested,
                    totalWords: (_b = run.stats) === null || _b === void 0 ? void 0 : _b.totalWordsIngested
                });
            }),
            sources: {
                rss: Object.entries(exports.SOURCE_REGISTRY).filter(([_, c]) => c.rssUrl).map(([d, c]) => ({ domain: d, name: c.name })),
                list: Object.entries(exports.SOURCE_REGISTRY).filter(([_, c]) => c.listUrl).map(([d, c]) => ({ domain: d, name: c.name })),
                telegram: Object.entries(exports.TELEGRAM_CHANNELS).map(([u, c]) => ({ username: u, name: c.name }))
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Global health summary - single glance system status
 */
exports.systemHealth = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    try {
        const now = Date.now();
        const categories = ['wire', 'news', 'analysis', 'telegram'];
        const failingCategories = [];
        const categoryStatus = {};
        // Check each category
        for (const category of categories) {
            const snap = await db.ref(`system/ingestion/lastRunByCategory/${category}`).once('value');
            const data = snap.val();
            if (!data) {
                failingCategories.push(category);
                categoryStatus[category] = { status: 'never_run', stale: true };
                continue;
            }
            const isStale = (now - data.timestamp) > (data.staleAfterMs || 28 * 60 * 60 * 1000);
            const isFailed = data.status === 'failed' || data.status === 'low_coverage';
            categoryStatus[category] = {
                status: data.status,
                lastRun: data.timestamp,
                ageHours: Math.round((now - data.timestamp) / (1000 * 60 * 60) * 10) / 10,
                stale: isStale,
                articlesIngested: data.articlesIngested
            };
            if (isStale || isFailed) {
                failingCategories.push(category);
            }
        }
        // Check tier1 presence in last 24h
        // Use category heartbeats (wire + analysis) since they contain tier1 sources
        // This is more reliable than looking up by source name which has key format issues
        let tier1Present = false;
        const wireStatus = categoryStatus['wire'];
        const analysisStatus = categoryStatus['analysis'];
        // Wire services (Reuters, AP) are tier1
        if (wireStatus &&
            wireStatus.status === 'success' &&
            !wireStatus.stale &&
            wireStatus.articlesIngested > 0) {
            tier1Present = true;
        }
        // Analysis sources (ISW) are tier1
        if (analysisStatus &&
            analysisStatus.status === 'success' &&
            !analysisStatus.stale &&
            analysisStatus.articlesIngested > 0) {
            tier1Present = true;
        }
        if (!tier1Present) {
            failingCategories.push('tier1_missing');
        }
        // Get last assessment time
        const assessmentSnap = await db.ref('assessmentHistory').limitToLast(1).once('value');
        const lastAssessment = assessmentSnap.val();
        let lastAssessmentTime = null;
        if (lastAssessment) {
            const firstRegion = Object.values(lastAssessment)[0];
            if (firstRegion) {
                const firstMarket = Object.values(firstRegion)[0];
                if (firstMarket) {
                    const assessments = Object.values(firstMarket);
                    if (assessments.length > 0) {
                        lastAssessmentTime = ((_a = assessments[assessments.length - 1]) === null || _a === void 0 ? void 0 : _a.timestamp) || null;
                    }
                }
            }
        }
        // Overall health
        const healthy = failingCategories.length === 0;
        // Write summary for Pi - Firebase doesn't accept null, so omit if not present
        const summary = {
            healthy,
            timestamp: now,
            failingCategories,
            categoryStatus,
            tier1Present
        };
        // Only add lastAssessmentTime if it exists
        if (lastAssessmentTime) {
            summary.lastAssessmentTime = lastAssessmentTime;
        }
        await db.ref('system/ingestion/healthSummary/latest').set(summary);
        res.json(summary);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Source health status - shows circuit breaker state for all sources
 */
exports.sourceHealthStatus = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a, _b, _c;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];
    try {
        // Get all source health states
        const healthSnap = await db.ref('source_health').once('value');
        const healthData = healthSnap.val() || {};
        const sources = {};
        // Check each registered source
        for (const [domain, config] of Object.entries(exports.SOURCE_REGISTRY)) {
            const domainKey = domain.replace(/\./g, '_');
            const health = ((_a = healthData[domainKey]) === null || _a === void 0 ? void 0 : _a.state) || {};
            const dailyStats = ((_c = (_b = healthData[domainKey]) === null || _b === void 0 ? void 0 : _b.daily) === null || _c === void 0 ? void 0 : _c[today]) || {};
            const isPaused = health.pausedUntil && health.pausedUntil > now;
            sources[domain] = {
                name: config.name,
                tier: config.reliabilityTier,
                type: config.sourceType,
                status: isPaused ? 'paused' : health.consecutiveFailures > 0 ? 'degraded' : 'healthy',
                consecutiveFailures: health.consecutiveFailures || 0,
                pausedUntil: isPaused ? new Date(health.pausedUntil).toISOString() : null,
                lastSuccess: health.lastSuccess ? new Date(health.lastSuccess).toISOString() : null,
                lastError: health.lastError || null,
                lastErrorTime: health.lastErrorTime ? new Date(health.lastErrorTime).toISOString() : null,
                today: {
                    successes: dailyStats.successes || 0,
                    failures: dailyStats.failures || 0,
                    quarantined: dailyStats.quarantined || 0,
                }
            };
        }
        // Calculate summary
        const pausedSources = Object.values(sources).filter((s) => s.status === 'paused');
        const degradedSources = Object.values(sources).filter((s) => s.status === 'degraded');
        res.json({
            timestamp: now,
            summary: {
                totalSources: Object.keys(sources).length,
                healthy: Object.values(sources).filter((s) => s.status === 'healthy').length,
                degraded: degradedSources.length,
                paused: pausedSources.length,
            },
            pausedSources: pausedSources.map((s) => ({
                name: s.name,
                pausedUntil: s.pausedUntil,
                reason: s.lastError
            })),
            sources
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Scheduled health check - runs after all ingestion completes (8 AM UTC)
 */
exports.scheduledHealthCheck = (0, scheduler_1.onSchedule)({ schedule: '0 8 * * *', timeZone: 'UTC', memory: '256MiB', timeoutSeconds: 60 }, async () => {
    firebase_functions_1.logger.info('[HealthCheck] Running daily health check...');
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const categories = ['wire', 'news', 'analysis', 'telegram'];
    const failingCategories = [];
    // Check each category
    for (const category of categories) {
        const snap = await db.ref(`system/ingestion/lastRunByCategory/${category}`).once('value');
        const data = snap.val();
        if (!data) {
            failingCategories.push(category);
            continue;
        }
        const isStale = (now - data.timestamp) > (data.staleAfterMs || 28 * 60 * 60 * 1000);
        const isFailed = data.status === 'failed' || data.status === 'low_coverage';
        if (isStale || isFailed) {
            failingCategories.push(category);
        }
    }
    // Check tier1 presence - use category heartbeats
    let tier1Present = false;
    const wireSnap = await db.ref('system/ingestion/lastRunByCategory/wire').once('value');
    const analysisSnap = await db.ref('system/ingestion/lastRunByCategory/analysis').once('value');
    const wireData = wireSnap.val();
    const analysisData = analysisSnap.val();
    // Wire (Reuters, AP) or Analysis (ISW) with fresh, successful run = tier1 present
    const wireOk = wireData &&
        wireData.status === 'success' &&
        wireData.articlesIngested > 0 &&
        (now - wireData.timestamp) < (wireData.staleAfterMs || 28 * 60 * 60 * 1000);
    const analysisOk = analysisData &&
        analysisData.status === 'success' &&
        analysisData.articlesIngested > 0 &&
        (now - analysisData.timestamp) < (analysisData.staleAfterMs || 28 * 60 * 60 * 1000);
    tier1Present = wireOk || analysisOk;
    if (!tier1Present) {
        failingCategories.push('tier1_missing');
    }
    const healthy = failingCategories.length === 0;
    // Write summary
    const summary = {
        healthy,
        timestamp: now,
        failingCategories,
        tier1Present
    };
    await db.ref('system/ingestion/healthSummary/latest').set(summary);
    await db.ref(`system/ingestion/healthSummary/history/${new Date().toISOString().split('T')[0]}`).set(summary);
    if (!healthy) {
        firebase_functions_1.logger.error(`[HealthCheck] SYSTEM UNHEALTHY: ${failingCategories.join(', ')}`);
        await alertIngestionFailure('system', 'health_check_failed', { failingCategories });
    }
    else {
        firebase_functions_1.logger.info('[HealthCheck] System healthy');
    }
});
// ============================================================
// SCHEDULED INGESTION - SPLIT BY CATEGORY
// Per ChatGPT review: separate schedules prevent one brittle source
// from breaking everything
// ============================================================
/**
 * Wire Services (AP) - 6 AM UTC
 * Highest reliability, most time-sensitive
 * Uses LIST ingestion (not RSS) because RSS feeds are blocked/unreliable
 * Note: Reuters blocked, AFP disabled public access - AP is primary wire
 */
exports.scheduledWireIngestion = (0, scheduler_1.onSchedule)({ schedule: '0 6 * * *', timeZone: 'UTC', memory: '1GiB', timeoutSeconds: 300 }, async () => {
    firebase_functions_1.logger.info('[Scheduled:Wire] Starting wire services ingestion...');
    // AP is primary wire (Reuters blocked, AFP disabled public access)
    const wireSources = ['apnews.com'];
    const results = [];
    for (const source of wireSources) {
        try {
            // Use LIST ingestion (not RSS) - feeds are blocked/unreliable
            const run = await ingestFromList(source, 15); // Higher limit since single source
            results.push({ source, ingested: run.stats.articlesIngested, words: run.stats.totalWordsIngested });
            await (0, utils_1.sleep)(3000);
        }
        catch (error) {
            firebase_functions_1.logger.error(`[Scheduled:Wire] ${source} failed:`, error.message);
        }
    }
    const total = results.reduce((sum, r) => sum + r.ingested, 0);
    firebase_functions_1.logger.info(`[Scheduled:Wire] Complete: ${total} articles from ${wireSources.length} sources`);
    // Store run summary
    const db = (0, utils_1.getDb)();
    await db.ref(`ingestion_runs/scheduled/wire/${new Date().toISOString().split('T')[0]}`).set({
        completedAt: Date.now(),
        category: 'wire',
        results
    });
    // HEARTBEAT: For Pi auditing
    await db.ref('system/ingestion/lastRunByCategory/wire').set({
        timestamp: Date.now(),
        articlesIngested: total,
        status: total > 0 ? 'success' : 'empty',
        expectedIntervalHours: 24,
        staleAfterMs: 28 * 60 * 60 * 1000, // 28 hours (24h + 4h buffer)
        lastError: null
    });
});
/**
 * News Sources - 6:30 AM UTC
 * Mix of RSS and list-based sources
 */
exports.scheduledNewsIngestion = (0, scheduler_1.onSchedule)({ schedule: '30 6 * * *', timeZone: 'UTC', memory: '2GiB', timeoutSeconds: 540 }, async () => {
    firebase_functions_1.logger.info('[Scheduled:News] Starting news sources ingestion...');
    // RSS-based sources (Guardian & Axios DISABLED - they block aggressively)
    const rssSources = ['bbc.com', 'aljazeera.com', 'france24.com', 'dw.com', 'kyivindependent.com'];
    // List-based sources
    const listSources = ['npr.org', 'pbs.org', 'politico.eu', 'japantimes.co.jp', 'kyivpost.com'];
    const results = [];
    // Process RSS sources
    for (const source of rssSources) {
        try {
            const run = await ingestFromRSS(source, 6);
            results.push({ source, ingested: run.stats.articlesIngested, words: run.stats.totalWordsIngested });
            await (0, utils_1.sleep)(2000);
        }
        catch (error) {
            firebase_functions_1.logger.error(`[Scheduled:News] ${source} failed:`, error.message);
        }
    }
    // Process list-based sources
    for (const source of listSources) {
        try {
            const run = await ingestFromList(source, 6);
            results.push({ source, ingested: run.stats.articlesIngested, words: run.stats.totalWordsIngested });
            await (0, utils_1.sleep)(2000);
        }
        catch (error) {
            firebase_functions_1.logger.error(`[Scheduled:News] ${source} failed:`, error.message);
        }
    }
    const total = results.reduce((sum, r) => sum + r.ingested, 0);
    firebase_functions_1.logger.info(`[Scheduled:News] Complete: ${total} articles from ${rssSources.length + listSources.length} sources`);
    const db = (0, utils_1.getDb)();
    await db.ref(`ingestion_runs/scheduled/news/${new Date().toISOString().split('T')[0]}`).set({
        completedAt: Date.now(),
        category: 'news',
        results
    });
    // HEARTBEAT: For Pi auditing
    await db.ref('system/ingestion/lastRunByCategory/news').set({
        timestamp: Date.now(),
        articlesIngested: total,
        status: total > 0 ? 'success' : 'empty',
        expectedIntervalHours: 24,
        staleAfterMs: 28 * 60 * 60 * 1000, // 28 hours
        lastError: null
    });
});
/**
 * Analysis Sources (ISW, Critical Threats, CSIS, RUSI, UK MoD) - 7 AM UTC
 * Uses INDEX PAGE ENUMERATION (not RSS) for coverage proof
 * Note: Axios moved to news category (uses RSS)
 */
exports.scheduledAnalysisIngestion = (0, scheduler_1.onSchedule)({ schedule: '0 7 * * *', timeZone: 'UTC', memory: '2GiB', timeoutSeconds: 540 }, async () => {
    firebase_functions_1.logger.info('[Scheduled:Analysis] Starting analysis sources ingestion...');
    // Think tanks + government intel (all list-based)
    const analysisSources = [
        'understandingwar.org', // ISW
        'criticalthreats.org', // AEI Critical Threats
        'csis.org', // CSIS
        'rusi.org', // RUSI
        'gov.uk' // UK MoD Defence Intelligence
    ];
    const results = [];
    for (const source of analysisSources) {
        try {
            // Use LIST ingestion (enumerates index pages) not RSS
            const run = await ingestFromList(source, 5);
            results.push({
                source,
                ingested: run.stats.articlesIngested,
                words: run.stats.totalWordsIngested,
                planned: run.stats.articlesPlanned,
                foundTotal: run.stats.articlesFoundTotal,
                coverage: `${Math.round(run.stats.coverageRatio * 100)}%`
            });
            await (0, utils_1.sleep)(3000);
        }
        catch (error) {
            firebase_functions_1.logger.error(`[Scheduled:Analysis] ${source} failed:`, error.message);
        }
    }
    const total = results.reduce((sum, r) => sum + r.ingested, 0);
    firebase_functions_1.logger.info(`[Scheduled:Analysis] Complete: ${total} reports from ${analysisSources.length} sources`);
    firebase_functions_1.logger.info(`[Scheduled:Analysis] Coverage: ${JSON.stringify(results.map(r => ({ source: r.source, coverage: r.coverage })))}`);
    const db = (0, utils_1.getDb)();
    await db.ref(`ingestion_runs/scheduled/analysis/${new Date().toISOString().split('T')[0]}`).set({
        completedAt: Date.now(),
        category: 'analysis',
        results
    });
    // HEARTBEAT: For Pi auditing - includes coverage for analysis sources
    const avgCoverage = results.length > 0
        ? results.reduce((sum, r) => sum + parseFloat(r.coverage), 0) / results.length
        : 0;
    await db.ref('system/ingestion/lastRunByCategory/analysis').set({
        timestamp: Date.now(),
        articlesIngested: total,
        averageCoverage: `${Math.round(avgCoverage)}%`,
        status: total > 0 && avgCoverage >= 80 ? 'success' : avgCoverage < 80 ? 'low_coverage' : 'empty',
        expectedIntervalHours: 24,
        staleAfterMs: 28 * 60 * 60 * 1000, // 28 hours
        lastError: null
    });
});
/**
 * Telegram Channels - MTProto PRIMARY
 *
 * This scheduler enqueues MTProto requests for ALL registered channels.
 * MTProto is the PRIMARY ingestion path.
 * Web scraping is NOT used as the primary path.
 */
exports.scheduledTelegramIngestion = (0, scheduler_1.onSchedule)({ schedule: '*/15 * * * *', timeZone: 'UTC', memory: '512MiB', timeoutSeconds: 120 }, async () => {
    firebase_functions_1.logger.info('[Scheduled:Telegram] Enqueuing MTProto requests for all channels (PRIMARY path)...');
    const db = (0, utils_1.getDb)();
    const channelList = Object.keys(exports.TELEGRAM_CHANNELS);
    let enqueued = 0;
    let skipped = 0;
    try {
        for (const channel of channelList) {
            const sourceConfig = (0, telegram_sources_1.getTelegramSourceConfig)(channel);
            const tier = (sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier) || 2;
            try {
                await requestMtprotoIngestion(channel, tier, 'scheduled_primary');
                enqueued++;
            }
            catch (error) {
                firebase_functions_1.logger.warn(`[Scheduled:Telegram] Failed to enqueue ${channel}: ${error.message}`);
                skipped++;
            }
        }
        firebase_functions_1.logger.info(`[Scheduled:Telegram] Enqueued ${enqueued} channels, skipped ${skipped} (rate limited)`);
        await db.ref(`ingestion_runs/scheduled/telegram/${new Date().toISOString().split('T')[0]}`).set({
            completedAt: Date.now(),
            category: 'telegram',
            method: 'mtproto_primary',
            channelsEnqueued: enqueued,
            channelsSkipped: skipped,
            totalChannels: channelList.length
        });
        // HEARTBEAT
        await db.ref('system/ingestion/lastRunByCategory/telegram').set({
            timestamp: Date.now(),
            channelsEnqueued: enqueued,
            channelsSkipped: skipped,
            totalChannels: channelList.length,
            method: 'mtproto_primary',
            status: enqueued > 0 ? 'success' : 'rate_limited',
            expectedIntervalHours: 0.25,
            staleAfterMs: 30 * 60 * 1000,
            lastError: null
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Scheduled:Telegram] Failed:', error.message);
        await db.ref('system/ingestion/lastRunByCategory/telegram').set({
            timestamp: Date.now(),
            channelsEnqueued: 0,
            status: 'failed',
            expectedIntervalHours: 0.25,
            staleAfterMs: 30 * 60 * 1000,
            lastError: error.message
        });
    }
});
// ============================================================
// MTPROTO SCHEDULED INGESTION (CANONICAL EXECUTOR)
// ============================================================
/**
 * Scheduled MTProto snapshot processing - CANONICAL INGESTION
 *
 * This is the PRIMARY ingestion executor for Telegram.
 * Runs every 10 minutes to:
 * 1. Expire stale requests (>30 min pending)
 * 2. Ingest completed snapshots from Pi
 *
 * MTProto is PRIMARY - Pi fetches based on scheduled requests.
 */
exports.scheduledMtprotoIngestion = (0, scheduler_1.onSchedule)({ schedule: '*/10 * * * *', timeZone: 'UTC', memory: '1GiB', timeoutSeconds: 180 }, async () => {
    firebase_functions_1.logger.info('[Scheduled:MTProto] Processing snapshots (PRIMARY ingestion path)...');
    try {
        const { ingested, errors, expired, curated } = await ingestMtprotoSnapshots();
        firebase_functions_1.logger.info(`[Scheduled:MTProto] Complete: ${ingested} articles (${curated} curated), ${expired} expired requests`);
        const db = (0, utils_1.getDb)();
        await db.ref('system/ingestion/lastRunByCategory/telegram_mtproto').set({
            timestamp: Date.now(),
            articlesIngested: ingested,
            curatedIngested: curated,
            errors,
            expiredRequests: expired,
            method: 'mtproto_primary',
            status: errors === 0 ? 'success' : 'partial',
            expectedIntervalHours: 0.17,
            staleAfterMs: 20 * 60 * 1000
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Scheduled:MTProto] Failed:', error.message);
        const db = (0, utils_1.getDb)();
        await db.ref('system/ingestion/lastRunByCategory/telegram_mtproto').set({
            timestamp: Date.now(),
            articlesIngested: 0,
            status: 'failed',
            lastError: error.message
        });
    }
});
// SOURCE_REGISTRY and TELEGRAM_CHANNELS are already exported at definition
//# sourceMappingURL=unified-ingestion.js.map