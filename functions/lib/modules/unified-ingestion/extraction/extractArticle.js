"use strict";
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
exports.fetchWithRetry = fetchWithRetry;
exports.extractArticle = extractArticle;
const context_1 = require("../context");
const crypto = __importStar(require("crypto"));
const constants_1 = require("../core/constants");
/**
 * Fetch URL with retry logic
 * EXPORTED for use by ingestFromList
 */
async function fetchWithRetry(url, retries = 2) {
    const axios = (0, context_1.getAxios)();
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
            context_1.logger.warn(`[Fetch] Attempt ${attempt + 1} failed for ${url}: ${error.message}`);
            if (attempt < retries) {
                await (0, context_1.sleep)(1000 * (attempt + 1));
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
        context_1.logger.error(`[Extract] Failed to fetch: ${url}`);
        return null;
    }
    const { html, durationMs } = fetchResult;
    const cheerio = (0, context_1.getCheerio)();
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
        context_1.logger.warn(`[Extract] No title found: ${url}`);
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
        context_1.logger.info(`[Extract] Primary selectors found only ${primaryWordCount} words, trying fallback for ${url}`);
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
        context_1.logger.warn(`[Extract] Too short (${wordCount} words): ${url}`);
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
    const regions = (0, constants_1.detectRegions)(title + ' ' + fullText);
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
//# sourceMappingURL=extractArticle.js.map