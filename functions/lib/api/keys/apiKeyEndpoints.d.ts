/**
 * API Key User Endpoints
 *
 * - getNewApiKey: View newly minted key ONCE after purchase
 * - rotateApiKey: Revoke existing keys and get a new one
 *
 * v1 implementation - production-grade.
 */
/**
 * POST /getNewApiKey
 *
 * After purchasing an API subscription, the plaintext key is stored
 * temporarily in RTDB. This endpoint returns it ONCE and deletes it.
 *
 * Requires Firebase Auth.
 */
export declare const getNewApiKey: import("firebase-functions/v2/https").HttpsFunction;
/**
 * POST /rotateApiKey
 *
 * Revokes all active API keys for the user and mints a new one.
 * Returns the new key ONCE in the response.
 *
 * Requires Firebase Auth.
 * User must have an active API subscription.
 */
export declare const rotateApiKey: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=apiKeyEndpoints.d.ts.map