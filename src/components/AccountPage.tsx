import { useState } from 'react';
import { Loader2, Crown, CreditCard, Mail, LogOut, ArrowLeft, Shield } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePayments } from '../hooks/usePayments';
import { Link } from 'react-router-dom';
import { UpgradeModal } from './UpgradeModal';

export function AccountPage() {
  const { user, profile, isSubscribed, signOut, loading: authLoading } = useAuth();
  const { openCustomerPortal, loading: paymentLoading, formatPeriodEnd, subscription } = usePayments();
  
  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 FIX: Use UpgradeModal instead of navigating to /pricing
  // ═══════════════════════════════════════════════════════════════
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0a0e1a] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0a0e1a] flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-400 mb-4">Please sign in to view account settings</p>
          <Link 
            to="/" 
            className="text-blue-400 hover:underline"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const handleManageBilling = async () => {
    await openCustomerPortal();
  };

  const handleSignOut = async () => {
    await signOut();
    window.location.href = '/';
  };

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-gray-200 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Back Button */}
        <Link 
          to="/" 
          className="inline-flex items-center gap-2 text-gray-400 hover:text-gray-200 mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Account Settings</h1>
          <p className="text-gray-400">Manage your account and subscription</p>
        </div>

        {/* Profile Section */}
        <div className="bg-[#0f1420] border border-gray-800/50 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Mail className="w-5 h-5 text-blue-400" />
            Profile
          </h2>
          
          <div className="space-y-4">
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wider">Display Name</label>
              <p className="text-gray-200 mt-1">{profile?.displayName || 'Not set'}</p>
            </div>
            
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wider">Email</label>
              <p className="text-gray-200 mt-1">{user.email}</p>
            </div>
            
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wider">Account Created</label>
              <p className="text-gray-200 mt-1">
                {user.metadata?.creationTime 
                  ? new Date(user.metadata.creationTime).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric'
                    })
                  : 'Unknown'}
              </p>
            </div>
          </div>
        </div>

        {/* Subscription Section */}
        <div className="bg-[#0f1420] border border-gray-800/50 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            Subscription
          </h2>
          
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wider">Current Plan</label>
                <p className="text-gray-200 mt-1 flex items-center gap-2">
                  {isSubscribed ? (
                    <>
                      <span className="px-2 py-0.5 bg-amber-600/20 border border-amber-500/30 rounded text-amber-400 text-sm">
                        Pro
                      </span>
                      <span className="text-green-400 text-sm">Active</span>
                    </>
                  ) : (
                    <span className="px-2 py-0.5 bg-gray-700 rounded text-gray-400 text-sm">
                      Free
                    </span>
                  )}
                </p>
              </div>
            </div>

            {isSubscribed && subscription && (
              <>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider">Billing Period</label>
                  <p className="text-gray-200 mt-1 capitalize">
                    {subscription.plan === 'annual' ? 'Annual' : subscription.plan === 'monthly' ? 'Monthly' : subscription.plan}
                  </p>
                </div>
                
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider">Next Billing Date</label>
                  <p className="text-gray-200 mt-1">
                    {formatPeriodEnd(subscription.currentPeriodEnd)}
                  </p>
                </div>
              </>
            )}

            {/* Action Buttons */}
            <div className="pt-4 border-t border-gray-800/50">
              {isSubscribed ? (
                <button
                  onClick={handleManageBilling}
                  disabled={paymentLoading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-800 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
                >
                  {paymentLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <CreditCard className="w-5 h-5" />
                      Manage Billing
                    </>
                  )}
                </button>
              ) : (
                // ═══════════════════════════════════════════════════════════
                // 🔒 v1 FIX: Button opens UpgradeModal, NOT navigate to /pricing
                // ═══════════════════════════════════════════════════════════
                <button
                  onClick={() => setShowUpgradeModal(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                >
                  <Crown className="w-5 h-5" />
                  Upgrade to Pro
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Security Section */}
        <div className="bg-[#0f1420] border border-gray-800/50 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-green-400" />
            Security
          </h2>
          
          <button
            onClick={handleSignOut}
            className="flex items-center gap-2 px-4 py-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Sign Out
          </button>
        </div>

        {/* Support */}
        <div className="text-center text-gray-500 text-sm">
          <p>
            Need help?{' '}
            <a href="mailto:support@altai.dev" className="text-blue-400 hover:underline">
              Contact Support
            </a>
          </p>
        </div>
      </div>
      
      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 🔒 v1 FIX: UpgradeModal for pricing selection                   */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
      />
    </div>
  );
}