/**
 * Firebase Module
 * 
 * Handles Firebase initialization and provides database/auth/storage access.
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getDatabase, ref, onValue, get, set, push, update } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js';
import { getAuth, onAuthStateChanged, signInWithPopup, signOut, GoogleAuthProvider } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { getStorage, ref as storageRef, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';
import { CONFIG } from '../config/index.js';

// Initialize Firebase
const app = initializeApp(CONFIG.firebase);
const db = getDatabase(app);
const auth = getAuth(app);
const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();

// Current user state
let currentUser = null;
let isAdmin = false;

// Auth state listeners
const authListeners = [];

/**
 * Subscribe to auth state changes
 */
export function onAuthChange(callback) {
  authListeners.push(callback);
  // Call immediately with current state
  callback(currentUser, isAdmin);
  return () => {
    const index = authListeners.indexOf(callback);
    if (index > -1) authListeners.splice(index, 1);
  };
}

/**
 * Initialize auth listener
 */
onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  
  if (user) {
    // Check admin status
    const adminSnap = await get(ref(db, `admins/${user.uid}`));
    isAdmin = adminSnap.exists() && adminSnap.val() === true;
  } else {
    isAdmin = false;
  }
  
  // Notify listeners
  authListeners.forEach(cb => cb(currentUser, isAdmin));
});

/**
 * Sign in with Google
 */
export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error('Sign in error:', error);
    throw error;
  }
}

/**
 * Sign out
 */
export async function signOutUser() {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Sign out error:', error);
    throw error;
  }
}

/**
 * Get current user
 */
export function getCurrentUser() {
  return currentUser;
}

/**
 * Check if current user is admin
 */
export function getIsAdmin() {
  return isAdmin;
}

/**
 * Subscribe to database path
 */
export function subscribe(path, callback) {
  const dbRef = ref(db, path);
  return onValue(dbRef, (snapshot) => {
    callback(snapshot.val());
  });
}

/**
 * Get data once from path
 */
export async function getData(path) {
  const snapshot = await get(ref(db, path));
  return snapshot.val();
}

/**
 * Set data at path
 */
export async function setData(path, data) {
  await set(ref(db, path), data);
}

/**
 * Push data to path (generates key)
 */
export async function pushData(path, data) {
  const newRef = push(ref(db, path));
  await set(newRef, data);
  return newRef.key;
}

/**
 * Update data at path
 */
export async function updateData(path, data) {
  await update(ref(db, path), data);
}

/**
 * Resolve storage URL
 */
export async function getStorageUrl(path) {
  try {
    const fileRef = storageRef(storage, path);
    return await getDownloadURL(fileRef);
  } catch (error) {
    console.error('Storage URL error:', error);
    return null;
  }
}

// Export raw Firebase instances for advanced use
export { app, db, auth, storage, ref, onValue, get, set, push, update };
