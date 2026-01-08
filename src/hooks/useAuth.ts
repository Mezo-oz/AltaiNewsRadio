import { useState, useEffect, useCallback } from 'react';
import { 
  getAuth, 
  onAuthStateChanged, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  User
} from 'firebase/auth';
import { ref, onValue } from 'firebase/database';
import { db } from '../lib/firebase';
import { ensureUserRecord, deriveRoleFromSubscription } from '../lib/userService';
import type { CanonicalUser } from '../types/user';

// ═══════════════════════════════════════════════════════════════════════════════
// V1 CANONICAL USER ENFORCEMENT: UserProfile reads ONLY from /users/{uid}
// Legacy /profile/* path has been REMOVED - see V1_HARD_CANONICAL_RESET.md
// ═══════════════════════════════════════════════════════════════════════════════
export interface UserProfile {
  uid: string;
  email: string | null;
  /** 
   * Username from canonical record at /users/{uid}
   * This is the ONLY display name field - do NOT use displayName
   */
  username: string;
  /** 
   * @deprecated LEGACY - mapped to username for backwards compat
   * New code should use `username` exclusively
   */
  displayName: string | null;
  /** User role from canonical record */
  role: 'free' | 'pro';
  /** Admin/ops flags from canonical record */
  flags: {
    admin: boolean;
    ops?: boolean;
    beta?: boolean;
  };
  subscription: {
    status: 'active' | 'inactive' | 'canceled' | 'past_due' | 'trialing' | 'free';
    plan: 'monthly' | 'annual' | 'manual' | 'free';
    currentPeriodEnd?: number;
    cancelAtPeriodEnd?: boolean;
    createdAt?: number;
  } | null;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 EMAIL VERIFICATION: Track verification status
  // ═══════════════════════════════════════════════════════════════════════════════
  const [emailVerified, setEmailVerified] = useState<boolean>(false);

  const auth = getAuth();

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      
      // ═══════════════════════════════════════════════════════════════════════════
      // V1 EMAIL VERIFICATION: Update verification status on auth state change
      // ═══════════════════════════════════════════════════════════════════════════
      setEmailVerified(firebaseUser?.emailVerified ?? false);
      
