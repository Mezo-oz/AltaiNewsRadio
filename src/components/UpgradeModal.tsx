import { useState } from 'react';
import { X, Crown, Check, Loader2, Zap } from 'lucide-react';
import { usePayments } from '../hooks/usePayments';
import { useAuth } from '../hooks/useAuth';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// ═══════════════════════════════════════════════════════════════
// v1 FIX: Centralized upgrade modal with pricing selection
// - Monthly: $20/month
// - Annual: $180/year ($15/month equivalent)
// ═══════════════════════════════════════════════════════════════

export function UpgradeModal({ isOpen, onClose }: UpgradeModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('annual');
  const { subscribe, loading, error } = usePayments();
  const { user } = useAuth();

  if (!isOpen) return null;

  const handleSubscribe = async () => {
    if (!user) {
      // This shouldn't happen if modal is shown correctly, but handle it
      onClose();
      return;
    }
    
    await subscribe(selectedPlan);
    // Note: subscribe() redirects to Stripe, so modal will close via navigation
  };

  const plans = {
    monthly: {
      price: 20,
      period: 'month',
      savings: null,
    },
    annual: {
      price: 180,
      period: 'year',
      monthlyEquivalent: 15,
      savings: 60, // $20*12 - $180 = $60
    },
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative bg-[#0f1420] border border-gray-800/50 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-800/50">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-white">Upgrade to Pro</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-800 rounded transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {/* Error */}
          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
              {error}
            </div>
          )}

          {/* Plan Selection */}
          <div className="space-y-3 mb-6">
            {/* Annual Plan - Recommended */}
            <button
              onClick={() => setSelectedPlan('annual')}
              className={`w-full p-4 rounded-lg border-2 transition-all text-left ${
                selectedPlan === 'annual'
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-gray-700 hover:border-gray-600'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-white font-semibold">Annual</span>
                    <span className="px-2 py-0.5 bg-green-500/20 text-green-400 text-xs rounded-full">
                      Save ${plans.annual.savings}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-white">${plans.annual.price}</span>
                    <span className="text-gray-400">/year</span>
                  </div>
                  <p className="text-sm text-gray-400 mt-1">
                    ${plans.annual.monthlyEquivalent}/month billed annually
                  </p>
                </div>
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  selectedPlan === 'annual' 
                    ? 'border-amber-500 bg-amber-500' 
                    : 'border-gray-600'
                }`}>
                  {selectedPlan === 'annual' && (
                    <Check className="w-3 h-3 text-white" />
                  )}
                </div>
              </div>
            </button>

            {/* Monthly Plan */}
            <button
              onClick={() => setSelectedPlan('monthly')}
              className={`w-full p-4 rounded-lg border-2 transition-all text-left ${
                selectedPlan === 'monthly'
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-gray-700 hover:border-gray-600'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-white font-semibold">Monthly</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-2xl font-bold text-white">${plans.monthly.price}</span>
                    <span className="text-gray-400">/month</span>
                  </div>
                  <p className="text-sm text-gray-400 mt-1">
                    Billed monthly, cancel anytime
                  </p>
                </div>
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  selectedPlan === 'monthly' 
                    ? 'border-amber-500 bg-amber-500' 
                    : 'border-gray-600'
                }`}>
                  {selectedPlan === 'monthly' && (
                    <Check className="w-3 h-3 text-white" />
                  )}
                </div>
              </div>
            </button>
          </div>

          {/* Features - CORRECTED: No API access or Priority support */}
          <div className="mb-6 p-4 bg-gray-800/30 rounded-lg">
            <h3 className="text-sm font-medium text-gray-300 mb-3">Pro includes:</h3>
            <ul className="space-y-2">
              {[
                'Full access to every global intelligence market',
                'Live probabilistic forecasts',
                'Model-driven analysis with OSINT fusion',
                'Early-warning signals',
                'Automated alerts on probability shifts',
              ].map((feature) => (
                <li key={feature} className="flex items-center gap-2 text-sm text-gray-400">
                  <Zap className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  {feature}
                </li>
              ))}
            </ul>
          </div>

          {/* Subscribe Button */}
          <button
            onClick={handleSubscribe}
            disabled={loading}
            className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all flex items-center justify-center gap-2"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Crown className="w-5 h-5" />
                Subscribe - ${selectedPlan === 'annual' ? plans.annual.price + '/year' : plans.monthly.price + '/month'}
              </>
            )}
          </button>

          {/* Terms */}
          <p className="text-xs text-gray-500 text-center mt-4">
            Secure payment via Stripe. Cancel anytime.
          </p>
        </div>
      </div>
    </div>
  );
}