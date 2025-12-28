/**
 * Auth Hook
 * 
 * Manages Firebase authentication state.
 * Fail closed - throws on unauthorized access.
 */

import { useState, useEffect } from 'react';
import {
  User,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { ALLOWED_EDITOR_UIDS } from '../lib/config';

export interface AuthState {
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    isAdmin: false,
    loading: true,
    error: null,
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setState({ user: null, isAdmin: false, loading: false, error: null });
        return;
      }

      // Check UID allowlist
      if (!ALLOWED_EDITOR_UIDS.has(user.uid)) {
        console.warn('🚨 Unauthorized editor access attempt:', user.uid);
        setState({
          user: null,
          isAdmin: false,
          loading: false,
          error: 'Not authorized',
        });
        return;
      }

      // Check admin claim
      try {
        const token = await user.getIdTokenResult();
        if (!token.claims.admin) {
          console.warn('[Editor] Access denied - not an admin');
          await firebaseSignOut(auth);
          setState({
            user: null,
            isAdmin: false,
            loading: false,
            error: 'Admin privileges required',
          });
          return;
        }

        // Store token for API calls
        const idToken = await user.getIdToken();
        sessionStorage.setItem('authToken', idToken);

        setState({
          user,
          isAdmin: true,
          loading: false,
          error: null,
        });
      } catch (err) {
        console.error('Auth error:', err);
        setState({
          user: null,
          isAdmin: false,
          loading: false,
          error: 'Authentication failed',
        });
      }
    });

    return () => unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      await signInWithEmailAndPassword(auth, email, password);
      // onAuthStateChanged will handle the rest
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign in failed';
      setState((s) => ({ ...s, loading: false, error: message }));
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    sessionStorage.removeItem('authToken');
  };

  return { ...state, signIn, signOut };
}
