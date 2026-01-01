/**
 * CONTENT VALIDATION - Unicode Aware
 * 
 * Fixes the quarantine logic that was blocking Cyrillic content.
 * 
 * Key changes:
 * 1. Detect script (Latin, Cyrillic, Arabic, etc.)
 * 2. Apply script-specific thresholds
 * 3. Bypass checks for trusted Telegram channels
 */

import { shouldBypassQuarantine, getTelegramSourceConfig } from './telegram-sources';

export type ScriptType = 'latin' | 'cyrillic' | 'arabic' | 'cjk' | 'mixed' | 'other';

/**
 * Detect the primary script of text
 */
export function detectScript(text: string): ScriptType {
  if (!text || text.length === 0) return 'other';
  
  // Count characters by script
  const latinCount = (text.match(/[A-Za-z]/g) || []).length;
  const cyrillicCount = (text.match(/[А-Яа-яЁёЇїІіЄєҐґ]/g) || []).length;
  const arabicCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const cjkCount = (text.match(/[\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF]/g) || []).length;
  
  const total = latinCount + cyrillicCount + arabicCount + cjkCount;
  
  if (total === 0) return 'other';
  
  // Find dominant script
  const max = Math.max(latinCount, cyrillicCount, arabicCount, cjkCount);
  
  // If no clear majority, it's mixed
  if (max / total < 0.6) return 'mixed';
  
  if (latinCount === max) return 'latin';
  if (cyrillicCount === max) return 'cyrillic';
  if (arabicCount === max) return 'arabic';
  if (cjkCount === max) return 'cjk';
  
  return 'other';
}

/**
 * Calculate letter ratio using Unicode-aware detection
 * 
 * OLD (broken): /[a-zA-Z]/g - only Latin
 * NEW (correct): /\p{L}/gu - any Unicode letter
 */
export function calculateLetterRatio(text: string): number {
  if (!text || text.length === 0) return 0;
  
  // Unicode property escape for any letter
  const letters = (text.match(/\p{L}/gu) || []).length;
  const totalChars = text.length;
  
  // Exclude common non-content characters from total
  const meaningfulChars = text.replace(/[\s\n\r\t\u200B-\u200D\uFEFF]/g, '').length;
  
  if (meaningfulChars === 0) return 0;
  
  return letters / meaningfulChars;
}

/**
 * Script-specific thresholds for letter ratio
 */
const LETTER_RATIO_THRESHOLDS: Record<ScriptType, number> = {
  latin: 0.55,      // 55% - standard for English
  cyrillic: 0.15,   // 15% - Cyrillic has more punctuation/numbers in military reports
  arabic: 0.10,     // 10% - Arabic script is dense
  cjk: 0.05,        // 5% - CJK doesn't use "letters" in same way
  mixed: 0.20,      // 20% - mixed content
  other: 0.10       // 10% - fallback
};

/**
 * Normalize Telegram source/channel name
 * Handles variations like "Telegram: meduzalive", "@meduzalive", "meduzalive_en"
 */
export function normalizeTelegramSource(source: string): string {
  if (!source) return '';
  
  let normalized = source
    // Remove "Telegram:" prefix
    .replace(/^Telegram:\s*/i, '')
    // Remove @ prefix
    .replace(/^@/, '')
    // Trim whitespace
    .trim();
  
  // Don't strip _en/_ru suffixes - they might be distinct channels
  // But do normalize case for lookup
  return normalized;
}

/**
 * Check if content should be quarantined
 * 
 * Returns { quarantine: boolean, reason?: string, summary?: object }
 */
