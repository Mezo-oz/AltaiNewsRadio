/**
 * Firebase Cloud Functions - Stripe Payment Integration + Unified Ingestion
 * Updated for Firebase Functions v2
 */

import * as admin from 'firebase-admin';
import { onCall, onRequest, HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import Stripe from 'stripe';

// Initialize Firebase Admin
admin.initializeApp({
  projectId: process.env.GCLOUD_PROJECT,
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});
const db = admin.database();

// Define secrets
const stripeSecretKey = defineSecret('STRIPE_SECRET_KEY');
const stripeWebhookSecret = defineSecret('STRIPE_WEBHOOK_SECRET');
const stripePriceMonthly = defineSecret('STRIPE_PRICE_MONTHLY');
const stripePriceAnnual = defineSecret('STRIPE_PRICE_ANNUAL');

// ============================================
// TYPES
// ============================================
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

// ============================================
// HELPER: Get Stripe instance (lazy init)
// ============================================
function getStripe(): Stripe {
  return new Stripe(process.env.STRIPE_SECRET_KEY || '');
}

// ============================================
// CREATE CHECKOUT SESSION
// ============================================
export const createCheckoutSession = onCall(
  { 
    secrets: [stripeSecretKey, stripePriceMonthly, stripePriceAnnual],
    cors: true 
  },
  async (request: CallableRequest<CheckoutSessionData>) => {
    // Verify user is authenticated
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Must be logged in to subscribe');
    }

    const { plan, successUrl, cancelUrl } = request.data;

    if (!plan || !['monthly', 'annual'].includes(plan)) {
      throw new HttpsError('invalid-argument', 'Invalid plan. Must be "monthly" or "annual"');
    }

    const priceId = plan === 'monthly' 
      ? process.env.STRIPE_PRICE_MONTHLY 
      : process.env.STRIPE_PRICE_ANNUAL;

    if (!priceId) {
      throw new HttpsError('internal', 'Price not configured');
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
    } catch (error: any) {
      console.error('Error creating checkout session:', error);
      throw new HttpsError('internal', error.message);
    }
  }
);

// ============================================
// CREATE CUSTOMER PORTAL SESSION
// ============================================
export const createPortalSession = onCall(
  { 
    secrets: [stripeSecretKey],
    cors: true 
  },
  async (request: CallableRequest<PortalSessionData>) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Must be logged in');
    }

    const uid = request.auth.uid;
    const { returnUrl } = request.data;
    const stripe = getStripe();

    try {
      const userSnapshot = await db.ref(`users/${uid}/stripeCustomerId`).once('value');
      const customerId = userSnapshot.val();

      if (!customerId) {
        throw new HttpsError('failed-precondition', 'No subscription found');
      }

      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl || 'https://anrtestmap.web.app/account',
      });

      return { url: session.url };
    } catch (error: any) {
      console.error('Error creating portal session:', error);
      throw new HttpsError('internal', error.message);
    }
  }
);

// ============================================
// STRIPE WEBHOOK - Handles payment events
// ============================================
export const stripeWebhook = onRequest(
  { 
    secrets: [stripeSecretKey, stripeWebhookSecret],
    cors: false // Webhooks don't need CORS
  },
  async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!sig || !webhookSecret) {
      console.error('Missing signature or webhook secret');
      res.status(400).send('Missing signature');
      return;
    }

    const stripe = getStripe();
    let event: Stripe.Event;

    try {
      // Verify webhook signature - CRITICAL for security!
      event = stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret);
    } catch (err: any) {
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
          const session = event.data.object as Stripe.Checkout.Session;
          await handleCheckoutComplete(session);
          break;
        }

        case 'customer.subscription.created':
        case 'customer.subscription.updated': {
          const subscription = event.data.object as Stripe.Subscription;
          await handleSubscriptionUpdate(subscription);
          break;
        }

        case 'customer.subscription.deleted': {
          const subscription = event.data.object as Stripe.Subscription;
          await handleSubscriptionCanceled(subscription);
          break;
        }

        case 'invoice.payment_failed': {
          const invoice = event.data.object as Stripe.Invoice;
          await handlePaymentFailed(invoice);
          break;
        }

        default:
          console.log(`Unhandled event type: ${event.type}`);
      }

      res.status(200).json({ received: true });
    } catch (error) {
      console.error('Error processing webhook:', error);
      res.status(500).send('Webhook processing failed');
    }
  }
);

// ============================================
// WEBHOOK HANDLERS
// ============================================

async function handleCheckoutComplete(session: Stripe.Checkout.Session) {
  const uid = session.metadata?.firebaseUID;
  const plan = session.metadata?.plan || 'monthly';

  if (!uid) {
    console.error('No firebaseUID in session metadata');
    return;
  }

  console.log(`Checkout completed for user ${uid}, plan: ${plan}`);
  // Subscription will be updated via subscription.created event
}

async function handleSubscriptionUpdate(subscription: Stripe.Subscription) {
  const uid = subscription.metadata?.firebaseUID;

  if (!uid) {
    // Try to find user by customer ID
    const customerId = subscription.customer as string;
    const usersSnapshot = await db.ref('users').orderByChild('stripeCustomerId').equalTo(customerId).once('value');

    if (!usersSnapshot.exists()) {
      console.error('Could not find user for subscription:', subscription.id);
      return;
    }

    const users = usersSnapshot.val();
    const foundUid = Object.keys(users)[0];
    await updateUserSubscription(foundUid, subscription);
  } else {
    await updateUserSubscription(uid, subscription);
  }
}

