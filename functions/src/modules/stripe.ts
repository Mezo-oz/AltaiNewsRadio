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

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { getDb, setCorsHeaders, cachedGet, cacheInvalidate } from '../utils';

// Secrets
const STRIPE_SECRET_KEY = defineSecret('STRIPE_SECRET_KEY');
const STRIPE_WEBHOOK_SECRET = defineSecret('STRIPE_WEBHOOK_SECRET');

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// ═══════════════════════════════════════════════════════════════
// CREATE CHECKOUT SESSION
// ═══════════════════════════════════════════════════════════════
export const createCheckoutSession = onRequest({
  secrets: [STRIPE_SECRET_KEY],
  cors: true,
  memory: "256MiB",
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const stripeClient = require('stripe')(STRIPE_SECRET_KEY.value());
    
    // Get user ID from Firebase Auth token (optional but recommended)
    let userId: string | null = null;
    let userEmail: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        userId = decodedToken.uid;
        userEmail = decodedToken.email || null;
      } catch (e: any) {
        logger.warn('Could not verify auth token:', e.message);
      }
    }
    
    // Create Stripe checkout session
    const sessionConfig: any = {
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
    
    logger.info(`Checkout session created: ${session.id} for user ${userId || 'anonymous'}`);
    
    res.json({ 
      sessionId: session.id,
      url: session.url 
    });
    
  } catch (error: any) {
    logger.error('Checkout session error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// STRIPE WEBHOOK HANDLER
// ═══════════════════════════════════════════════════════════════
export const stripeWebhook = onRequest({
  secrets: [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET],
  memory: "256MiB",
}, async (req, res) => {
  const stripeClient = require('stripe')(STRIPE_SECRET_KEY.value());
  const sig = req.headers['stripe-signature'];
  
  let event;
  
  try {
    // Verify webhook signature
    event = stripeClient.webhooks.constructEvent(
      req.rawBody,
      sig,
      STRIPE_WEBHOOK_SECRET.value()
    );
  } catch (err: any) {
    logger.error('Webhook signature verification failed:', err.message);
    res.status(400).send(`Webhook Error: ${err.message}`);
    return;
  }
  
  const db = getDb();
  
  // Handle the event
  switch (event.type) {
    case 'checkout.session.completed': {
  const session = event.data.object;
  const customerId = session.customer;
  const firebaseUserId = session.metadata?.firebaseUserId;
  const customerEmail = session.customer_details?.email || session.customer_email;

  const subscription = await stripeClient.subscriptions.retrieve(
    session.subscription
  );

  const price = subscription.items.data[0].price;
  const tier = price.metadata?.tier;
  const monthlyQuota = price.metadata?.monthly_quota
    ? Number(price.metadata.monthly_quota)
    : null;

  logger.info(`✅ Checkout completed for customer ${customerId}, user ${firebaseUserId}`);

  if (firebaseUserId && firebaseUserId !== 'anonymous') {
    if (tier?.startsWith('api_')) {
      // API SUBSCRIPTION
      await db.ref(`users/${firebaseUserId}/subscriptions/api`).set({
        tier,
        status: 'active',
        monthlyQuota,
        stripeCustomerId: customerId,
        subscriptionId: session.subscription,
        startedAt: Date.now(),
      });
    } else {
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

    logger.info(`✅ Subscription saved for user ${firebaseUserId}`);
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
      
      logger.info(`Subscription updated: ${customerId} → ${status}`);
      
      // Find user by Stripe customer ID
      const customerSnap = await db.ref(`stripeCustomers/${customerId}`).once('value');
      const customerData = customerSnap.val();
      
      if (customerData?.firebaseUserId) {
        const uid = customerData.firebaseUserId;
        const updates: any = {};

        updates[`users/${uid}/subscription/status`] = status;
        updates[`users/${uid}/subscriptions/api/status`] = status;

        await db.ref().update(updates);

        // Invalidate subscription cache
        await cacheInvalidate(`subscription:${uid}`);
        logger.info(`Updated status for user ${uid}`);
      }
      break;
    }
    
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      const customerId = subscription.customer;
      
      logger.info(`Subscription cancelled: ${customerId}`);
      
      // Find user by Stripe customer ID
      const customerSnap = await db.ref(`stripeCustomers/${customerId}`).once('value');
      const customerData = customerSnap.val();
      
      if (customerData?.firebaseUserId) {
        await db.ref(`users/${customerData.firebaseUserId}/subscription`).update({
          status: 'cancelled',
          cancelledAt: Date.now(),
        });
        // Invalidate subscription cache
        await cacheInvalidate(`subscription:${customerData.firebaseUserId}`);
        logger.info(`Marked cancelled for user ${customerData.firebaseUserId}`);
      }
      break;
    }
    
    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      logger.warn(`Payment failed for customer ${invoice.customer}`);
      
      // Find user and update status
      const customerSnap = await db.ref(`stripeCustomers/${invoice.customer}`).once('value');
      const customerData = customerSnap.val();
      
      if (customerData?.firebaseUserId) {
        await db.ref(`users/${customerData.firebaseUserId}/subscription`).update({
          status: 'past_due',
          lastPaymentFailed: Date.now(),
        });
      }
      break;
    }
    
    default:
      logger.info(`Unhandled event type: ${event.type}`);
  }
  
  res.json({ received: true });
});

// ═══════════════════════════════════════════════════════════════
// CHECK SUBSCRIPTION STATUS
// ═══════════════════════════════════════════════════════════════
export const checkSubscription = onRequest({
  cors: true,
  minInstances: 1
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    // CORRECT: Get auth from header like original JS
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      // CORRECT FIELD NAME: isPremium (not subscribed)
      res.json({ isPremium: false, reason: 'not_authenticated' });
      return;
    }
    
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(token);
    const userId = decodedToken.uid;
    
    // Check subscription with caching (5 min TTL)
    const subscription = await cachedGet(
      `subscription:${userId}`,
      async () => {
        const db = getDb();
        const subSnap = await db.ref(`users/${userId}/subscription`).once('value');
        return subSnap.val();
      },
      300 // 5 minutes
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
    
  } catch (error: any) {
    logger.error('Check subscription error:', error);
    res.json({ isPremium: false, reason: 'error' });
  }
});

// ═══════════════════════════════════════════════════════════════
// CUSTOMER PORTAL (for managing subscription)
// ═══════════════════════════════════════════════════════════════
export const createPortalSession = onRequest({
  secrets: [STRIPE_SECRET_KEY],
  cors: true,
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const stripeClient = require('stripe')(STRIPE_SECRET_KEY.value());
    
    // CORRECT: Get user from auth header like original JS
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(token);
    const userId = decodedToken.uid;
    
    // Get Stripe customer ID
    const db = getDb();
    const subSnap = await db.ref(`users/${userId}/subscription`).once('value');
    const subscription = subSnap.val();
    
    if (!subscription?.stripeCustomerId) {
      res.status(400).json({ error: 'No subscription found' });
      return;
    }
    
    // Create portal session
    const portalSession = await stripeClient.billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      return_url: 'https://altainewsrad.io/',
    });
    
    res.json({ url: portalSession.url });
    
  } catch (error: any) {
    logger.error('Portal session error:', error);
    res.status(500).json({ error: error.message });
  }
});
