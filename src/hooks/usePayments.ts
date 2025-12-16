import { useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useAuth } from './useAuth';

interface CheckoutResponse {
  sessionId: string;
  url: string;
}

interface PortalResponse {
  url: string;
}

export function usePayments() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user, profile } = useAuth();

  const functions = getFunctions();

  const subscribe = async (plan: 'monthly' | 'annual') => {
    if (!user) {
      setError('Please sign in to subscribe');
      return null;
    }

    setLoading(true);
    setError(null);

    try {
      const createCheckoutSession = httpsCallable<
        { plan: string; successUrl?: string; cancelUrl?: string },
        CheckoutResponse
      >(functions, 'createCheckoutSession');

      const result = await createCheckoutSession({
        plan,
        successUrl: `${window.location.origin}/account?success=true`,
        cancelUrl: `${window.location.origin}/pricing`,
      });

      // Redirect to Stripe Checkout
      if (result.data.url) {
        window.location.href = result.data.url;
      }

      return result.data;
    } catch (err: any) {
      console.error('Error creating checkout session:', err);
      setError(err.message || 'Failed to start checkout');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const openCustomerPortal = async () => {
    if (!user) {
      setError('Please sign in');
      return null;
    }

    setLoading(true);
    setError(null);

    try {
      const createPortalSession = httpsCallable<
        { returnUrl?: string },
        PortalResponse
      >(functions, 'createPortalSession');

      const result = await createPortalSession({
        returnUrl: `${window.location.origin}/account`,
      });

      // Redirect to Stripe Customer Portal
      if (result.data.url) {
        window.location.href = result.data.url;
      }

      return result.data;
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
