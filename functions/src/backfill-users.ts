/**
 * Admin endpoint to backfill existing RTDB users to Firestore (anrai)
 * Run once after deploying auth triggers
 * 
 * Requires admin custom claim to execute.
 */

import { onRequest } from 'firebase-functions/v2/https';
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

export const backfillUsersToFirestore = onRequest(
  {
    memory: '512MiB',
    timeoutSeconds: 540
  },
  async (req, res) => {
    // Verify admin token
    const authHeader = req.headers.authorization;
if (!authHeader?.startsWith('Bearer ')) {
  res.status(401).json({ error: 'Missing authorization header' });
  return;
}

const token = authHeader.split('Bearer ')[1];

try {
  const decoded = await admin.auth().verifyIdToken(token);
  
  if (!decoded.admin) {
    res.status(403).json({ error: 'Admin only - requires admin custom claim' });
    return;
  }
  
  console.log('[Backfill] Started by admin:', decoded.uid);
} catch (error) {
  res.status(401).json({ error: 'Invalid token' });
  return;
}
    
    const db = getFirestoreDb();
    const rtdb = getRtdb();
    
    console.log('[Backfill] Starting user backfill to Firestore (anrai)...');
    
    try {
      const usersSnapshot = await rtdb.ref('users').once('value');
      const users = usersSnapshot.val() || {};
      
      let created = 0;
      let skipped = 0;
      let errors = 0;
      
      for (const [uid, userData] of Object.entries(users) as [string, any][]) {
        try {
          // Check if Firestore doc already exists
          const existingDoc = await db.doc(`users/${uid}`).get();
          
          if (existingDoc.exists) {
            skipped++;
            continue;
          }
          
          // Create Firestore mirror
          await db.doc(`users/${uid}`).set({
            email: userData.email || null,
            emailVerified: userData.emailVerified || false,
            displayName: userData.displayName || null,
            
            newsletter: {
              enabled: false,
              frequency: 'weekly',
              regions: [],
              includeMapEvents: true,
              includeAssessments: false
            },
            
            premiumActive: userData.subscription?.status === 'active',
            unsubscribeToken: crypto.randomUUID(),
            
            createdAt: Timestamp.now(),
            backfilledAt: Timestamp.now()
          });
          
          created++;
          
        } catch (error) {
          console.error('[Backfill] Error for user:', uid, error);
          errors++;
        }
      }
      
      const result = { 
        total: Object.keys(users).length, 
        created, 
        skipped, 
        errors 
      };
      
      console.log('[Backfill] Complete:', result);
      res.json({ success: true, ...result });
      
    } catch (error) {
      console.error('[Backfill] Failed:', error);
      res.status(500).json({ error: 'Backfill failed' });
    }
  }
);