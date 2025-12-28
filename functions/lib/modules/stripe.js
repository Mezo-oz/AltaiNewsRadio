"use strict";
/**
 * Stripe Module
 *
 * Handles payments, subscriptions, and customer portal.
 *
 * CRITICAL: Response field names MUST match original JS:
 * - isPremium (not subscribed)
 * - plan (not tier)
 * - status
 * - startedAt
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPortalSession = exports.checkSubscription = exports.stripeWebhook = exports.createCheckoutSession = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const utils_1 = require("../utils");
// Secrets
const STRIPE_SECRET_KEY = (0, params_1.defineSecret)('STRIPE_SECRET_KEY');
const STRIPE_WEBHOOK_SECRET = (0, params_1.defineSecret)('STRIPE_WEBHOOK_SECRET');
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// ═══════════════════════════════════════════════════════════════
// CREATE CHECKOUT SESSION
// ═══════════════════════════════════════════════════════════════
exports.createCheckoutSession = (0, https_1.onRequest)({
    secrets: [STRIPE_SECRET_KEY],
    cors: true,
    memory: "256MiB",
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const stripeClient = require('stripe')(STRIPE_SECRET_KEY.value());
        // Get user ID from Firebase Auth token (optional but recommended)
        let userId = null;
        let userEmail = null;
        const authHeader = req.headers.authorization;
        if (authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer ')) {
            try {
                const token = authHeader.split('Bearer ')[1];
                const decodedToken = await admin.auth().verifyIdToken(token);
                userId = decodedToken.uid;
                userEmail = decodedToken.email || null;
            }
            catch (e) {
                firebase_functions_1.logger.warn('Could not verify auth token:', e.message);
            }
        }
        // Create Stripe checkout session
        const sessionConfig = {
            payment_method_types: ['card'],
            mode: 'subscription',
            line_items: [{
                    price: 'price_1Sa7MjGRTnn1Z2RERq6bM5kF',
                    quantity: 1,
                }],
            success_url: 'https://altainewsrad.io/?subscription=success',
            cancel_url: 'https://altainewsrad.io/?subscription=cancelled',
            metadata: {
                firebaseUserId: userId || 'anonymous',
            },
        };
        // Pre-fill email if available
        if (userEmail) {
            sessionConfig.customer_email = userEmail;
        }
        const session = await stripeClient.checkout.sessions.create(sessionConfig);
        firebase_functions_1.logger.info(`Checkout session created: ${session.id} for user ${userId || 'anonymous'}`);
        res.json({
            sessionId: session.id,
            url: session.url
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Checkout session error:', error);
        res.status(500).json({ error: error.message });
    }
});
// ═══════════════════════════════════════════════════════════════
// STRIPE WEBHOOK HANDLER
// ═══════════════════════════════════════════════════════════════
exports.stripeWebhook = (0, https_1.onRequest)({
    secrets: [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET],
    memory: "256MiB",
}, async (req, res) => {
    var _a, _b, _c, _d;
    const stripeClient = require('stripe')(STRIPE_SECRET_KEY.value());
    const sig = req.headers['stripe-signature'];
    let event;
    try {
        // Verify webhook signature
        event = stripeClient.webhooks.constructEvent(req.rawBody, sig, STRIPE_WEBHOOK_SECRET.value());
    }
    catch (err) {
        firebase_functions_1.logger.error('Webhook signature verification failed:', err.message);
        res.status(400).send(`Webhook Error: ${err.message}`);
        return;
    }
    const db = (0, utils_1.getDb)();
    // Handle the event
    switch (event.type) {
        case 'checkout.session.completed': {
            const session = event.data.object;
            const customerId = session.customer;
            const firebaseUserId = (_a = session.metadata) === null || _a === void 0 ? void 0 : _a.firebaseUserId;
            const customerEmail = ((_b = session.customer_details) === null || _b === void 0 ? void 0 : _b.email) || session.customer_email;
            const subscription = await stripeClient.subscriptions.retrieve(session.subscription);
            const price = subscription.items.data[0].price;
            const tier = (_c = price.metadata) === null || _c === void 0 ? void 0 : _c.tier;
            const monthlyQuota = ((_d = price.metadata) === null || _d === void 0 ? void 0 : _d.monthly_quota)
                ? Number(price.metadata.monthly_quota)
                : null;
            firebase_functions_1.logger.info(`✅ Checkout completed for customer ${customerId}, user ${firebaseUserId}`);
            if (firebaseUserId && firebaseUserId !== 'anonymous') {
                if (tier === null || tier === void 0 ? void 0 : tier.startsWith('api_')) {
                    // API SUBSCRIPTION
                    await db.ref(`users/${firebaseUserId}/subscriptions/api`).set({
                        tier,
                        status: 'active',
                        monthlyQuota,
                        stripeCustomerId: customerId,
                        subscriptionId: session.subscription,
                        startedAt: Date.now(),
                    });
                }
                else {
                    // UI SUBSCRIPTION (existing behavior)
                    await db.ref(`users/${firebaseUserId}/subscription`).set({
                        status: 'active',
                        stripeCustomerId: customerId,
                        subscriptionId: session.subscription,
                        plan: 'premium',
                        email: customerEmail,
                        startedAt: Date.now(),
                    });
                }
                firebase_functions_1.logger.info(`✅ Subscription saved for user ${firebaseUserId}`);
            }
            // Always store customer lookup
            await db.ref(`stripeCustomers/${customerId}`).set({
                firebaseUserId: firebaseUserId || null,
                email: customerEmail,
                subscriptionId: session.subscription,
                createdAt: Date.now(),
            });
            break;
        }
        case 'customer.subscription.updated': {
            const subscription = event.data.object;
            const customerId = subscription.customer;
            const status = subscription.status;
            firebase_functions_1.logger.info(`Subscription updated: ${customerId} → ${status}`);
            // Find user by Stripe customer ID
            const customerSnap = await db.ref(`stripeCustomers/${customerId}`).once('value');
            const customerData = customerSnap.val();
            if (customerData === null || customerData === void 0 ? void 0 : customerData.firebaseUserId) {
                const uid = customerData.firebaseUserId;
                const updates = {};
                updates[`users/${uid}/subscription/status`] = status;
                updates[`users/${uid}/subscriptions/api/status`] = status;
                await db.ref().update(updates);
                // Invalidate subscription cache
                await (0, utils_1.cacheInvalidate)(`subscription:${uid}`);
                firebase_functions_1.logger.info(`Updated status for user ${uid}`);
            }
            break;
        }
        case 'customer.subscription.deleted': {
            const subscription = event.data.object;
            const customerId = subscription.customer;
            firebase_functions_1.logger.info(`Subscription cancelled: ${customerId}`);
            // Find user by Stripe customer ID
            const customerSnap = await db.ref(`stripeCustomers/${customerId}`).once('value');
            const customerData = customerSnap.val();
            if (customerData === null || customerData === void 0 ? void 0 : customerData.firebaseUserId) {
                await db.ref(`users/${customerData.firebaseUserId}/subscription`).update({
                    status: 'cancelled',
                    cancelledAt: Date.now(),
                });
                // Invalidate subscription cache
                await (0, utils_1.cacheInvalidate)(`subscription:${customerData.firebaseUserId}`);
                firebase_functions_1.logger.info(`Marked cancelled for user ${customerData.firebaseUserId}`);
            }
            break;
        }
        case 'invoice.payment_failed': {
            const invoice = event.data.object;
            firebase_functions_1.logger.warn(`Payment failed for customer ${invoice.customer}`);
            // Find user and update status
            const customerSnap = await db.ref(`stripeCustomers/${invoice.customer}`).once('value');
            const customerData = customerSnap.val();
            if (customerData === null || customerData === void 0 ? void 0 : customerData.firebaseUserId) {
                await db.ref(`users/${customerData.firebaseUserId}/subscription`).update({
                    status: 'past_due',
                    lastPaymentFailed: Date.now(),
                });
            }
            break;
        }
        default:
            firebase_functions_1.logger.info(`Unhandled event type: ${event.type}`);
    }
    res.json({ received: true });
});
// ═══════════════════════════════════════════════════════════════
// CHECK SUBSCRIPTION STATUS
// ═══════════════════════════════════════════════════════════════
exports.checkSubscription = (0, https_1.onRequest)({
    cors: true,
    minInstances: 1
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        // CORRECT: Get auth from header like original JS
        const authHeader = req.headers.authorization;
        if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
            // CORRECT FIELD NAME: isPremium (not subscribed)
            res.json({ isPremium: false, reason: 'not_authenticated' });
            return;
        }
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        const userId = decodedToken.uid;
        // Check subscription with caching (5 min TTL)
        const subscription = await (0, utils_1.cachedGet)(`subscription:${userId}`, async () => {
            const db = (0, utils_1.getDb)();
            const subSnap = await db.ref(`users/${userId}/subscription`).once('value');
            return subSnap.val();
        }, 300 // 5 minutes
        );
        if (!subscription) {
            res.json({ isPremium: false, reason: 'no_subscription' });
            return;
        }
        const isPremium = subscription.status === 'active';
        // CORRECT FIELD NAMES: isPremium, plan (not subscribed, tier)
        res.json({
            isPremium,
            status: subscription.status,
            plan: subscription.plan,
            startedAt: subscription.startedAt,
            stripeCustomerId: subscription.stripeCustomerId || null,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Check subscription error:', error);
        res.json({ isPremium: false, reason: 'error' });
    }
});
// ═══════════════════════════════════════════════════════════════
// CUSTOMER PORTAL (for managing subscription)
// ═══════════════════════════════════════════════════════════════
exports.createPortalSession = (0, https_1.onRequest)({
    secrets: [STRIPE_SECRET_KEY],
    cors: true,
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const stripeClient = require('stripe')(STRIPE_SECRET_KEY.value());
        // CORRECT: Get user from auth header like original JS
        const authHeader = req.headers.authorization;
        if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
            res.status(401).json({ error: 'Not authenticated' });
            return;
        }
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        const userId = decodedToken.uid;
        // Get Stripe customer ID
        const db = (0, utils_1.getDb)();
        const subSnap = await db.ref(`users/${userId}/subscription`).once('value');
        const subscription = subSnap.val();
        if (!(subscription === null || subscription === void 0 ? void 0 : subscription.stripeCustomerId)) {
            res.status(400).json({ error: 'No subscription found' });
            return;
        }
        // Create portal session
        const portalSession = await stripeClient.billingPortal.sessions.create({
            customer: subscription.stripeCustomerId,
            return_url: 'https://altainewsrad.io/',
        });
        res.json({ url: portalSession.url });
    }
    catch (error) {
        firebase_functions_1.logger.error('Portal session error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=stripe.js.map