"use strict";
/**
 * EXAMPLE: Applying Subscription Enforcement to Existing Endpoint
 *
 * This file shows how to update the checkSubscription endpoint and
 * add Pro-only endpoints using the new middleware.
 *
 * Copy the relevant patterns into your actual endpoint files.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.existingEndpointWithProFeature = exports.deepAssessment = exports.premiumDeltas = exports.checkSubscriptionV2 = void 0;
const https_1 = require("firebase-functions/v2/https");
const database_1 = require("firebase-admin/database");
const auth_1 = require("firebase-admin/auth");
const v2_1 = require("firebase-functions/v2");
const require_subscription_1 = require("../middleware/require-subscription");
// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLE 1: Update existing checkSubscription endpoint
// 
// This endpoint already exists - just update it to use the new helper
// ═══════════════════════════════════════════════════════════════════════════════
exports.checkSubscriptionV2 = (0, https_1.onRequest)({
    cors: true,
    minInstances: 1
}, async (req, res) => {
    // Verify auth token
    const authHeader = req.headers.authorization;
    if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
        res.status(401).json({ error: 'Missing authorization header' });
        return;
    }
    const token = authHeader.split('Bearer ')[1];
    let uid;
    try {
        const decodedToken = await (0, auth_1.getAuth)().verifyIdToken(token);
        uid = decodedToken.uid;
    }
    catch (error) {
        res.status(401).json({ error: 'Invalid token' });
        return;
    }
    // Use the new authoritative check
    const subscriptionCheck = await (0, require_subscription_1.checkActiveSubscription)(uid);
    // Load full subscription data for response
    const db = (0, database_1.getDatabase)();
    const snapshot = await db.ref(`users/${uid}/subscription`).once('value');
    const subscription = snapshot.val();
    res.json({
        // Authoritative field - use this for access decisions
        isPremium: subscriptionCheck.authorized,
        // Informational fields
        status: (subscription === null || subscription === void 0 ? void 0 : subscription.status) || 'none',
        plan: (subscription === null || subscription === void 0 ? void 0 : subscription.plan) || 'free',
        startedAt: subscription === null || subscription === void 0 ? void 0 : subscription.startedAt,
        stripeCustomerId: subscription === null || subscription === void 0 ? void 0 : subscription.stripeCustomerId,
        currentPeriodEnd: subscription === null || subscription === void 0 ? void 0 : subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription === null || subscription === void 0 ? void 0 : subscription.cancelAtPeriodEnd
    });
});
// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLE 2: Pro-only HTTP endpoint using middleware wrapper
// 
// The simplest way to protect an endpoint
// ═══════════════════════════════════════════════════════════════════════════════
exports.premiumDeltas = (0, https_1.onRequest)({
    cors: true
}, (0, require_subscription_1.withSubscriptionRequired)('premium-deltas', async (req, res, uid) => {
    // uid is guaranteed to have active subscription
    // Middleware handled auth + subscription check
    const db = (0, database_1.getDatabase)();
    // Fetch premium delta data
    const deltasSnapshot = await db.ref('assessments/deltas').once('value');
    const deltas = deltasSnapshot.val() || {};
    res.json({
        success: true,
        uid,
        data: deltas
    });
}));
exports.deepAssessment = (0, https_1.onCall)((0, require_subscription_1.withCallableSubscriptionRequired)('deep-assessment', async (data, context, uid) => {
    // uid is guaranteed to have active subscription
    const { marketId, includeHistory } = data;
    if (!marketId) {
        throw new Error('marketId is required');
    }
    const db = (0, database_1.getDatabase)();
    // Fetch deep assessment data (Pro-only content)
    const assessmentSnapshot = await db.ref(`assessments/${marketId}`).once('value');
    const assessment = assessmentSnapshot.val();
    if (!assessment) {
        throw new Error('Assessment not found');
    }
    v2_1.logger.info('[DeepAssessment] Served premium content', { uid, marketId });
    return {
        assessment: assessment.analysis,
        sources: assessment.sources || [],
        confidence: assessment.confidence || 0.5
    };
}));
// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLE 4: Manual check within existing function
// 
// Use this when you need more control over the flow
// ═══════════════════════════════════════════════════════════════════════════════
exports.existingEndpointWithProFeature = (0, https_1.onCall)(async (data, context) => {
    var _a;
    // Basic auth check
    if (!((_a = context.auth) === null || _a === void 0 ? void 0 : _a.uid)) {
        throw new Error('Authentication required');
    }
    const uid = context.auth.uid;
    // Free tier: basic data
    const basicData = await fetchBasicData(data.id);
    // Check if user has Pro access (non-throwing version)
    const subscriptionCheck = await (0, require_subscription_1.checkActiveSubscription)(uid);
    if (subscriptionCheck.authorized) {
        // Pro tier: enhanced data
        const enhancedData = await fetchEnhancedData(data.id);
        return Object.assign(Object.assign({}, basicData), { premium: enhancedData, tier: 'pro' });
    }
    // Free tier response
    return Object.assign(Object.assign({}, basicData), { premium: null, tier: 'free', upgradePrompt: 'Upgrade to Pro for enhanced analysis' });
});
// Placeholder functions for example
async function fetchBasicData(id) {
    return { id, title: 'Basic Market Data' };
}
async function fetchEnhancedData(id) {
    return { id, analysis: 'Deep AI Analysis', sources: [] };
}
//# sourceMappingURL=pro-endpoint-examples.js.map