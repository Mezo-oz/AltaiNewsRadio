"use strict";
/**
 * Firebase Cloud Functions - Stripe Payment Integration + Unified Ingestion
 * Updated for Firebase Functions v2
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
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledShadowScoring = exports.resolveMarketManual = exports.pollResolutionsManual = exports.scheduledResolutionPoll = exports.evaluateBridgeManual = exports.getBridgeStatus = exports.getApiMeta = exports.parseTelegramProxy = exports.telegramPrimaryPackets = exports.telegramPrimaryHealth = exports.telegramPrimaryManual = exports.telegramPrimaryIngest = exports.onUserDeleted = exports.onUserCreated = exports.backfillUsersToFirestore = exports.unsubscribe = exports.weeklyNewsletter = exports.getAuditLogs = exports.getFeatureDetails = exports.deleteFeature = exports.updateFeature = exports.createFeature = exports.getProofStatus = exports.verifyProofsManual = exports.verifyAssessmentProofs = exports.anchorAssessment = exports.telegramWebhook = exports.parseTelegramPost = exports.parsePost = exports.fullBackfillISW = exports.verifyISWQuality = exports.auditISW = exports.auditAssessment = exports.batchDeepAssessV3 = exports.getDeepAssessmentV3 = exports.scheduledHealthCheck = exports.scheduledMtprotoIngestion = exports.scheduledTelegramIngestion = exports.scheduledAnalysisIngestion = exports.scheduledNewsIngestion = exports.scheduledWireIngestion = exports.sourceHealthStatus = exports.systemHealth = exports.ingestionStatus = exports.testExtract = exports.ingest = exports.adminSetSubscription = exports.stripeWebhook = exports.createPortalSession = exports.createCheckoutSession = void 0;
exports.scheduledTelegramAttestation = exports.getPromotionEligibility = exports.revokeApiKey = exports.createApiKey = exports.getRegionReadiness = exports.scheduledInvariantMonitor = exports.getSystemReadiness = exports.getShadowScoringStatus = exports.runShadowScoringManual = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const stripe_1 = __importDefault(require("stripe"));
// Initialize Firebase Admin
admin.initializeApp({
    projectId: process.env.GCLOUD_PROJECT,
    databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});
const db = admin.database();
// Define secrets
const stripeSecretKey = (0, params_1.defineSecret)('STRIPE_SECRET_KEY');
const stripeWebhookSecret = (0, params_1.defineSecret)('STRIPE_WEBHOOK_SECRET');
const stripePriceMonthly = (0, params_1.defineSecret)('STRIPE_PRICE_MONTHLY');
const stripePriceAnnual = (0, params_1.defineSecret)('STRIPE_PRICE_ANNUAL');
// ============================================
// HELPER: Get Stripe instance (lazy init)
// ============================================
function getStripe() {
    return new stripe_1.default(process.env.STRIPE_SECRET_KEY || '');
}
// ============================================
// CREATE CHECKOUT SESSION
// ============================================
exports.createCheckoutSession = (0, https_1.onCall)({
    secrets: [stripeSecretKey, stripePriceMonthly, stripePriceAnnual],
    cors: true
}, async (request) => {
    // Verify user is authenticated
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Must be logged in to subscribe');
    }
    const { plan, successUrl, cancelUrl } = request.data;
    if (!plan || !['monthly', 'annual'].includes(plan)) {
        throw new https_1.HttpsError('invalid-argument', 'Invalid plan. Must be "monthly" or "annual"');
    }
    const priceId = plan === 'monthly'
        ? process.env.STRIPE_PRICE_MONTHLY
        : process.env.STRIPE_PRICE_ANNUAL;
    if (!priceId) {
        throw new https_1.HttpsError('internal', 'Price not configured');
    }
    const uid = request.auth.uid;
    const email = request.auth.token.email;
    const stripe = getStripe();
    try {
        // Check if user already has a Stripe customer ID
        const userSnapshot = await db.ref(`users/${uid}/stripeCustomerId`).once('value');
        let customerId = userSnapshot.val();
        // Create Stripe customer if doesn't exist
        if (!customerId) {
            const customer = await stripe.customers.create({
                email: email,
                metadata: {
                    firebaseUID: uid,
                },
            });
            customerId = customer.id;
            // Save customer ID
            await db.ref(`users/${uid}/stripeCustomerId`).set(customerId);
        }
        // Create checkout session
        const session = await stripe.checkout.sessions.create({
            customer: customerId,
            payment_method_types: ['card'],
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            mode: 'subscription',
            success_url: `${successUrl || 'https://anrtestmap.web.app'}?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: cancelUrl || 'https://anrtestmap.web.app/pricing',
            metadata: {
                firebaseUID: uid,
                plan: plan,
            },
            subscription_data: {
                metadata: {
                    firebaseUID: uid,
                    plan: plan,
                },
            },
        });
        return { sessionId: session.id, url: session.url };
    }
    catch (error) {
        console.error('Error creating checkout session:', error);
        throw new https_1.HttpsError('internal', error.message);
    }
});
// ============================================
// CREATE CUSTOMER PORTAL SESSION
// ============================================
exports.createPortalSession = (0, https_1.onCall)({
    secrets: [stripeSecretKey],
    cors: true
}, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Must be logged in');
    }
    const uid = request.auth.uid;
    const { returnUrl } = request.data;
    const stripe = getStripe();
    try {
        const userSnapshot = await db.ref(`users/${uid}/stripeCustomerId`).once('value');
        const customerId = userSnapshot.val();
        if (!customerId) {
            throw new https_1.HttpsError('failed-precondition', 'No subscription found');
        }
        const session = await stripe.billingPortal.sessions.create({
            customer: customerId,
            return_url: returnUrl || 'https://anrtestmap.web.app/account',
        });
        return { url: session.url };
    }
    catch (error) {
        console.error('Error creating portal session:', error);
        throw new https_1.HttpsError('internal', error.message);
    }
});
// ============================================
// STRIPE WEBHOOK - Handles payment events
// ============================================
exports.stripeWebhook = (0, https_1.onRequest)({
    secrets: [stripeSecretKey, stripeWebhookSecret],
    cors: false // Webhooks don't need CORS
}, async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!sig || !webhookSecret) {
        console.error('Missing signature or webhook secret');
        res.status(400).send('Missing signature');
        return;
    }
    const stripe = getStripe();
    let event;
    try {
        // Verify webhook signature - CRITICAL for security!
        event = stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret);
    }
    catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        res.status(400).send(`Webhook Error: ${err.message}`);
        return;
    }
    // Log event for debugging
    await db.ref(`stripe_events/${event.id}`).set({
        type: event.type,
        created: event.created,
        processedAt: Date.now(),
    });
    try {
        switch (event.type) {
            case 'checkout.session.completed': {
                const session = event.data.object;
                await handleCheckoutComplete(session);
                break;
            }
            case 'customer.subscription.created':
            case 'customer.subscription.updated': {
                const subscription = event.data.object;
                await handleSubscriptionUpdate(subscription);
                break;
            }
            case 'customer.subscription.deleted': {
                const subscription = event.data.object;
                await handleSubscriptionCanceled(subscription);
                break;
            }
            case 'invoice.payment_failed': {
                const invoice = event.data.object;
                await handlePaymentFailed(invoice);
                break;
            }
            default:
                console.log(`Unhandled event type: ${event.type}`);
        }
        res.status(200).json({ received: true });
    }
    catch (error) {
        console.error('Error processing webhook:', error);
        res.status(500).send('Webhook processing failed');
    }
});
// ============================================
// WEBHOOK HANDLERS
// ============================================
async function handleCheckoutComplete(session) {
    var _a, _b;
    const uid = (_a = session.metadata) === null || _a === void 0 ? void 0 : _a.firebaseUID;
    const plan = ((_b = session.metadata) === null || _b === void 0 ? void 0 : _b.plan) || 'monthly';
    if (!uid) {
        console.error('No firebaseUID in session metadata');
        return;
    }
    console.log(`Checkout completed for user ${uid}, plan: ${plan}`);
    // Subscription will be updated via subscription.created event
}
async function handleSubscriptionUpdate(subscription) {
    var _a;
    const uid = (_a = subscription.metadata) === null || _a === void 0 ? void 0 : _a.firebaseUID;
    if (!uid) {
        // Try to find user by customer ID
        const customerId = subscription.customer;
        const usersSnapshot = await db.ref('users').orderByChild('stripeCustomerId').equalTo(customerId).once('value');
        if (!usersSnapshot.exists()) {
            console.error('Could not find user for subscription:', subscription.id);
            return;
        }
        const users = usersSnapshot.val();
        const foundUid = Object.keys(users)[0];
        await updateUserSubscription(foundUid, subscription);
    }
    else {
        await updateUserSubscription(uid, subscription);
    }
}
async function updateUserSubscription(uid, subscription) {
    var _a, _b, _c;
    const status = subscription.status;
    const plan = ((_a = subscription.metadata) === null || _a === void 0 ? void 0 : _a.plan) || 'monthly';
    const currentPeriodEnd = ((_c = (_b = subscription.items.data[0]) === null || _b === void 0 ? void 0 : _b.current_period_end) !== null && _c !== void 0 ? _c : 0) * 1000; // Convert to milliseconds
    const subscriptionData = {
        status: status === 'active' || status === 'trialing' ? 'active' : 'inactive',
        plan: plan,
        stripeSubscriptionId: subscription.id,
        currentPeriodEnd: currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        updatedAt: Date.now(),
    };
    console.log(`Updating subscription for user ${uid}:`, subscriptionData);
    await db.ref(`users/${uid}/subscription`).set(subscriptionData);
}
async function handleSubscriptionCanceled(subscription) {
    const customerId = subscription.customer;
    const usersSnapshot = await db.ref('users').orderByChild('stripeCustomerId').equalTo(customerId).once('value');
    if (!usersSnapshot.exists()) {
        console.error('Could not find user for canceled subscription');
        return;
    }
    const users = usersSnapshot.val();
    const uid = Object.keys(users)[0];
    await db.ref(`users/${uid}/subscription`).update({
        status: 'canceled',
        canceledAt: Date.now(),
        updatedAt: Date.now(),
    });
    console.log(`Subscription canceled for user ${uid}`);
}
async function handlePaymentFailed(invoice) {
    var _a;
    const customerId = invoice.customer;
    const usersSnapshot = await db.ref('users').orderByChild('stripeCustomerId').equalTo(customerId).once('value');
    if (!usersSnapshot.exists()) {
        console.error('Could not find user for failed payment');
        return;
    }
    const users = usersSnapshot.val();
    const uid = Object.keys(users)[0];
    await db.ref(`users/${uid}/subscription`).update({
        status: 'past_due',
        lastPaymentError: ((_a = invoice.last_finalization_error) === null || _a === void 0 ? void 0 : _a.message) || 'Payment failed',
        updatedAt: Date.now(),
    });
    console.log(`Payment failed for user ${uid}`);
}
// ============================================
// ADMIN: Manually grant/revoke subscription
// ============================================
exports.adminSetSubscription = (0, https_1.onCall)({ cors: true }, async (request) => {
    var _a;
    // Verify caller is admin
    if (!((_a = request.auth) === null || _a === void 0 ? void 0 : _a.token.admin)) {
        throw new https_1.HttpsError('permission-denied', 'Must be admin');
    }
    const { uid, status, plan } = request.data;
    if (!uid || !status) {
        throw new https_1.HttpsError('invalid-argument', 'Missing uid or status');
    }
    await db.ref(`users/${uid}/subscription`).set({
        status: status,
        plan: plan || 'manual',
        grantedBy: request.auth.uid,
        updatedAt: Date.now(),
    });
    return { success: true };
});
// ============================================
// UNIFIED INGESTION SYSTEM (NEW)
// Replaces: scheduled-ingestion, full-text-ingestion, isw-audit ingestion
// ============================================
var index_1 = require("./modules/unified-ingestion/index");
// HTTP endpoints
Object.defineProperty(exports, "ingest", { enumerable: true, get: function () { return index_1.ingest; } });
Object.defineProperty(exports, "testExtract", { enumerable: true, get: function () { return index_1.testExtract; } });
Object.defineProperty(exports, "ingestionStatus", { enumerable: true, get: function () { return index_1.ingestionStatus; } });
Object.defineProperty(exports, "systemHealth", { enumerable: true, get: function () { return index_1.systemHealth; } });
Object.defineProperty(exports, "sourceHealthStatus", { enumerable: true, get: function () { return index_1.sourceHealthStatus; } });
// Schedulers (ALL MUST BE EXPORTED TO DEPLOY)
Object.defineProperty(exports, "scheduledWireIngestion", { enumerable: true, get: function () { return index_1.scheduledWireIngestion; } });
Object.defineProperty(exports, "scheduledNewsIngestion", { enumerable: true, get: function () { return index_1.scheduledNewsIngestion; } });
Object.defineProperty(exports, "scheduledAnalysisIngestion", { enumerable: true, get: function () { return index_1.scheduledAnalysisIngestion; } });
Object.defineProperty(exports, "scheduledTelegramIngestion", { enumerable: true, get: function () { return index_1.scheduledTelegramIngestion; } });
Object.defineProperty(exports, "scheduledMtprotoIngestion", { enumerable: true, get: function () { return index_1.scheduledMtprotoIngestion; } });
Object.defineProperty(exports, "scheduledHealthCheck", { enumerable: true, get: function () { return index_1.scheduledHealthCheck; } });
// ============================================
// ASSESSMENTS V3 (NEW)
// Replaces: deepAssessmentV2 (which used 200-char snippets)
// ============================================
var deep_assessment_v3_1 = require("./modules/deep-assessment-v3");
Object.defineProperty(exports, "getDeepAssessmentV3", { enumerable: true, get: function () { return deep_assessment_v3_1.getDeepAssessmentV3; } });
Object.defineProperty(exports, "batchDeepAssessV3", { enumerable: true, get: function () { return deep_assessment_v3_1.batchDeepAssessV3; } });
Object.defineProperty(exports, "auditAssessment", { enumerable: true, get: function () { return deep_assessment_v3_1.auditAssessment; } });
// ============================================
// ISW AUDIT - Keep for historical verification
// ============================================
var isw_audit_1 = require("./modules/isw-audit");
Object.defineProperty(exports, "auditISW", { enumerable: true, get: function () { return isw_audit_1.auditISW; } });
Object.defineProperty(exports, "verifyISWQuality", { enumerable: true, get: function () { return isw_audit_1.verifyISWQuality; } });
Object.defineProperty(exports, "fullBackfillISW", { enumerable: true, get: function () { return isw_audit_1.fullBackfillISW; } }); // Keep for one-time backfills if needed
var parse_post_1 = require("./parse-post");
Object.defineProperty(exports, "parsePost", { enumerable: true, get: function () { return parse_post_1.parsePost; } });
Object.defineProperty(exports, "parseTelegramPost", { enumerable: true, get: function () { return parse_post_1.parseTelegramPost; } });
Object.defineProperty(exports, "telegramWebhook", { enumerable: true, get: function () { return parse_post_1.telegramWebhook; } });
var anchorAssessment_1 = require("./modules/anchorAssessment");
Object.defineProperty(exports, "anchorAssessment", { enumerable: true, get: function () { return anchorAssessment_1.anchorAssessment; } });
var verifyAssessmentProof_1 = require("./modules/verifyAssessmentProof");
Object.defineProperty(exports, "verifyAssessmentProofs", { enumerable: true, get: function () { return verifyAssessmentProof_1.verifyAssessmentProofs; } });
Object.defineProperty(exports, "verifyProofsManual", { enumerable: true, get: function () { return verifyAssessmentProof_1.verifyProofsManual; } });
Object.defineProperty(exports, "getProofStatus", { enumerable: true, get: function () { return verifyAssessmentProof_1.getProofStatus; } });
var editor_endpoints_1 = require("./editor-endpoints");
Object.defineProperty(exports, "createFeature", { enumerable: true, get: function () { return editor_endpoints_1.createFeature; } });
Object.defineProperty(exports, "updateFeature", { enumerable: true, get: function () { return editor_endpoints_1.updateFeature; } });
Object.defineProperty(exports, "deleteFeature", { enumerable: true, get: function () { return editor_endpoints_1.deleteFeature; } });
Object.defineProperty(exports, "getFeatureDetails", { enumerable: true, get: function () { return editor_endpoints_1.getFeatureDetails; } });
Object.defineProperty(exports, "getAuditLogs", { enumerable: true, get: function () { return editor_endpoints_1.getAuditLogs; } });
var weeklyNewsletter_1 = require("./newsletter/weeklyNewsletter");
Object.defineProperty(exports, "weeklyNewsletter", { enumerable: true, get: function () { return weeklyNewsletter_1.weeklyNewsletter; } });
var unsubscribe_1 = require("./newsletter/unsubscribe");
Object.defineProperty(exports, "unsubscribe", { enumerable: true, get: function () { return unsubscribe_1.unsubscribe; } });
var backfill_users_1 = require("./backfill-users");
Object.defineProperty(exports, "backfillUsersToFirestore", { enumerable: true, get: function () { return backfill_users_1.backfillUsersToFirestore; } });
var auth_triggers_1 = require("./auth-triggers");
Object.defineProperty(exports, "onUserCreated", { enumerable: true, get: function () { return auth_triggers_1.onUserCreated; } });
Object.defineProperty(exports, "onUserDeleted", { enumerable: true, get: function () { return auth_triggers_1.onUserDeleted; } });
var telegram_primary_1 = require("./modules/telegram-primary");
Object.defineProperty(exports, "telegramPrimaryIngest", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryIngest; } });
Object.defineProperty(exports, "telegramPrimaryManual", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryManual; } });
Object.defineProperty(exports, "telegramPrimaryHealth", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryHealth; } });
Object.defineProperty(exports, "telegramPrimaryPackets", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryPackets; } });
var parse_telegram_proxy_1 = require("./modules/parse-telegram-proxy");
Object.defineProperty(exports, "parseTelegramProxy", { enumerable: true, get: function () { return parse_telegram_proxy_1.parseTelegramProxy; } });
__exportStar(require("./api/registries/regions"), exports);
__exportStar(require("./api/registries/topics"), exports);
__exportStar(require("./api/registries/indicators"), exports);
__exportStar(require("./api/registries/sources"), exports);
var meta_1 = require("./api/handlers/meta");
Object.defineProperty(exports, "getApiMeta", { enumerable: true, get: function () { return meta_1.getApiMeta; } });
var bridgeStatus_1 = require("./api/handlers/bridgeStatus");
Object.defineProperty(exports, "getBridgeStatus", { enumerable: true, get: function () { return bridgeStatus_1.getBridgeStatus; } });
var evaluateBridgeManual_1 = require("./api/handlers/evaluateBridgeManual");
Object.defineProperty(exports, "evaluateBridgeManual", { enumerable: true, get: function () { return evaluateBridgeManual_1.evaluateBridgeManual; } });
// ============================================================
// ADD TO src/index.ts
// ============================================================
// Add these exports at the bottom of index.ts:
// ============================================================
// RESOLUTION MODULE (V1.1)
// Replaces: modules/resolutions.ts (keep old module for transition)
// ============================================================
var resolution_1 = require("./modules/resolution");
Object.defineProperty(exports, "scheduledResolutionPoll", { enumerable: true, get: function () { return resolution_1.scheduledResolutionPoll; } });
Object.defineProperty(exports, "pollResolutionsManual", { enumerable: true, get: function () { return resolution_1.pollResolutionsManual; } });
Object.defineProperty(exports, "resolveMarketManual", { enumerable: true, get: function () { return resolution_1.resolveMarketManual; } });
// ============================================================
// SHADOW SCORING MODULE (V1.1)
// New: read-only performance metrics
// ============================================================
var shadowScores_1 = require("./modules/shadowScores");
Object.defineProperty(exports, "scheduledShadowScoring", { enumerable: true, get: function () { return shadowScores_1.scheduledShadowScoring; } });
Object.defineProperty(exports, "runShadowScoringManual", { enumerable: true, get: function () { return shadowScores_1.runShadowScoringManual; } });
Object.defineProperty(exports, "getShadowScoringStatus", { enumerable: true, get: function () { return shadowScores_1.getShadowScoringStatus; } });
// Controller (V1.1)
var readinessController_1 = require("./controllers/readinessController");
Object.defineProperty(exports, "getSystemReadiness", { enumerable: true, get: function () { return readinessController_1.getSystemReadiness; } });
// Invariant Monitoring (V1.1)
var invariantMonitor_1 = require("./controllers/invariantMonitor");
Object.defineProperty(exports, "scheduledInvariantMonitor", { enumerable: true, get: function () { return invariantMonitor_1.scheduledInvariantMonitor; } });
// Region Readiness (V1.1)
var regionReadinessController_1 = require("./controllers/regionReadinessController");
Object.defineProperty(exports, "getRegionReadiness", { enumerable: true, get: function () { return regionReadinessController_1.getRegionReadiness; } });
// API Keys Admin
var adminApiKeys_1 = require("./api/keys/adminApiKeys");
Object.defineProperty(exports, "createApiKey", { enumerable: true, get: function () { return adminApiKeys_1.createApiKey; } });
Object.defineProperty(exports, "revokeApiKey", { enumerable: true, get: function () { return adminApiKeys_1.revokeApiKey; } });
var promotionController_1 = require("./controllers/promotion/promotionController");
Object.defineProperty(exports, "getPromotionEligibility", { enumerable: true, get: function () { return promotionController_1.getPromotionEligibility; } });
var scheduledTelegramAttestation_1 = require("./modules/attestation/scheduledTelegramAttestation");
Object.defineProperty(exports, "scheduledTelegramAttestation", { enumerable: true, get: function () { return scheduledTelegramAttestation_1.scheduledTelegramAttestation; } });
/**
 * PATCH: src/index.ts
 *
 * Add this content to the BOTTOM of the file (after all existing exports)
 */
