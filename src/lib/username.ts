/**
 * USERNAME UTILITIES
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 IDENTITY FIX: Username generation and validation
 * 
 * Usernames are:
 * - Unique across all users
 * - 3-20 characters
 * - Alphanumeric + underscores only
 * - Case-insensitive for uniqueness
 * - Auto-generated from email if not provided
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * @module lib/username
 */

import { ref, get } from 'firebase/database';
import { db } from './firebase';
import type { UsernameValidation } from '../types/user';

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

const USERNAME_MIN_LENGTH = 3;
const USERNAME_MAX_LENGTH = 20;
const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;

/** Reserved usernames that cannot be used */
const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'root', 'system', 'support', 'help',
  'altai', 'api', 'www', 'mail', 'email', 'test', 'demo',
  'null', 'undefined', 'anonymous', 'guest', 'user', 'users',
  'account', 'accounts', 'settings', 'profile', 'profiles',
  'login', 'logout', 'signin', 'signout', 'signup', 'register',
  'auth', 'oauth', 'dashboard', 'home', 'index', 'about',
  'contact', 'privacy', 'terms', 'legal', 'security',
]);

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate username format (does NOT check uniqueness)
 */
export function validateUsernameFormat(username: string): UsernameValidation {
  if (!username) {
    return { valid: false, error: 'Username is required' };
  }
  
  const trimmed = username.trim();
  
  if (trimmed.length < USERNAME_MIN_LENGTH) {
    return { valid: false, error: `Username must be at least ${USERNAME_MIN_LENGTH} characters` };
  }
  
  if (trimmed.length > USERNAME_MAX_LENGTH) {
    return { valid: false, error: `Username must be at most ${USERNAME_MAX_LENGTH} characters` };
  }
  
  if (!USERNAME_PATTERN.test(trimmed)) {
    return { valid: false, error: 'Username can only contain letters, numbers, and underscores' };
  }
  
  if (RESERVED_USERNAMES.has(trimmed.toLowerCase())) {
    return { valid: false, error: 'This username is reserved' };
  }
  
  return { valid: true };
}

/**
 * Check if a username is available (case-insensitive)
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: Uses /usernames/{lowercaseUsername} index for O(1) lookup
 * This index is maintained alongside the user record
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export async function isUsernameAvailable(username: string, excludeUid?: string): Promise<boolean> {
  const normalized = username.toLowerCase().trim();
  
  // Check the username index
  const usernameRef = ref(db, `usernames/${normalized}`);
  const snapshot = await get(usernameRef);
  
  if (!snapshot.exists()) {
    return true;
  }
  
  // If we're checking for an existing user (update case), allow their own username
  if (excludeUid && snapshot.val() === excludeUid) {
    return true;
  }
  
  return false;
}

/**
 * Full username validation (format + uniqueness)
 */
export async function validateUsername(username: string, excludeUid?: string): Promise<UsernameValidation> {
  const formatResult = validateUsernameFormat(username);
  if (!formatResult.valid) {
    return formatResult;
  }
  
  const available = await isUsernameAvailable(username, excludeUid);
  if (!available) {
    return { valid: false, error: 'This username is already taken' };
  }
  
  return { valid: true };
}

// ═══════════════════════════════════════════════════════════════════════════════
// GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate a username from an email address
 * 
 * Strategy:
 * 1. Take the part before @
 * 2. Remove invalid characters
 * 3. Truncate to max length
 * 4. If too short or taken, append random suffix
 */
export function generateUsernameFromEmail(email: string): string {
  if (!email || !email.includes('@')) {
    return generateRandomUsername();
  }
  
  const localPart = email.split('@')[0];
  
  // Remove invalid characters, keep only alphanumeric and underscore
  let base = localPart.replace(/[^a-zA-Z0-9_]/g, '');
  
  // Ensure minimum length
  if (base.length < USERNAME_MIN_LENGTH) {
    base = base + generateRandomSuffix(USERNAME_MIN_LENGTH - base.length);
  }
  
  // Truncate if too long (leave room for potential suffix)
  if (base.length > USERNAME_MAX_LENGTH - 4) {
    base = base.substring(0, USERNAME_MAX_LENGTH - 4);
  }
  
  return base;
}

/**
 * Generate a random username suffix (4 chars)
 */
function generateRandomSuffix(length: number = 4): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Generate a completely random username
 */
function generateRandomUsername(): string {
  return `user_${generateRandomSuffix(8)}`;
}

/**
 * Generate a unique username, appending suffix if needed
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: This tries the base username first, then appends random suffixes
 * until a unique one is found. Max 10 attempts.
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export async function generateUniqueUsername(email: string): Promise<string> {
  const base = generateUsernameFromEmail(email);
  
  // Try base username first
  if (await isUsernameAvailable(base)) {
    return base;
  }
  
  // Try with random suffixes
  for (let i = 0; i < 10; i++) {
    const candidate = `${base}_${generateRandomSuffix()}`;
    if (await isUsernameAvailable(candidate)) {
      return candidate;
    }
  }
  
  // Fallback: fully random username
  return `user_${generateRandomSuffix(12)}`;
}

/**
 * Normalize a username for comparison/storage
 */
export function normalizeUsername(username: string): string {
  return username.toLowerCase().trim();
}
