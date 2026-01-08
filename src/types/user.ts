/**
 * V1 CANONICAL USER MODEL — HARD RESET
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * Schema finalized. All user data lives at /users/{uid} with these fields ONLY:
 * 
 *   uid, username, email, emailVerified, role, flags, subscription,
 *   createdAt, lastLoginAt
 * 
 * REMOVED (V1 Hard Reset):
 * - /users/{uid}/profile/* — DELETED, do not recreate
 * - profile.displayName — use username instead
 * - Any fallback to Firebase Auth displayName
 * 
 * Firebase Auth is used ONLY for:
 * - Authentication (email/password)
 * - emailVerified status (synced to canonical record)
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * @module types/user
 */

/**
 * Canonical user record stored at /users/{uid}
 */
export interface CanonicalUser {
  /** Firebase Auth UID */
  uid: string;
  
  /** 
   * Unique username (NOT email)
   * - Auto-generated on first login if missing
   * - User can change via Account Settings
   * - Must be unique across all users
   */
  username: string;
  
  /** 
   * Email address (synced from Firebase Auth)
   * - Used for communication, NOT display
   * - Only visible in Account Settings
   */
  email: string;
  
  /** 
   * Email verification status (synced from Firebase Auth)
   * - Required for app access
   */
  emailVerified: boolean;
  
  /** 
   * User role for feature gating
   * - 'free': Basic access
   * - 'pro': Full access (paid subscription)
   */
  role: 'free' | 'pro';
  
  /** 
   * Special flags for admin/ops access
   */
  flags: {
    /** Full admin access */
    admin: boolean;
    /** Ops dashboard access */
    ops?: boolean;
    /** Beta features access */
    beta?: boolean;
  };
  
  /** Unix timestamp (ms) when user was created */
  createdAt: number;
  
  /** Unix timestamp (ms) of last login */
  lastLoginAt?: number;
  
  /** 
   * Subscription data (if any)
   * Managed by Stripe webhooks, not directly editable
   */
  subscription?: {
    status: 'active' | 'inactive' | 'canceled' | 'past_due' | 'trialing' | 'free';
    plan: 'monthly' | 'annual' | 'manual' | 'free';
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    currentPeriodEnd?: number;
    cancelAtPeriodEnd?: boolean;
  };
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 HARD RESET: Legacy /profile field has been REMOVED
  // 
  // Previously: /users/{uid}/profile/displayName existed
  // Now: Only /users/{uid}/username is canonical
  // 
  // DO NOT re-add profile field. Delete any /profile nodes from RTDB.
  // ═══════════════════════════════════════════════════════════════════════════════
}

/**
 * Minimal fields required to create a new user record
 */
export interface NewUserData {
  uid: string;
  email: string;
  emailVerified: boolean;
  username?: string; // If not provided, will be auto-generated
}

/**
 * Fields that can be updated by the user
 */
export interface UserUpdateData {
  username?: string;
}

/**
 * Username validation result
 */
export interface UsernameValidation {
  valid: boolean;
  error?: string;
}