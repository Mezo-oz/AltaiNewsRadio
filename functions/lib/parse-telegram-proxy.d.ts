/**
 * Telegram Parse Proxy
 *
 * This proxy eliminates browser CSP issues by routing Telegram
 * parsing requests through Firebase Functions (same-origin).
 *
 * Flow:
 *   Browser → Firebase Function → Cloud Run Parser → Response
 *
 * Benefits:
 *   - No CSP violations
 *   - No cross-origin fragility
 *   - Browser never calls Cloud Run directly
 *   - Future hosting changes don't break anything
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: Media is intentionally disabled upstream in Cloud Run parser.
 * This proxy passes through text-only responses. See parse-post.ts for details.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * IMPORTANT: This module has NO hardening imports.
 * It is a thin proxy only.
 *
 * Location: functions/src/parse-telegram-proxy.ts
 */
/**
 * Proxy requests to the Cloud Run Telegram parser.
 *
 * POST /parseTelegramProxy
 * Body: { url: string }
 *
 * Returns: Parser response verbatim
 */
export declare const parseTelegramProxy: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=parse-telegram-proxy.d.ts.map