export function shouldQuarantineContent(
  text: string,
  source: string,
  options: {
    minWordCount?: number;
    hasMedia?: boolean;
    isTelegram?: boolean;
  } = {}
): { quarantine: boolean; reason?: string; summary?: ReturnType<typeof getValidationSummary> } {
  // Normalize source name once
  const normalizedSource = normalizeTelegramSource(source);
  
  // Smart defaults: Telegram with media needs almost no text
  const { 
    hasMedia = false,
    isTelegram = source.toLowerCase().includes('telegram')
  } = options;
  
  // Lower threshold for Telegram, especially with media
  const minWordCount = options.minWordCount ?? (
    hasMedia ? 0 : (isTelegram ? 3 : 5)
  );
  
  // Cache these calculations
  const script = detectScript(text);
  const letterRatio = calculateLetterRatio(text);
  const wordCount = countWords(text);
  const bypassQuarantine = shouldBypassQuarantine(normalizedSource);
  
  // Build summary for logging
  const summary = {
    script,
    letterRatio,
    threshold: LETTER_RATIO_THRESHOLDS[script],
    wordCount,
    minWordCount,
    bypassQuarantine,
    hasMedia,
    normalizedSource,
    sourceConfig: getTelegramSourceConfig(normalizedSource)
  };
  
  // 1. Check if source bypasses quarantine
  if (bypassQuarantine) {
    // Still check minimum content (unless has media)
    if (wordCount < minWordCount && !hasMedia) {
      return { 
        quarantine: true, 
        reason: `Too few words: ${wordCount} < ${minWordCount}`,
        summary 
      };
    }
    return { quarantine: false, summary };
  }
  
  // 2. Empty content check
  if (!text || text.trim().length === 0) {
    if (hasMedia) {
      return { quarantine: false, summary }; // Media-only posts are OK
    }
    return { quarantine: true, reason: 'Empty content', summary };
  }
  
  // 3. Word count check
  if (wordCount < minWordCount && !hasMedia) {
    return { 
      quarantine: true, 
      reason: `Too few words: ${wordCount} < ${minWordCount}`,
      summary 
    };
  }
  
  // 4. Script-aware letter ratio check
  const threshold = LETTER_RATIO_THRESHOLDS[script];
  
  if (letterRatio < threshold) {
    return { 
      quarantine: true, 
      reason: `Letter ratio too low for ${script}: ${(letterRatio * 100).toFixed(1)}% < ${(threshold * 100)}%`,
      summary 
    };
  }
  
  // 5. Spam detection (repeated characters, etc.)
  if (isLikelySpam(text)) {
    return { quarantine: true, reason: 'Likely spam content', summary };
  }
  
  return { quarantine: false, summary };
}

/**
 * Count words (Unicode-aware)
 */
export function countWords(text: string): number {
  if (!text) return 0;
  // Split on whitespace and filter empty strings
  return text.split(/\s+/).filter(word => word.length > 0).length;
}

/**
 * Basic spam detection
 */
function isLikelySpam(text: string): boolean {
  // Check for repeated characters (e.g., "aaaaaaa")
  if (/(.)\1{10,}/.test(text)) return true;
  
  // Check for repeated words
  const words = text.toLowerCase().split(/\s+/);
  if (words.length > 3) {
    const uniqueWords = new Set(words);
    if (uniqueWords.size / words.length < 0.2) return true; // >80% repetition
  }
  
  // Check for excessive URLs/links
  const linkCount = (text.match(/https?:\/\//g) || []).length;
  if (linkCount > 5 && linkCount / countWords(text) > 0.3) return true;
  
  return false;
}

/**
 * Get validation summary for logging (standalone version)
 */
export function getValidationSummary(text: string, source: string): {
  script: ScriptType;
  letterRatio: number;
  threshold: number;
  wordCount: number;
  bypassQuarantine: boolean;
  normalizedSource: string;
  sourceConfig: ReturnType<typeof getTelegramSourceConfig>;
} {
  const normalizedSource = normalizeTelegramSource(source);
  const script = detectScript(text);
  return {
    script,
    letterRatio: calculateLetterRatio(text),
    threshold: LETTER_RATIO_THRESHOLDS[script],
    wordCount: countWords(text),
    bypassQuarantine: shouldBypassQuarantine(normalizedSource),
    normalizedSource,
    sourceConfig: getTelegramSourceConfig(normalizedSource)
  };
}

/**
 * Quick check: is this a known Telegram source?
 */
export function isKnownTelegramSource(source: string): boolean {
  const normalized = normalizeTelegramSource(source);
  return getTelegramSourceConfig(normalized) !== null;
}