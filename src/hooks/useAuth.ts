import { useState, useEffect } from 'react';
import { 
  getAuth, 
  onAuthStateChanged, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  User
} from 'firebase/auth';
import { ref, onValue, set } from 'firebase/database';
import { db } from '../lib/firebase';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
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

  const auth = getAuth();

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      
      if (firebaseUser) {
        // Listen to user profile in database
        const userRef = ref(db, `users/${firebaseUser.uid}`);
        
        const unsubscribeDb = onValue(userRef, (snapshot) => {
          const data = snapshot.val();
          setProfile({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: data?.profile?.displayName || firebaseUser.displayName,
            subscription: data?.subscription || null,
          });
          setLoading(false);
        }, (err) => {
          console.error('Error fetching user profile:', err);
          setProfile({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName,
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
      
      // Update lastLogin timestamp
      await set(ref(db, `users/${result.user.uid}/lastLogin`), Date.now());
      
      return result.user;
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    setError(null);
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      const now = Date.now();
      
      // Create full user structure
      await set(ref(db, `users/${result.user.uid}`), {
        email: email,
        createdAt: now,
        lastLogin: now,
        profile: {
          displayName: displayName || email.split('@')[0],
          createdAt: now,
        },
        subscription: {
          status: 'free',
          plan: 'free',
          createdAt: now,
        },
      });

      return result.user;
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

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

  const updateProfile = async (displayName: string) => {
    if (!user) throw new Error('Not authenticated');
    
    try {
      await set(ref(db, `users/${user.uid}/profile/displayName`), displayName);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  // Check if user has active PAID subscription
  const isSubscribed = profile?.subscription?.status === 'active' || 
                       profile?.subscription?.status === 'trialing';

  // isPro = has paid plan (not free)
  const isPro = isSubscribed && profile?.subscription?.plan !== 'free';
  
  // isFree = explicitly free or no subscription
  const isFree = !profile?.subscription || 
                 profile?.subscription?.status === 'free' || 
                 profile?.subscription?.plan === 'free';

  return {
    user,
    profile,
    loading,
    error,
    signIn,
    signUp,
    signOut,
    resetPassword,
    updateProfile,
    isSubscribed,
    isPro,
    isFree,
    isAuthenticated: !!user,
  };
}
