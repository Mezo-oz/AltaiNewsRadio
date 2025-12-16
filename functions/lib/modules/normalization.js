"use strict";
/**
 * Intel Normalization Module
 *
 * Cleans and standardizes OSINT text for:
 * - Better embedding quality
 * - More consistent LLM assessments
 * - Reduced noise and duplicates
 *
 * Applied before storage in RSS and Telegram ingestion.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeTitle = normalizeTitle;
exports.normalizeSummary = normalizeSummary;
exports.normalizeContent = normalizeContent;
exports.normalizeTelegramMessage = normalizeTelegramMessage;
exports.normalizeIntelPacket = normalizeIntelPacket;
exports.scoreTextQuality = scoreTextQuality;
exports.isDuplicateContent = isDuplicateContent;
exports.logNormalizationStats = logNormalizationStats;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// CONFIGURATION
// ============================================================
// Prefixes to remove (case-insensitive)
const NOISE_PREFIXES = [
    'breaking:',
    'breaking news:',
    'update:',
    'urgent:',
    'alert:',
    'just in:',
    'developing:',
    'confirmed:',
    'exclusive:',
    'flash:',
    'telegram:',
    'rt:',
    'retweet:',
    '#breaking',
    '🔴',
    '🚨',
    '⚡',
    '‼️',
    '❗',
    '📢',
    '📣',
    '🔥',
    '💥',
];
// Emojis to preserve (semantically meaningful for military/conflict)
const PRESERVE_EMOJIS = new Set([
    '⚠️', '🚀', '💀', '☠️', '🎯', '🔫', '💣', '🛡️', '⚔️', '🏴', '🇺🇦', '🇷🇺',
    '🇮🇱', '🇵🇸', '🇮🇷', '🇨🇳', '🇹🇼', '🇺🇸', '🇬🇧', '🇪🇺', '✈️', '🚁', '🛩️',
    '🚢', '⛵', '🔒', '🔓', '📍', '🗺️', '⬆️', '⬇️', '➡️', '⬅️', '↗️', '↘️'
]);
// Common duplicate phrases to remove
const DUPLICATE_PHRASES = [
    'click here for more',
    'read more',
    'subscribe for updates',
    'follow us on',
    'share this',
    'source:',
    'via:',
    'h/t:',
    'credit:',
];
// Max lengths
const MAX_TITLE_LENGTH = 200;
const MAX_SUMMARY_LENGTH = 1000;
const MAX_CONTENT_LENGTH = 3000;
// ============================================================
// CORE NORMALIZATION FUNCTIONS
// ============================================================
/**
 * Remove HTML tags and decode entities
 */
function stripHtml(text) {
    if (!text)
        return '';
    return text
        // Remove script/style content entirely
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        // Replace common block elements with newlines
        .replace(/<\/(p|div|br|h[1-6]|li|tr)>/gi, '\n')
        .replace(/<(br|hr)\s*\/?>/gi, '\n')
        // Remove all remaining tags
        .replace(/<[^>]+>/g, '')
        // Decode HTML entities
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&#x27;/gi, "'")
        .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num)))
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}
/**
 * Remove emojis except semantically meaningful ones
 */
function cleanEmojis(text) {
    if (!text)
        return '';
    // Unicode emoji ranges
    const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]/gu;
    return text.replace(emojiRegex, (emoji) => {
        return PRESERVE_EMOJIS.has(emoji) ? emoji : '';
    });
}
/**
 * Remove noise prefixes
 */
function removeNoisePrefixes(text) {
    if (!text)
        return '';
    let result = text.trim();
    // Keep trying to remove prefixes until none match
    let changed = true;
    while (changed) {
        changed = false;
        for (const prefix of NOISE_PREFIXES) {
            const lower = result.toLowerCase();
            if (lower.startsWith(prefix)) {
                result = result.substring(prefix.length).trim();
                changed = true;
                break;
            }
        }
    }
    return result;
}
/**
 * Collapse whitespace and normalize line breaks
 */
function normalizeWhitespace(text) {
    if (!text)
        return '';
    return text
        // Replace various whitespace characters with regular space
        .replace(/[\t\f\v]/g, ' ')
        // Collapse multiple spaces
        .replace(/ {2,}/g, ' ')
        // Collapse multiple newlines (keep max 2)
        .replace(/\n{3,}/g, '\n\n')
        // Remove spaces at start/end of lines
        .replace(/^ +| +$/gm, '')
        // Trim overall
        .trim();
}
/**
 * Standardize punctuation
 */
