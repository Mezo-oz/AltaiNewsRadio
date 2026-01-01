import { useState } from 'react';
import { Check, X, Loader2, Shield, Zap, Globe, Crown } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePayments } from '../hooks/usePayments';

interface PricingPageProps {
  onClose?: () => void;
}

export function PricingPage({ onClose: _onClose }: PricingPageProps) {
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'annual'>('annual');
  const { user, isSubscribed } = useAuth();
  const { subscribe, openCustomerPortal, loading, error } = usePayments();

  // ═══════════════════════════════════════════════════════════════
  // v1 FIX: Correct pricing - $20/month, $180/year
  // ═══════════════════════════════════════════════════════════════
  const plans = {
    free: {
      name: 'Free',
      monthlyPrice: 0,
      annualPrice: 0,
      features: [
        'Basic market view',
        'Public forecasts',
        'Limited map features',
        '5 markets per day',
      ],
      notIncluded: [
        'Full intelligence reports',
        'Real-time alerts',
        'Unlimited markets',
        'Advanced analysis',
      ],
    },
    pro: {
      name: 'Pro',
      monthlyPrice: 20,      // $20/month
      annualPrice: 180,      // $180/year ($15/month equivalent)
      monthlyEquivalent: 15, // When paid annually
      features: [
        'Everything in Free',
        'Full access to every global intelligence market',
        'Live probabilistic forecasts',
        'Model-driven analysis with OSINT fusion',
        'Early-warning signals',
        'Automated alerts on probability shifts',
        'Advanced map features',
        'Export data',
      ],
      notIncluded: [],
    },
  };

  const handleSubscribe = async (plan: 'monthly' | 'annual') => {
    await subscribe(plan);
  };

  // Calculate display values
  const currentPrice = billingPeriod === 'annual' 
    ? plans.pro.monthlyEquivalent  // Show $15/month for annual
    : plans.pro.monthlyPrice;       // Show $20/month for monthly

  const totalAnnual = plans.pro.annualPrice;  // $180
  const savings = (plans.pro.monthlyPrice * 12) - plans.pro.annualPrice; // $60 saved

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-gray-200 py-12 px-4">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Crown className="w-8 h-8 text-amber-400" />
            <h1 className="text-4xl font-bold text-white">
              Premium Access
            </h1>
          </div>
          <p className="text-gray-400 text-lg max-w-2xl mx-auto">
            Designed for analysts, traders, and decision-makers.
          </p>
        </div>

        {/* Billing Toggle */}
        <div className="flex justify-center mb-10">
          <div className="bg-[#0f1420] border border-gray-800/50 rounded-lg p-1 flex">
            <button
              onClick={() => setBillingPeriod('monthly')}
              className={`px-6 py-2 rounded-md text-sm font-medium transition-all ${
                billingPeriod === 'monthly'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBillingPeriod('annual')}
              className={`px-6 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
                billingPeriod === 'annual'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Annual
              <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded">
                Save ${savings}
              </span>
            </button>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="max-w-md mx-auto mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-center">
            {error}
          </div>
        )}

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {/* Free Plan */}
          <div className="bg-[#0f1420] border border-gray-800/50 rounded-xl p-8">
            <div className="mb-6">
              <h3 className="text-xl font-semibold text-white mb-2">{plans.free.name}</h3>
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-bold text-white">$0</span>
                <span className="text-gray-500">/month</span>
              </div>
            </div>

            <ul className="space-y-3 mb-8">
              {plans.free.features.map((feature) => (
                <li key={feature} className="flex items-center gap-3">
                  <Check className="w-5 h-5 text-green-400 flex-shrink-0" />
                  <span className="text-gray-300">{feature}</span>
                </li>
              ))}
              {plans.free.notIncluded.map((feature) => (
                <li key={feature} className="flex items-center gap-3 opacity-50">
                  <X className="w-5 h-5 text-gray-500 flex-shrink-0" />
                  <span className="text-gray-500">{feature}</span>
                </li>
              ))}
            </ul>

            <button
              disabled
              className="w-full py-3 px-4 bg-gray-800 text-gray-400 rounded-lg font-medium cursor-not-allowed"
            >
              Current Plan
            </button>
          </div>

          {/* Pro Plan */}
          <div className="bg-gradient-to-b from-amber-950/30 to-[#0f1420] border border-amber-500/30 rounded-xl p-8 relative">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
              <span className="bg-amber-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                RECOMMENDED
              </span>
            </div>

            <div className="mb-6">
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" />
                {plans.pro.name}
              </h3>
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-bold text-white">${currentPrice}</span>
                <span className="text-gray-500">/month</span>
              </div>
              {billingPeriod === 'annual' ? (
                <p className="text-sm text-gray-400 mt-1">
                  Billed annually (${totalAnnual}/year)
                </p>
              ) : (
                <p className="text-sm text-gray-400 mt-1">
                  Billed monthly
                </p>
              )}
            </div>

            <ul className="space-y-3 mb-8">
              {plans.pro.features.map((feature) => (
                <li key={feature} className="flex items-center gap-3">
                  <Check className="w-5 h-5 text-amber-400 flex-shrink-0" />
                  <span className="text-gray-300">{feature}</span>
                </li>
              ))}
            </ul>

            {isSubscribed ? (
              <button
                onClick={() => openCustomerPortal()}
                disabled={loading}
                className="w-full py-3 px-4 bg-gray-700 hover:bg-gray-600 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  'Manage Subscription'
                )}
              </button>
            ) : (
              <button
                onClick={() => handleSubscribe(billingPeriod)}
                disabled={loading || !user}
                className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:from-gray-700 disabled:to-gray-700 disabled:cursor-not-allowed text-white rounded-lg font-semibold transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : !user ? (
                  'Sign in to Subscribe'
                ) : billingPeriod === 'annual' ? (
                  <>
                    <Crown className="w-5 h-5" />
                    Upgrade to Premium - ${totalAnnual}/year
                  </>
                ) : (
                  <>
                    <Crown className="w-5 h-5" />
                    Upgrade to Premium - ${plans.pro.monthlyPrice}/month
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Trust Badges */}
        <div className="flex justify-center gap-8 mt-12 text-gray-500">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5" />
            <span className="text-sm">Secure Payment</span>
          </div>
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5" />
            <span className="text-sm">Instant Access</span>
          </div>
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5" />
            <span className="text-sm">Cancel Anytime</span>
          </div>
        </div>

        {/* FAQ or Additional Info */}
        <div className="mt-16 text-center">
          <p className="text-gray-500">
            Questions? Contact us at{' '}
            <a href="mailto:support@altai.dev" className="text-blue-400 hover:underline">
              support@altai.dev
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}