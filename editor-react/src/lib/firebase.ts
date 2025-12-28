/**
 * Firebase Configuration
 * 
 * Single source of truth for Firebase initialization.
 * Used by all components that need Firebase access.
 */

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getStorage } from 'firebase/storage';

// ═══════════════════════════════════════════════════════════════
// FIREBASE CONFIG (DO NOT MODIFY)
// ═══════════════════════════════════════════════════════════════
const firebaseConfig = {
  apiKey: 'AIzaSyDUfNWgbPHmfyvWXYuGMRP8Gl9k9JCy0tQ',
  authDomain: 'anrtestmap.firebaseapp.com',
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com',
  projectId: 'anrtestmap',
  storageBucket: 'anrtestmap.appspot.com',
  messagingSenderId: '550110308968',
  appId: '1:550110308968:web:740afd126d9cc07b2ca9dd',
};

// ═══════════════════════════════════════════════════════════════
// INITIALIZE & EXPORT
// ═══════════════════════════════════════════════════════════════
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export const storage = getStorage(app);