function standardizePunctuation(text) {
    if (!text)
        return '';
    return text
        // Normalize quotes
        .replace(/[""]/g, '"')
        .replace(/['']/g, "'")
        // Normalize dashes
        .replace(/[—–]/g, '-')
        // Remove multiple punctuation
        .replace(/([.!?]){2,}/g, '$1')
        .replace(/,{2,}/g, ',')
        // Fix spacing around punctuation
        .replace(/ +([.,!?;:])/g, '$1')
        .replace(/([.,!?;:])([A-Za-z])/g, '$1 $2');
}
/**
 * Remove duplicate phrases and boilerplate
 */
function removeBoilerplate(text) {
    if (!text)
        return '';
    let result = text;
    for (const phrase of DUPLICATE_PHRASES) {
        // Remove phrase and everything after it (often footer content)
        const idx = result.toLowerCase().indexOf(phrase);
        if (idx > result.length * 0.7) { // Only if in last 30% of text
            result = result.substring(0, idx).trim();
        }
    }
    return result;
}
/**
 * Deduplicate consecutive sentences
 */
function deduplicateSentences(text) {
    if (!text)
        return '';
    // Split into sentences
    const sentences = text.split(/(?<=[.!?])\s+/);
    const seen = new Set();
    const unique = [];
    for (const sentence of sentences) {
        // Normalize for comparison (lowercase, remove extra spaces)
        const normalized = sentence.toLowerCase().replace(/\s+/g, ' ').trim();
        // Skip if too short or already seen
        if (normalized.length < 10) {
            unique.push(sentence);
            continue;
        }
        if (!seen.has(normalized)) {
            seen.add(normalized);
            unique.push(sentence);
        }
    }
    return unique.join(' ');
}
/**
 * Remove common Telegram formatting artifacts
 */
function cleanTelegramArtifacts(text) {
    if (!text)
        return '';
    return text
        // Remove forwarded from headers
        .replace(/^Forwarded from[^\n]*\n/i, '')
        // Remove channel mentions at start
        .replace(/^@\w+\s*/g, '')
        // Remove inline channel references
        .replace(/@\w+/g, '')
        // Remove t.me links
        .replace(/https?:\/\/t\.me\/\S+/gi, '')
        // Remove "via @channel" patterns
        .replace(/via @\w+/gi, '')
        // Remove repeated timestamps
        .replace(/\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM|am|pm)?\s*\|?\s*/g, ' ')
        // Remove date stamps that appear multiple times
        .replace(/(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\s*\|\s*/g, ' ');
}
/**
 * Remove common RSS feed artifacts
 */
function cleanRssArtifacts(text) {
    if (!text)
        return '';
    return text
        // Remove "Read more at source" type suffixes
        .replace(/\s*\[?\s*read more\s*\]?\s*$/i, '')
        .replace(/\s*\[?\s*continue reading\s*\]?\s*$/i, '')
        .replace(/\s*\[?\s*full story\s*\]?\s*$/i, '')
        // Remove source attribution at end
        .replace(/\s*-\s*(Reuters|AP|AFP|BBC|CNN|Al Jazeera|The Guardian)\s*$/i, '')
        // Remove "Published: date" patterns
        .replace(/\s*Published:?\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\s*/gi, ' ')
        // Remove word counts
        .replace(/\(\d+ words?\)/gi, '')
        // Remove reading time estimates
        .replace(/\d+ min(ute)?s? read/gi, '');
}
/**
 * Truncate text to max length, preserving sentence boundaries
 */
function truncateToLength(text, maxLength) {
    if (!text || text.length <= maxLength)
        return text;
    // Find last sentence boundary before maxLength
    const truncated = text.substring(0, maxLength);
    const lastSentence = truncated.lastIndexOf('. ');
    const lastNewline = truncated.lastIndexOf('\n');
    const cutPoint = Math.max(lastSentence, lastNewline);
    if (cutPoint > maxLength * 0.5) {
        return text.substring(0, cutPoint + 1).trim();
    }
    // Fall back to word boundary
    const lastSpace = truncated.lastIndexOf(' ');
    if (lastSpace > maxLength * 0.8) {
        return text.substring(0, lastSpace).trim() + '...';
    }
    return truncated.trim() + '...';
}
// ============================================================
// MAIN NORMALIZATION FUNCTIONS
// ============================================================
/**
 * Normalize a title/headline
 */
function normalizeTitle(text) {
    if (!text)
        return '';
    let result = text;
    result = stripHtml(result);
    result = removeNoisePrefixes(result);
    result = cleanEmojis(result);
    result = normalizeWhitespace(result);
    result = standardizePunctuation(result);
    result = truncateToLength(result, MAX_TITLE_LENGTH);
    return result;
}
/**
 * Normalize a summary/snippet
 */
