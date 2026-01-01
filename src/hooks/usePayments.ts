import { useState } from 'react';
import { useAuth } from './useAuth';

interface CheckoutResponse {
  sessionId: string;
  url: string;
}

interface PortalResponse {
  url: string;
}

// ═══════════════════════════════════════════════════════════════
// 🔒 v1 FIX: Cloud Function URL (hardcoded for v1)
// Backend uses onRequest (HTTP functions), not onCall (callable)
// Must use fetch with Bearer token, not httpsCallable
// ═══════════════════════════════════════════════════════════════
const FUNCTIONS_BASE_URL = 'https://us-central1-anrtestmap.cloudfunctions.net';

export function usePayments() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user, profile } = useAuth();

  /**
   * Get Firebase ID token for authenticated requests
   */
  const getAuthToken = async (): Promise<string | null> => {
    if (!user) return null;
    try {
      return await user.getIdToken();
    } catch (err) {
      console.error('Failed to get auth token:', err);
      return null;
    }
  };

  /**
   * Subscribe to a plan (monthly or annual)
   * Calls createCheckoutSession and redirects to Stripe
   */
  const subscribe = async (plan: 'monthly' | 'annual') => {
    if (!user) {
      setError('Please sign in to subscribe');
      return null;
    }

    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error('Failed to authenticate');
      }

      // ═══════════════════════════════════════════════════════════════
      // 🔒 v1 FIX: Use fetch with proper headers (not httpsCallable)
      // Backend expects: { plan, successUrl, cancelUrl }
      // ═══════════════════════════════════════════════════════════════
      const response = await fetch(`${FUNCTIONS_BASE_URL}/createCheckoutSession`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          plan,
          successUrl: `${window.location.origin}/account?success=true`,
          cancelUrl: `${window.location.origin}/account?canceled=true`,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const data: CheckoutResponse = await response.json();

      // Redirect to Stripe Checkout
      if (data.url) {
        console.log('[usePayments] Redirecting to Stripe Checkout:', data.url);
        window.location.href = data.url;
      } else {
        throw new Error('No checkout URL returned');
      }

      return data;
    } catch (err: any) {
      console.error('Error creating checkout session:', err);
      setError(err.message || 'Failed to start checkout');
      return null;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Open Stripe Customer Portal for billing management
   */
  const openCustomerPortal = async () => {
    if (!user) {
      setError('Please sign in');
      return null;
    }

    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error('Failed to authenticate');
      }

      // ═══════════════════════════════════════════════════════════════
      // 🔒 v1 FIX: Use fetch with proper headers
      // ═══════════════════════════════════════════════════════════════
      const response = await fetch(`${FUNCTIONS_BASE_URL}/createPortalSession`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          returnUrl: `${window.location.origin}/account`,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const data: PortalResponse = await response.json();

      // Redirect to Stripe Customer Portal
      if (data.url) {
        console.log('[usePayments] Redirecting to Stripe Portal:', data.url);
        window.location.href = data.url;
      } else {
        throw new Error('No portal URL returned');
      }

      return data;
    } catch (err: any) {
      console.error('Error opening customer portal:', err);
      setError(err.message || 'Failed to open billing portal');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const formatPeriodEnd = (timestamp?: number) => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return {
    subscribe,
    openCustomerPortal,
    loading,
    error,
    subscription: profile?.subscription,
    isSubscribed: profile?.subscription?.status === 'active',
    formatPeriodEnd,
  };
}