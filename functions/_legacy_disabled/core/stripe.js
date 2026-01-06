// functions/stripe.js - Stripe payment and subscription functions
// Handles checkout, webhooks, subscription status, and customer portal

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { admin, getDb, setCorsHeaders, cachedGet, cacheInvalidate } = require('./utils');

// ═══════════════════════════════════════════════════════════════
// CREATE CHECKOUT SESSION
// ═══════════════════════════════════════════════════════════════
exports.createCheckoutSession = onRequest({
  secrets: ["STRIPE_SECRET_KEY"],
  cors: true,
  memory: "256MiB",
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const stripeClient = require('stripe')(process.env.STRIPE_SECRET_KEY);
    
    // Get user ID from Firebase Auth token (optional but recommended)
    let userId = null;
    let userEmail = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        userId = decodedToken.uid;
        userEmail = decodedToken.email;
      } catch (e) {
        logger.warn('Could not verify auth token:', e.message);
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
    
    logger.info(`Checkout session created: ${session.id} for user ${userId || 'anonymous'}`);
    
    return res.json({ 
      sessionId: session.id,
      url: session.url 
    });
    
  } catch (error) {
    logger.error('Checkout session error:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// STRIPE WEBHOOK HANDLER
// ═══════════════════════════════════════════════════════════════
exports.stripeWebhook = onRequest({
  secrets: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  memory: "256MiB",
}, async (req, res) => {
  const stripeClient = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const sig = req.headers['stripe-signature'];
  
  let event;
  
  try {
    // Verify webhook signature
    event = stripeClient.webhooks.constructEvent(
      req.rawBody,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    logger.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  
  const db = getDb();
  
  // Handle the event
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const customerId = session.customer;
      const firebaseUserId = session.metadata?.firebaseUserId;
      const customerEmail = session.customer_details?.email || session.customer_email;
      
      logger.info(`✅ Checkout completed for customer ${customerId}, user ${firebaseUserId}`);
      
      // Save subscription to Firebase
      if (firebaseUserId && firebaseUserId !== 'anonymous') {
        await db.ref(`users/${firebaseUserId}/subscription`).set({
          status: 'active',
          stripeCustomerId: customerId,
          subscriptionId: session.subscription,
          plan: 'premium',
          email: customerEmail,
          startedAt: Date.now(),
        });
        logger.info(`✅ Subscription saved for user ${firebaseUserId}`);
      }
      
      // Also save by customer ID for webhook lookups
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
        await db.ref(`users/${customerData.firebaseUserId}/subscription/status`).set(status);
        // Invalidate subscription cache
        await cacheInvalidate(`subscription:${customerData.firebaseUserId}`);
        logger.info(`Updated status for user ${customerData.firebaseUserId}`);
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
exports.checkSubscription = onRequest({
  cors: true,
  minInstances: 1
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.json({ isPremium: false, reason: 'not_authenticated' });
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
      return res.json({ isPremium: false, reason: 'no_subscription' });
    }
    
    const isPremium = subscription.status === 'active';
    
    return res.json({
      isPremium,
      status: subscription.status,
      plan: subscription.plan,
      startedAt: subscription.startedAt,
    });
    
  } catch (error) {
    logger.error('Check subscription error:', error);
    return res.json({ isPremium: false, reason: 'error' });
  }
});

// ═══════════════════════════════════════════════════════════════
// CUSTOMER PORTAL (for managing subscription)
// ═══════════════════════════════════════════════════════════════
exports.createPortalSession = onRequest({
  secrets: ["STRIPE_SECRET_KEY"],
  cors: true,
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const stripeClient = require('stripe')(process.env.STRIPE_SECRET_KEY);
    
    // Get user
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(token);
    const userId = decodedToken.uid;
    
    // Get Stripe customer ID
    const db = getDb();
    const subSnap = await db.ref(`users/${userId}/subscription`).once('value');
    const subscription = subSnap.val();
    
    if (!subscription?.stripeCustomerId) {
      return res.status(400).json({ error: 'No subscription found' });
    }
    
    // Create portal session
    const portalSession = await stripeClient.billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      return_url: 'https://altainewsrad.io/',
    });
    
    return res.json({ url: portalSession.url });
    
  } catch (error) {
    logger.error('Portal session error:', error);
    return res.status(500).json({ error: error.message });
  }
});