function normalizeSummary(text) {
    if (!text)
        return '';
    let result = text;
    result = stripHtml(result);
    result = removeNoisePrefixes(result);
    result = cleanEmojis(result);
    result = cleanRssArtifacts(result);
    result = removeBoilerplate(result);
    result = normalizeWhitespace(result);
    result = standardizePunctuation(result);
    result = deduplicateSentences(result);
    result = truncateToLength(result, MAX_SUMMARY_LENGTH);
    return result;
}
/**
 * Normalize full content/body
 */
function normalizeContent(text) {
    if (!text)
        return '';
    let result = text;
    result = stripHtml(result);
    result = removeNoisePrefixes(result);
    result = cleanEmojis(result);
    result = cleanRssArtifacts(result);
    result = removeBoilerplate(result);
    result = normalizeWhitespace(result);
    result = standardizePunctuation(result);
    result = deduplicateSentences(result);
    result = truncateToLength(result, MAX_CONTENT_LENGTH);
    return result;
}
/**
 * Normalize Telegram message specifically
 */
function normalizeTelegramMessage(text) {
    if (!text)
        return '';
    let result = text;
    result = stripHtml(result);
    result = cleanTelegramArtifacts(result);
    result = removeNoisePrefixes(result);
    result = cleanEmojis(result);
    result = normalizeWhitespace(result);
    result = standardizePunctuation(result);
    result = deduplicateSentences(result);
    result = truncateToLength(result, MAX_CONTENT_LENGTH);
    return result;
}
/**
 * Full intel packet normalization
 * Returns normalized versions of title and summary
 */
function normalizeIntelPacket(packet) {
    const title = normalizeTitle(packet.title || '');
    const summary = normalizeSummary(packet.summary || packet.text || '');
    const content = normalizeContent(packet.content || packet.text || packet.summary || '');
    return {
        title,
        summary,
        content,
        normalized: true
    };
}
// ============================================================
// QUALITY SCORING
// ============================================================
/**
 * Score the quality of normalized text
 * Returns 0-1 where 1 is highest quality
 */
function scoreTextQuality(text) {
    if (!text || text.length < 20)
        return 0;
    let score = 1.0;
    // Penalize very short text
    if (text.length < 50)
        score -= 0.2;
    else if (text.length < 100)
        score -= 0.1;
    // Penalize all caps
    const capsRatio = (text.match(/[A-Z]/g) || []).length / text.length;
    if (capsRatio > 0.5)
        score -= 0.3;
    // Penalize excessive punctuation
    const punctRatio = (text.match(/[!?.,;:]/g) || []).length / text.length;
    if (punctRatio > 0.1)
        score -= 0.2;
    // Penalize lack of sentences
    const sentences = text.split(/[.!?]/).filter(s => s.trim().length > 10);
    if (sentences.length === 0)
        score -= 0.3;
    // Penalize repetitive words
    const words = text.toLowerCase().split(/\s+/);
    const uniqueWords = new Set(words);
    const uniqueRatio = uniqueWords.size / words.length;
    if (uniqueRatio < 0.5)
        score -= 0.2;
    return Math.max(0, Math.min(1, score));
}
/**
 * Check if text appears to be a duplicate of existing content
 * Uses simple similarity heuristics
 */
function isDuplicateContent(newText, existingTexts, threshold = 0.8) {
    if (!newText || existingTexts.length === 0)
        return false;
    const newWords = new Set(newText.toLowerCase().split(/\s+/).filter(w => w.length > 3));
    for (const existing of existingTexts) {
        const existingWords = new Set(existing.toLowerCase().split(/\s+/).filter(w => w.length > 3));
        // Calculate Jaccard similarity
        const intersection = [...newWords].filter(w => existingWords.has(w)).length;
        const union = new Set([...newWords, ...existingWords]).size;
        const similarity = union > 0 ? intersection / union : 0;
        if (similarity >= threshold) {
            return true;
        }
    }
    return false;
}
// ============================================================
// LOGGING / METRICS
// ============================================================
/**
 * Log normalization stats for telemetry
 */
function logNormalizationStats(original, normalized, source) {
    const originalLength = (original === null || original === void 0 ? void 0 : original.length) || 0;
    const normalizedLength = (normalized === null || normalized === void 0 ? void 0 : normalized.length) || 0;
    const reduction = originalLength > 0
        ? ((originalLength - normalizedLength) / originalLength * 100).toFixed(1)
        : '0';
    firebase_functions_1.logger.debug('Intel normalized', {
        source,
        originalLength,
        normalizedLength,
        reductionPercent: reduction,
        quality: scoreTextQuality(normalized).toFixed(2)
    });
}
//# sourceMappingURL=normalization.js.map