// ============================================================
// ⚠️  LEGACY MODULES - DO NOT EXPORT ⚠️
// ============================================================
//
// The following modules exist in the codebase but are INTENTIONALLY
// not exported from this file. They are NOT deployed to Firebase.
//
// | Module                  | Superseded By                    |
// |-------------------------|----------------------------------|
// | modules/resolutions.ts  | modules/resolution/              |
// | modules/ensemble.ts     | V1 does not use ensemble         |
// | modules/calibration.ts  | modules/shadowScores/            |
// | modules/alerts.ts       | Uses legacy /polymarket/ path    |
// | modules/velocity.ts     | Uses legacy /polymarket/ path    |
//
// These modules are preserved for historical reference only.
//
// DO NOT ADD EXPORTS FOR THESE MODULES.
// DO NOT DELETE THESE MODULES (data archaeology).
//
// Legacy paths that should NOT receive new writes:
// - /accuracy/{marketId}
// - /resolved_markets/{marketId}
// - /polymarket/{region}/{marketId}
// - /ensemble/predictions/{marketId}
// - /calibration/predictions/{marketId}
// - /predictionSnapshots (unused)
// - /predictions (unused)
// - /prediction_logs (unused)
//
// V1 canonical paths (USE THESE):
// - /polymarketMarkets/{region}/{marketId}
// - /probability_snapshots/{marketId}/**
// - /resolutions/{resolutionId}
// - /shadow_scores/{marketId}/**
// - /run_contexts/{runContextId}
//
// ============================================================
//# sourceMappingURL=index.js.map