async function updateUserSubscription(uid: string, subscription: Stripe.Subscription) {
  const status = subscription.status;
  const plan = subscription.metadata?.plan || 'monthly';
  const currentPeriodEnd = (subscription.items.data[0]?.current_period_end ?? 0) * 1000; // Convert to milliseconds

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

async function handleSubscriptionCanceled(subscription: Stripe.Subscription) {
  const customerId = subscription.customer as string;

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

async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const customerId = invoice.customer as string;

  const usersSnapshot = await db.ref('users').orderByChild('stripeCustomerId').equalTo(customerId).once('value');

  if (!usersSnapshot.exists()) {
    console.error('Could not find user for failed payment');
    return;
  }

  const users = usersSnapshot.val();
  const uid = Object.keys(users)[0];

  await db.ref(`users/${uid}/subscription`).update({
    status: 'past_due',
    lastPaymentError: invoice.last_finalization_error?.message || 'Payment failed',
    updatedAt: Date.now(),
  });

  console.log(`Payment failed for user ${uid}`);
}

// ============================================
// ADMIN: Manually grant/revoke subscription
// ============================================
export const adminSetSubscription = onCall(
  { cors: true },
  async (request: CallableRequest<AdminSubscriptionData>) => {
    // Verify caller is admin
    if (!request.auth?.token.admin) {
      throw new HttpsError('permission-denied', 'Must be admin');
    }

    const { uid, status, plan } = request.data;

    if (!uid || !status) {
      throw new HttpsError('invalid-argument', 'Missing uid or status');
    }

    await db.ref(`users/${uid}/subscription`).set({
      status: status,
      plan: plan || 'manual',
      grantedBy: request.auth.uid,
      updatedAt: Date.now(),
    });

    return { success: true };
  }
);

// ============================================
// UNIFIED INGESTION SYSTEM (NEW)
// Replaces: scheduled-ingestion, full-text-ingestion, isw-audit ingestion
// ============================================
export {
  // HTTP endpoints
  ingest,
  testExtract,
  ingestionStatus,
  systemHealth,
  sourceHealthStatus,
  
  // Schedulers (ALL MUST BE EXPORTED TO DEPLOY)
  scheduledWireIngestion,
  scheduledNewsIngestion,
  scheduledAnalysisIngestion,
  scheduledTelegramIngestion,
  scheduledMtprotoIngestion,
  scheduledHealthCheck
} from './modules/unified-ingestion/index';

// ============================================
// ASSESSMENTS V3 (NEW)
// Replaces: deepAssessmentV2 (which used 200-char snippets)
// ============================================
export {
  getDeepAssessmentV3,
  batchDeepAssessV3,
  auditAssessment
} from './modules/deep-assessment-v3';

// ============================================
// ISW AUDIT - Keep for historical verification
// ============================================
export {
  auditISW,
  verifyISWQuality,
  fullBackfillISW  // Keep for one-time backfills if needed
} from './modules/isw-audit';

export { 
  parsePost, 
  parseTelegramPost,
  telegramWebhook 
} from './parse-post';

export { 
  anchorAssessment 
} from './modules/anchorAssessment';

export { 
  verifyAssessmentProofs, 
  verifyProofsManual, 
  getProofStatus 
} from './modules/verifyAssessmentProof';

export {
  createFeature,
  updateFeature,
  deleteFeature,
  getFeatureDetails,
  getAuditLogs
} from './editor-endpoints';

export {
  weeklyNewsletter
} from './newsletter/weeklyNewsletter'

export { unsubscribe
} from './newsletter/unsubscribe'

export {backfillUsersToFirestore

} from './backfill-users'

export { onUserCreated, onUserDeleted } from './auth-triggers';

export {
  telegramPrimaryIngest,
  telegramPrimaryManual,
  telegramPrimaryHealth,
  telegramPrimaryPackets,
} from './modules/telegram-primary';

export { parseTelegramProxy } from './modules/parse-telegram-proxy';


export * from "./api/registries/regions";
export * from "./api/registries/topics";
export * from "./api/registries/indicators";
export * from "./api/registries/sources";

export { getApiMeta } from "./api/handlers/meta";
export { getBridgeStatus } from "./api/handlers/bridgeStatus";
export { evaluateBridgeManual } from "./api/handlers/evaluateBridgeManual";

// ============================================================
// ADD TO src/index.ts
// ============================================================

// Add these exports at the bottom of index.ts:

// ============================================================
// RESOLUTION MODULE (V1.1)
// Replaces: modules/resolutions.ts (keep old module for transition)
// ============================================================
export {
  scheduledResolutionPoll,
  pollResolutionsManual,
  resolveMarketManual
} from './modules/resolution';

// ============================================================
// SHADOW SCORING MODULE (V1.1)
// New: read-only performance metrics
// ============================================================
export {
  scheduledShadowScoring,
  runShadowScoringManual,
  getShadowScoringStatus
} from './modules/shadowScores';

// Controller (V1.1)
export { getSystemReadiness } from "./controllers/readinessController";

// Invariant Monitoring (V1.1)
export { scheduledInvariantMonitor } from "./controllers/invariantMonitor";

// Region Readiness (V1.1)
export { getRegionReadiness } from "./controllers/regionReadinessController";

// API Keys Admin
export { createApiKey, revokeApiKey } from "./api/keys/adminApiKeys";

export { getPromotionEligibility } from "./controllers/promotion/promotionController";

export { scheduledTelegramAttestation } from './modules/attestation/scheduledTelegramAttestation';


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
