/**
 * EXAMPLE: Applying Subscription Enforcement to Existing Endpoint
 * 
 * This file shows how to update the checkSubscription endpoint and
 * add Pro-only endpoints using the new middleware.
 * 
 * Copy the relevant patterns into your actual endpoint files.
 */

import { onRequest, onCall } from 'firebase-functions/v2/https';
import { getDatabase } from 'firebase-admin/database';
import { getAuth } from 'firebase-admin/auth';
import { logger } from 'firebase-functions/v2';
import { 
  requireActiveSubscription, 
  checkActiveSubscription,
  withSubscriptionRequired,
  withCallableSubscriptionRequired
} from '../middleware/require-subscription';

// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLE 1: Update existing checkSubscription endpoint
// 
// This endpoint already exists - just update it to use the new helper
// ═══════════════════════════════════════════════════════════════════════════════

export const checkSubscriptionV2 = onRequest({
  cors: true,
  minInstances: 1
}, async (req, res) => {
  // Verify auth token
  const authHeader = req.headers.authorization;
  
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authorization header' });
    return;
  }
  
  const token = authHeader.split('Bearer ')[1];
  
  let uid: string;
  try {
    const decodedToken = await getAuth().verifyIdToken(token);
    uid = decodedToken.uid;
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }
  
  // Use the new authoritative check
  const subscriptionCheck = await checkActiveSubscription(uid);
  
  // Load full subscription data for response
  const db = getDatabase();
  const snapshot = await db.ref(`users/${uid}/subscription`).once('value');
  const subscription = snapshot.val();
  
  res.json({
    // Authoritative field - use this for access decisions
    isPremium: subscriptionCheck.authorized,
    
    // Informational fields
    status: subscription?.status || 'none',
    plan: subscription?.plan || 'free',
    startedAt: subscription?.startedAt,
    stripeCustomerId: subscription?.stripeCustomerId,
    currentPeriodEnd: subscription?.currentPeriodEnd,
    cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLE 2: Pro-only HTTP endpoint using middleware wrapper
// 
// The simplest way to protect an endpoint
// ═══════════════════════════════════════════════════════════════════════════════

export const premiumDeltas = onRequest({
  cors: true
}, withSubscriptionRequired('premium-deltas', async (req, res, uid) => {
  // uid is guaranteed to have active subscription
  // Middleware handled auth + subscription check
  
  const db = getDatabase();
  
  // Fetch premium delta data
  const deltasSnapshot = await db.ref('assessments/deltas').once('value');
  const deltas = deltasSnapshot.val() || {};
  
  res.json({
    success: true,
    uid,
    data: deltas
  });
}));

// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLE 3: Pro-only Callable function using wrapper
// ═══════════════════════════════════════════════════════════════════════════════

interface DeepAssessmentRequest {
  marketId: string;
  includeHistory?: boolean;
}

interface DeepAssessmentResponse {
  assessment: any;
  sources: any[];
  confidence: number;
}

export const deepAssessment = onCall<DeepAssessmentRequest>(
  withCallableSubscriptionRequired<DeepAssessmentRequest, DeepAssessmentResponse>(
    'deep-assessment',
    async (data, context, uid) => {
      // uid is guaranteed to have active subscription
      
      const { marketId, includeHistory } = data;
      
      if (!marketId) {
        throw new Error('marketId is required');
      }
      
      const db = getDatabase();
      
      // Fetch deep assessment data (Pro-only content)
      const assessmentSnapshot = await db.ref(`assessments/${marketId}`).once('value');
      const assessment = assessmentSnapshot.val();
      
      if (!assessment) {
        throw new Error('Assessment not found');
      }
      
      logger.info('[DeepAssessment] Served premium content', { uid, marketId });
      
      return {
        assessment: assessment.analysis,
        sources: assessment.sources || [],
        confidence: assessment.confidence || 0.5
      };
    }
  )
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLE 4: Manual check within existing function
// 
// Use this when you need more control over the flow
// ═══════════════════════════════════════════════════════════════════════════════

export const existingEndpointWithProFeature = onCall(async (data, context) => {
  // Basic auth check
  if (!context.auth?.uid) {
    throw new Error('Authentication required');
  }
  
  const uid = context.auth.uid;
  
  // Free tier: basic data
  const basicData = await fetchBasicData(data.id);
  
  // Check if user has Pro access (non-throwing version)
  const subscriptionCheck = await checkActiveSubscription(uid);
  
  if (subscriptionCheck.authorized) {
    // Pro tier: enhanced data
    const enhancedData = await fetchEnhancedData(data.id);
    
    return {
      ...basicData,
      premium: enhancedData,
      tier: 'pro'
    };
  }
  
  // Free tier response
  return {
    ...basicData,
    premium: null,
    tier: 'free',
    upgradePrompt: 'Upgrade to Pro for enhanced analysis'
  };
});

// Placeholder functions for example
async function fetchBasicData(id: string) {
  return { id, title: 'Basic Market Data' };
}

async function fetchEnhancedData(id: string) {
  return { id, analysis: 'Deep AI Analysis', sources: [] };
}