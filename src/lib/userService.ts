/**
 * V1 CANONICAL USER SERVICE — HARD RESET
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * Service for managing canonical user records in RTDB.
 * 
 * V1 SCHEMA (final):
 *   /users/{uid}           - Canonical user record (username at root)
 *   /usernames/{lowercase} - Username → UID index (for uniqueness)
 * 
 * REMOVED (V1 Hard Reset):
 *   /users/{uid}/profile/* - DELETED, never write here
 * 
 * This service handles:
 * - Creating new user records on signup/first login
 * - Lazy backfill of existing Firebase Auth users  
 * - Healing placeholder usernames ("User" → generated)
 * - Username updates (with uniqueness enforcement)
 * - Syncing emailVerified status from Firebase Auth
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * @module lib/userService
 */

import { ref, get, set, update, remove } from 'firebase/database';
import { db } from './firebase';
import { generateUniqueUsername, normalizeUsername, validateUsername, validateUsernameFormat } from './username';
import type { CanonicalUser, NewUserData } from '../types/user';

// ═══════════════════════════════════════════════════════════════════════════════
// PLACEHOLDER USERNAME DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if a username is a placeholder that needs to be replaced
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 FIX: "User" should NEVER be a permanent canonical username.
 * If we detect it (or other invalid values), we auto-heal by generating
 * a real unique username.
 * 
 * Placeholder patterns:
 * - "User" (literal, case-insensitive)
 * - Empty string
 * - Missing/undefined
 * - Invalid format (not 3-20 chars, not alnum/underscore)
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export function isPlaceholderUsername(username: string | undefined | null): boolean {
  // Missing or empty
  if (!username || username.trim() === '') {
    return true;
  }
  
  const trimmed = username.trim();
  
  // "User" literal (case-insensitive) is a placeholder
  if (trimmed.toLowerCase() === 'user') {
    return true;
  }
  
  // Check if it passes basic format validation
  const validation = validateUsernameFormat(trimmed);
  if (!validation.valid) {
    return true;
  }
  
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// FETCH
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get the canonical user record for a UID
 */
export async function getUser(uid: string): Promise<CanonicalUser | null> {
  const userRef = ref(db, `users/${uid}`);
  const snapshot = await get(userRef);
  
  if (!snapshot.exists()) {
    return null;
  }
  
  return snapshot.val() as CanonicalUser;
}

/**
 * Check if a user record exists
 */
export async function userExists(uid: string): Promise<boolean> {
  const userRef = ref(db, `users/${uid}`);
  const snapshot = await get(userRef);
  return snapshot.exists();
}

// ═══════════════════════════════════════════════════════════════════════════════
// CREATE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Create a new canonical user record
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: This is called:
 * - On signup (after Firebase Auth user is created)
 * - On first login (lazy backfill for existing Auth users)
 * 
 * Creates both:
 * - /users/{uid} - The canonical record
 * - /usernames/{lowercase} - Username index entry
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export async function createUser(data: NewUserData): Promise<CanonicalUser> {
  const { uid, email, emailVerified, username: providedUsername } = data;
  
  // Check if user already exists (defensive)
  const existing = await getUser(uid);
  if (existing) {
    console.log('[UserService] User already exists, returning existing record:', uid);
    return existing;
  }
  
  // Generate unique username if not provided
  const username = providedUsername || await generateUniqueUsername(email);
  const normalizedUsername = normalizeUsername(username);
  
  // Build the canonical user record
  // ═══════════════════════════════════════════════════════════════════════════
  // V1 HARD RESET: username at root level only
  // /profile/* path has been REMOVED from schema - never write there
  // ═══════════════════════════════════════════════════════════════════════════
  const now = Date.now();
  const newUser: CanonicalUser = {
    uid,
    username,
    email,
    emailVerified,
    role: 'free',
    flags: {
      admin: false,
    },
    createdAt: now,
    lastLoginAt: now,
  };
  
  // Write user record
  const userRef = ref(db, `users/${uid}`);
  await set(userRef, newUser);
  
  // Write username index
  const usernameRef = ref(db, `usernames/${normalizedUsername}`);
  await set(usernameRef, uid);
  
  console.log('[UserService] Created new user:', uid, 'with username:', username);
  
  return newUser;
}

// ═══════════════════════════════════════════════════════════════════════════════
// UPDATE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Update user's last login timestamp and sync emailVerified
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: Called on every successful sign-in to keep records in sync
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export async function recordLogin(uid: string, emailVerified: boolean): Promise<void> {
  const userRef = ref(db, `users/${uid}`);
  
  await update(userRef, {
    lastLoginAt: Date.now(),
    emailVerified,
  });
  
  console.log('[UserService] Recorded login for:', uid);
}

/**
 * Update user's email verification status
 * Called when Firebase Auth emailVerified changes
 */
export async function updateEmailVerified(uid: string, emailVerified: boolean): Promise<void> {
  const userRef = ref(db, `users/${uid}`);
  
  await update(userRef, {
    emailVerified,
  });
  
  console.log('[UserService] Updated emailVerified for:', uid, 'to:', emailVerified);
}

/**
 * Update user's username
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: This handles the username index atomically:
 * 1. Validate new username is available
 * 2. Remove old username from index
 * 3. Add new username to index
 * 4. Update user record
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export async function updateUsername(uid: string, newUsername: string): Promise<{ success: boolean; error?: string }> {
  // Validate username
  const validation = await validateUsername(newUsername, uid);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }
  
  // Get current user to find old username
  const currentUser = await getUser(uid);
  if (!currentUser) {
    return { success: false, error: 'User not found' };
  }
  
  const oldUsername = currentUser.username;
  const oldNormalized = normalizeUsername(oldUsername);
  const newNormalized = normalizeUsername(newUsername);
  
  // If username is the same (case-insensitive), just update case
  if (oldNormalized === newNormalized) {
    const userRef = ref(db, `users/${uid}`);
    // V1: Write to /users/{uid}/username only
    await update(userRef, {
      username: newUsername,
    });
    return { success: true };
  }
  
  // Remove old username from index
  const oldUsernameRef = ref(db, `usernames/${oldNormalized}`);
  await remove(oldUsernameRef);
  
  // Add new username to index
  const newUsernameRef = ref(db, `usernames/${newNormalized}`);
  await set(newUsernameRef, uid);
  
  // Update user record
  // V1: Write to /users/{uid}/username only
  const userRef = ref(db, `users/${uid}`);
  await update(userRef, {
    username: newUsername,
  });
  
  console.log('[UserService] Updated username for:', uid, 'from:', oldUsername, 'to:', newUsername);
  
  return { success: true };
}

/**
 * Update user role (called by subscription webhooks)
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: This is called by Stripe webhook handlers, NOT directly by frontend
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export async function updateUserRole(uid: string, role: 'free' | 'pro'): Promise<void> {
  const userRef = ref(db, `users/${uid}`);
  
  await update(userRef, {
    role,
  });
  
  console.log('[UserService] Updated role for:', uid, 'to:', role);
}

// ═══════════════════════════════════════════════════════════════════════════════
// ENSURE (LAZY BACKFILL)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ensure a user record exists, creating it if needed
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 BACKFILL: This is the key function for lazy migration
 * 
 * For existing Firebase Auth users who don't have a /users/{uid} record:
 * - Creates the canonical record on next login
 * - Auto-generates username from email
 * - Syncs emailVerified from Firebase Auth
 * - No migration script needed!
 * 
 * V1 FIX: Also heals placeholder usernames ("User") for existing records
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export async function ensureUserRecord(uid: string, email: string, emailVerified: boolean): Promise<CanonicalUser> {
  // Check if user exists
  const existing = await getUser(uid);
  
  if (existing) {
    // ═══════════════════════════════════════════════════════════════════════════
    // V1 FIX: Check for placeholder username and heal if needed
    // "User" should NEVER be a permanent canonical username
    // ═══════════════════════════════════════════════════════════════════════════
    if (isPlaceholderUsername(existing.username)) {
      console.log('[UserService] Healing placeholder username for:', uid);
      await healPlaceholderUsername(uid, email, existing.username);
      
      // Re-fetch the updated record
      const healed = await getUser(uid);
      if (healed) {
        // Update login timestamp
        await recordLogin(uid, emailVerified);
        return {
          ...healed,
          lastLoginAt: Date.now(),
          emailVerified,
        };
      }
    }
    
    // User exists with valid username, just update login timestamp and emailVerified
    await recordLogin(uid, emailVerified);
    
    // Return updated record
    return {
      ...existing,
      lastLoginAt: Date.now(),
      emailVerified,
    };
  }
  
  // User doesn't exist, create new record (lazy backfill)
  console.log('[UserService] Lazy backfill: creating record for existing Auth user:', uid);
  return createUser({ uid, email, emailVerified });
}

/**
 * Heal a placeholder username by generating a real unique one
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 FIX: This is called when we detect a user has "User" or other invalid
 * placeholder as their username. We:
 * 1. Generate a unique username from their email
 * 2. Write it to /users/{uid}/username
 * 3. Update the /usernames index
 * ═══════════════════════════════════════════════════════════════════════════════
 */
async function healPlaceholderUsername(uid: string, email: string, oldUsername: string | undefined): Promise<void> {
  // Generate a real unique username
  const newUsername = await generateUniqueUsername(email);
  const newNormalized = normalizeUsername(newUsername);
  
  // Remove old username from index if it exists and isn't a placeholder
  if (oldUsername && oldUsername.toLowerCase() !== 'user' && oldUsername.trim() !== '') {
    const oldNormalized = normalizeUsername(oldUsername);
    const oldUsernameRef = ref(db, `usernames/${oldNormalized}`);
    const oldSnapshot = await get(oldUsernameRef);
    if (oldSnapshot.exists() && oldSnapshot.val() === uid) {
      await remove(oldUsernameRef);
    }
  }
  
  // Add new username to index
  const newUsernameRef = ref(db, `usernames/${newNormalized}`);
  await set(newUsernameRef, uid);
  
  // Update user record with new username
  const userRef = ref(db, `users/${uid}`);
  await update(userRef, {
    username: newUsername,
  });
  
  console.log('[UserService] Healed username for:', uid, 'from:', oldUsername, 'to:', newUsername);
}

/**
 * Derive user role from subscription data
 * Helper for existing subscription records
 */
export function deriveRoleFromSubscription(subscription: CanonicalUser['subscription']): 'free' | 'pro' {
  if (!subscription) return 'free';
  
  const activeStatuses = ['active', 'trialing'];
  if (activeStatuses.includes(subscription.status) && subscription.plan !== 'free') {
    return 'pro';
  }
  
  return 'free';
}