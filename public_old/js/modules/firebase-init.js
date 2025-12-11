/**
 * Firebase Module
 * Initialization and authentication
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getDatabase, ref, get, onValue, push, set, query, orderByChild, limitToLast } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';
import { getStorage, ref as storageRef, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { firebaseConfig } from './config.js';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const storage = getStorage(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Re-export Firebase functions for convenience
export { ref, get, onValue, push, set, query, orderByChild, limitToLast };
export { storageRef, getDownloadURL };

// Current user state
let currentUser = null;
let userSubscription = null;

/**
 * Get current user
 */
export function getCurrentUser() {
  return currentUser;
}

/**
 * Get user subscription status
 */
export function getUserSubscription() {
  return userSubscription;
}

/**
 * Check if user has premium access
 */
export function isPremiumUser() {
  return userSubscription?.status === 'active' || userSubscription?.status === 'trialing';
}

/**
 * Sign in with Google
 */
export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error('Google sign in error:', error);
    throw error;
  }
}

/**
 * Sign in with email/password
 */
export async function signInWithEmail(email, password) {
  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result.user;
  } catch (error) {
    console.error('Email sign in error:', error);
    throw error;
  }
}

/**
 * Sign up with email/password
 */
export async function signUpWithEmail(email, password) {
  try {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    return result.user;
  } catch (error) {
    console.error('Sign up error:', error);
    throw error;
  }
}

/**
 * Sign out
 */
export async function handleSignOut() {
  try {
    await signOut(auth);
    currentUser = null;
    userSubscription = null;
  } catch (error) {
    console.error('Sign out error:', error);
    throw error;
  }
}

/**
 * Listen for auth state changes
 */
export function onAuthChange(callback) {
  return onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    
    if (user) {
      // Fetch subscription status
      try {
        const subSnap = await get(ref(db, `users/${user.uid}/subscription`));
        userSubscription = subSnap.val();
      } catch (err) {
        console.warn('Could not fetch subscription:', err);
        userSubscription = null;
      }
    } else {
      userSubscription = null;
    }
    
    callback(user, userSubscription);
  });
}

/**
 * Resolve Firebase Storage URL
 */
export async function resolveFlagUrl(path) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  try {
    const sRef = storageRef(storage, path);
    return await getDownloadURL(sRef);
  } catch {
    return null;
  }
}
