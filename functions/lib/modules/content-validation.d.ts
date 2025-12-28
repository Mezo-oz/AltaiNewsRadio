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
import { getTelegramSourceConfig } from './telegram-sources';
export type ScriptType = 'latin' | 'cyrillic' | 'arabic' | 'cjk' | 'mixed' | 'other';
/**
 * Detect the primary script of text
 */
export declare function detectScript(text: string): ScriptType;
/**
 * Calculate letter ratio using Unicode-aware detection
 *
 * OLD (broken): /[a-zA-Z]/g - only Latin
 * NEW (correct): /\p{L}/gu - any Unicode letter
 */
export declare function calculateLetterRatio(text: string): number;
/**
 * Normalize Telegram source/channel name
 * Handles variations like "Telegram: meduzalive", "@meduzalive", "meduzalive_en"
 */
export declare function normalizeTelegramSource(source: string): string;
/**
 * Check if content should be quarantined
 *
 * Returns { quarantine: boolean, reason?: string, summary?: object }
 */
export declare function shouldQuarantineContent(text: string, source: string, options?: {
    minWordCount?: number;
    hasMedia?: boolean;
    isTelegram?: boolean;
}): {
    quarantine: boolean;
    reason?: string;
    summary?: ReturnType<typeof getValidationSummary>;
};
/**
 * Count words (Unicode-aware)
 */
export declare function countWords(text: string): number;
/**
 * Get validation summary for logging (standalone version)
 */
export declare function getValidationSummary(text: string, source: string): {
    script: ScriptType;
    letterRatio: number;
    threshold: number;
    wordCount: number;
    bypassQuarantine: boolean;
    normalizedSource: string;
    sourceConfig: ReturnType<typeof getTelegramSourceConfig>;
};
/**
 * Quick check: is this a known Telegram source?
 */
export declare function isKnownTelegramSource(source: string): boolean;
//# sourceMappingURL=content-validation.d.ts.map