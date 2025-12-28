/**
 * Firebase Cloud Functions - Stripe Payment Integration + Unified Ingestion
 * Updated for Firebase Functions v2
 */
interface CheckoutSessionData {
    plan: 'monthly' | 'annual';
    successUrl?: string;
    cancelUrl?: string;
}
interface PortalSessionData {
    returnUrl?: string;
}
interface AdminSubscriptionData {
    uid: string;
    status: string;
    plan?: string;
}
export declare const createCheckoutSession: import("firebase-functions/v2/https").CallableFunction<CheckoutSessionData, Promise<{
    sessionId: string;
    url: string;
}>, unknown>;
export declare const createPortalSession: import("firebase-functions/v2/https").CallableFunction<PortalSessionData, Promise<{
    url: string;
}>, unknown>;
export declare const stripeWebhook: import("firebase-functions/v2/https").HttpsFunction;
export declare const adminSetSubscription: import("firebase-functions/v2/https").CallableFunction<AdminSubscriptionData, Promise<{
    success: boolean;
}>, unknown>;
export { ingest, testExtract, ingestionStatus, systemHealth, sourceHealthStatus, scheduledWireIngestion, scheduledNewsIngestion, scheduledAnalysisIngestion, scheduledTelegramIngestion, scheduledMtprotoIngestion, scheduledHealthCheck } from './modules/unified-ingestion/index';
export { getDeepAssessmentV3, batchDeepAssessV3, auditAssessment } from './modules/deep-assessment-v3';
export { auditISW, verifyISWQuality, fullBackfillISW } from './modules/isw-audit';
export { parsePost, parseTelegramPost, telegramWebhook } from './parse-post';
export { anchorAssessment } from './modules/anchorAssessment';
export { verifyAssessmentProofs, verifyProofsManual, getProofStatus } from './modules/verifyAssessmentProof';
export { createFeature, updateFeature, deleteFeature, getFeatureDetails, getAuditLogs } from './editor-endpoints';
export { weeklyNewsletter } from './newsletter/weeklyNewsletter';
export { unsubscribe } from './newsletter/unsubscribe';
export { backfillUsersToFirestore } from './backfill-users';
export { onUserCreated, onUserDeleted } from './auth-triggers';
export { telegramPrimaryIngest, telegramPrimaryManual, telegramPrimaryHealth, telegramPrimaryPackets, } from './modules/telegram-primary';
export { parseTelegramProxy } from './modules/parse-telegram-proxy';
export * from "./api/registries/regions";
export * from "./api/registries/topics";
export * from "./api/registries/indicators";
export * from "./api/registries/sources";
export { getApiMeta } from "./api/handlers/meta";
export { getBridgeStatus } from "./api/handlers/bridgeStatus";
export { evaluateBridgeManual } from "./api/handlers/evaluateBridgeManual";
export { scheduledResolutionPoll, pollResolutionsManual, resolveMarketManual } from './modules/resolution';
export { scheduledShadowScoring, runShadowScoringManual, getShadowScoringStatus } from './modules/shadowScores';
export { getSystemReadiness } from "./controllers/readinessController";
export { scheduledInvariantMonitor } from "./controllers/invariantMonitor";
export { getRegionReadiness } from "./controllers/regionReadinessController";
export { createApiKey, revokeApiKey } from "./api/keys/adminApiKeys";
export { getPromotionEligibility } from "./controllers/promotion/promotionController";
export { scheduledTelegramAttestation } from './modules/attestation/scheduledTelegramAttestation';
/**
 * PATCH: src/index.ts
 *
 * Add this content to the BOTTOM of the file (after all existing exports)
 */
//# sourceMappingURL=index.d.ts.map