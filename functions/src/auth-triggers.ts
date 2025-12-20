/**
 * Auth Triggers - User Mirroring
 * 
 * Mirrors user data from RTDB (canonical) to Firestore (derived)
 * for use by newsletter scheduler and other backend workflows.
 * 
 * Uses v1 auth triggers (v2 doesn't support auth triggers yet)
 * 
 * RTDB remains the source of truth for:
 * - User accounts
 * - Subscriptions
 * - Stripe data
 * 
 * Firestore (anrai) is used for:
 * - Newsletter preferences
 * - Audit logs
 * - Scheduled job queries
 */

import * as functionsV1 from 'firebase-functions/v1';
import * as admin from 'firebase-admin';
import { getFirestore as getFs, Timestamp } from 'firebase-admin/firestore';
import * as crypto from 'crypto';

// Use the anrai Firestore database (not default)
function getFirestoreDb() {
  return getFs(admin.app(), 'anrai');
}

function getRtdb() {
  return admin.database();
}

/**
 * On user creation - create Firestore mirror doc
 */
export const onUserCreated = functionsV1.auth.user().onCreate(async (user) => {
  const uid = user.uid;
  const db = getFirestoreDb();
  
  console.log('[Auth] New user created:', uid);
  
  // Generate unsubscribe token
  const unsubscribeToken = crypto.randomUUID();
  
  // Create Firestore user doc with minimal fields
  await db.doc(`users/${uid}`).set({
    email: user.email || null,
    emailVerified: user.emailVerified || false,
    displayName: user.displayName || null,
    
    // Newsletter defaults to disabled
    newsletter: {
      enabled: false,
      frequency: 'weekly',
      regions: [],
      includeMapEvents: true,
      includeAssessments: false
    },
    
    // Premium status - synced from RTDB via webhook
    premiumActive: false,
    
    // Unsubscribe token for one-click unsubscribe
    unsubscribeToken,
    
    // Timestamps
    createdAt: Timestamp.now(),
    lastSeen: Timestamp.now()
  }, { merge: true });
  
  console.log('[Auth] Created Firestore mirror for:', uid);
});

/**
 * On user deletion - clean up Firestore mirror
 */
export const onUserDeleted = functionsV1.auth.user().onDelete(async (user) => {
  const uid = user.uid;
  const db = getFirestoreDb();
  
  console.log('[Auth] User deleted:', uid);
  
  // Delete Firestore mirror
  await db.doc(`users/${uid}`).delete();
  
  console.log('[Auth] Deleted Firestore mirror for:', uid);
});

/**
 * Sync premium status from RTDB to Firestore
 * Call this from stripeWebhook after subscription updates
 */
export async function syncPremiumStatus(uid: string): Promise<void> {
  const db = getFirestoreDb();
  const rtdb = getRtdb();
  
  try {
    // Read from RTDB (canonical source)
    const snapshot = await rtdb.ref(`users/${uid}/subscription`).once('value');
    const subscription = snapshot.val();
    
    const premiumActive = subscription?.status === 'active';
    
    // Update Firestore mirror with merge to preserve other fields
    await db.doc(`users/${uid}`).set({
      premiumActive,
      subscription: {
        status: subscription?.status || 'inactive',
        plan: subscription?.plan || null,
        currentPeriodEnd: subscription?.currentPeriodEnd || null
      },
      lastSyncedAt: Timestamp.now()
    }, { merge: true });
    
    console.log('[Sync] Premium status synced for:', uid, premiumActive);
  } catch (error) {
    console.error('[Sync] Failed to sync premium status:', error);
  }
}