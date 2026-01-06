/**
 * PARSE POST - CLOUD FUNCTION ENTRY POINT
 *
 * Thin wrapper that exposes the post-parser module as a Firebase Function.
 * All business logic is in src/modules/post-parser.
 *
 * @module functions/parse-post
 */
export declare const parsePostHandler: import("firebase-functions/v2/https").HttpsFunction;
export { parsePostHandler as parsePost };
export { parsePostHandler as parseTelegramPost };
//# sourceMappingURL=parse-post.d.ts.map