      if (firebaseUser) {
        // ═══════════════════════════════════════════════════════════════════════════
        // V1 IDENTITY FIX: Ensure canonical user record exists (lazy backfill)
        // This creates /users/{uid} for existing Auth users on their next login
        // ═══════════════════════════════════════════════════════════════════════════
        try {
          await ensureUserRecord(
            firebaseUser.uid,
            firebaseUser.email || '',
            firebaseUser.emailVerified
          );
        } catch (err) {
          console.error('[Auth] Failed to ensure user record:', err);
          // Continue anyway - we'll fall back to Auth-only data
        }
        
        // ═══════════════════════════════════════════════════════════════════════════
        // V1 IDENTITY FIX: Listen to canonical user record at /users/{uid}
        // This is the source of truth for username, role, flags
        // ═══════════════════════════════════════════════════════════════════════════
        const userRef = ref(db, `users/${firebaseUser.uid}`);
        
        const unsubscribeDb = onValue(userRef, (snapshot) => {
          const data = snapshot.val() as CanonicalUser | null;
          
          // ═══════════════════════════════════════════════════════════════════════════
          // V1 CANONICAL USER ENFORCEMENT:
          // - ONLY read from /users/{uid} canonical record
          // - Do NOT fall back to Auth displayName
          // - If record missing, ensureUserRecord() should have created it
          // ═══════════════════════════════════════════════════════════════════════════
          if (data) {
            // Build profile from canonical record ONLY
            const role = data.role || deriveRoleFromSubscription(data.subscription);
            
            setProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              // V1: Username comes ONLY from canonical record
              username: data.username || 'User',
              displayName: data.username || null, // Deprecated, maps to username
              role,
              flags: data.flags || { admin: false },
              subscription: data.subscription || null,
            });
          } else {
            // ═══════════════════════════════════════════════════════════════════════════
            // V1: Record should exist (ensureUserRecord creates it)
            // If missing, show placeholder - do NOT read from Auth displayName
            // ═══════════════════════════════════════════════════════════════════════════
            console.warn('[Auth] Canonical record missing for user:', firebaseUser.uid);
            setProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              username: 'User', // Placeholder, NOT from Auth
              displayName: null, // V1: Never use Auth displayName
              role: 'free',
              flags: { admin: false },
              subscription: null,
            });
          }
          
          setLoading(false);
        }, (err) => {
          console.error('[Auth] Error fetching canonical user record:', err);
          // ═══════════════════════════════════════════════════════════════════════════
          // V1: On error, show placeholder - do NOT fall back to Auth data
          // ═══════════════════════════════════════════════════════════════════════════
          setProfile({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            username: 'User', // Placeholder, NOT from Auth
            displayName: null, // V1: Never use Auth displayName
            role: 'free',
            flags: { admin: false },
            subscription: null,
          });
          setLoading(false);
        });

        return () => unsubscribeDb();
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, [auth]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      
      // ═══════════════════════════════════════════════════════════════════════════
      // V1 EMAIL VERIFICATION: Update status after sign-in
      // User may have verified since last check
      // ═══════════════════════════════════════════════════════════════════════════
      setEmailVerified(result.user.emailVerified);
      
      return result.user;
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const signUp = async (email: string, password: string) => {
    setError(null);
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      
      // ═══════════════════════════════════════════════════════════════════════════
      // V1 EMAIL VERIFICATION: Send verification email immediately after signup
      // This is REQUIRED - user cannot access app until verified
      // ═══════════════════════════════════════════════════════════════════════════
      await sendEmailVerification(result.user);
      console.log('[Auth] Verification email sent to:', result.user.email);
      
      // Update local state (will be false for new signups)
      setEmailVerified(false);
      
      // provisioning handled by auth trigger
      return result.user;
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 EMAIL VERIFICATION: Resend verification email
  // Called from verification gate UI when user requests another email
  // ═══════════════════════════════════════════════════════════════════════════════
  const resendVerificationEmail = useCallback(async () => {
    setError(null);
    if (!user) {
      setError('No user signed in');
      throw new Error('No user signed in');
    }
    if (user.emailVerified) {
      // Already verified, just update state
      setEmailVerified(true);
      return;
    }
    try {
      await sendEmailVerification(user);
      console.log('[Auth] Verification email resent to:', user.email);
    } catch (err: any) {
      // Handle rate limiting gracefully
      if (err.code === 'auth/too-many-requests') {
        setError('Please wait a few minutes before requesting another email');
      } else {
        setError(err.message);
      }
      throw err;
    }
  }, [user]);
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 EMAIL VERIFICATION: Refresh verification status
  // Called to check if user has verified since last check (e.g., after clicking link)
  // ═══════════════════════════════════════════════════════════════════════════════
  const refreshEmailVerification = useCallback(async () => {
    if (!user) return false;
    try {
      // Force reload user from Firebase to get latest emailVerified status
      await user.reload();
      const refreshedUser = auth.currentUser;
      const verified = refreshedUser?.emailVerified ?? false;
      setEmailVerified(verified);
      return verified;
    } catch (err: any) {
      console.error('[Auth] Failed to refresh verification status:', err);
      return false;
    }
  }, [user, auth]);

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const resetPassword = async (email: string) => {
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 IDENTITY FIX: Role-based access control using canonical user record
  // ═══════════════════════════════════════════════════════════════════════════════
  
  // Check if user has active PAID subscription (for backwards compat)
  const isSubscribed = profile?.subscription?.status === 'active' || 
                       profile?.subscription?.status === 'trialing';

  // isPro = role is 'pro' (from canonical record)
  const isPro = profile?.role === 'pro';
  
  // isFree = role is 'free' or no profile
  const isFree = !profile || profile.role === 'free';
  
  // isAdmin = admin flag is true (from canonical record)
  const isAdmin = profile?.flags?.admin === true;
  
  // isOps = ops flag is true
  const isOps = profile?.flags?.ops === true;

  return {
    user,
    profile,
    loading,
    error,
    signIn,
    signUp,
    signOut,
    resetPassword,
    isSubscribed,
    isPro,
    isFree,
    isAdmin,
    isOps,
    isAuthenticated: !!user,
    // ═══════════════════════════════════════════════════════════════════════════════
    // V1 EMAIL VERIFICATION: Exported verification state and functions
    // ═══════════════════════════════════════════════════════════════════════════════
    emailVerified,
    resendVerificationEmail,
    refreshEmailVerification,
  };
}
