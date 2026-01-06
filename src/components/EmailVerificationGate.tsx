/**
 * EMAIL VERIFICATION GATE
 * 
 * Blocks unverified users from accessing the app.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 AUTH FIX: Email verification is REQUIRED
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * This component is shown when:
 * - User is authenticated (signed in)
 * - User's email is NOT verified
 * 
 * User can:
 * - Request a new verification email
 * - Sign out and try again
 * - Check if they've verified (refresh)
 * 
 * @module components/EmailVerificationGate
 */

import { useState, useEffect } from 'react';
import { Mail, RefreshCw, LogOut, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export function EmailVerificationGate() {
  const { 
    user, 
    signOut, 
    resendVerificationEmail, 
    refreshEmailVerification,
    error 
  } = useAuth();
  
  const [resendLoading, setResendLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  
  // Auto-check verification status every 5 seconds
  // User may have clicked the link in another tab
  useEffect(() => {
    const interval = setInterval(async () => {
      const verified = await refreshEmailVerification();
      if (verified) {
        // Verification complete - parent component will unmount this
        console.log('[EmailVerificationGate] User verified, reloading...');
        window.location.reload();
      }
    }, 5000);
    
    return () => clearInterval(interval);
  }, [refreshEmailVerification]);
  
  const handleResend = async () => {
    setResendLoading(true);
    setResendSuccess(false);
    setLocalError(null);
    
    try {
      await resendVerificationEmail();
      setResendSuccess(true);
    } catch (err: any) {
      setLocalError(err.message || 'Failed to send verification email');
    } finally {
      setResendLoading(false);
    }
  };
  
  const handleRefresh = async () => {
    setRefreshLoading(true);
    setLocalError(null);
    
    try {
      const verified = await refreshEmailVerification();
      if (verified) {
        // Reload page to show main app
        window.location.reload();
      } else {
        setLocalError('Email not yet verified. Please check your inbox.');
      }
    } catch (err: any) {
      setLocalError('Failed to check verification status');
    } finally {
      setRefreshLoading(false);
    }
  };
  
  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };
  
  const displayError = localError || error;
  
  return (
    <div className="min-h-screen bg-[#0a0e1a] flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Card */}
        <div className="bg-[#0f1420] border border-gray-800/50 rounded-xl p-8 text-center">
          {/* Icon */}
          <div className="w-16 h-16 bg-amber-600/20 border border-amber-500/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <Mail className="w-8 h-8 text-amber-400" />
          </div>
          
          {/* Title */}
          <h1 className="text-2xl font-bold text-white mb-2">
            Verify Your Email
          </h1>
          
          {/* Description */}
          <p className="text-gray-400 mb-2">
            We sent a verification link to:
          </p>
          <p className="text-blue-400 font-medium mb-6">
            {user?.email || 'your email'}
          </p>
          
          {/* Instructions */}
          <div className="bg-gray-800/30 border border-gray-700/50 rounded-lg p-4 mb-6 text-left">
            <p className="text-sm text-gray-300 mb-2">
              Please check your inbox and click the verification link.
            </p>
            <p className="text-xs text-gray-500">
              Can't find it? Check your spam folder.
            </p>
          </div>
          
          {/* Success message */}
          {resendSuccess && (
            <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/30 rounded-lg mb-4 text-green-400 text-sm">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              <span>Verification email sent! Check your inbox.</span>
            </div>
          )}
          
          {/* Error message */}
          {displayError && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-lg mb-4 text-red-400 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{displayError}</span>
            </div>
          )}
          
          {/* Actions */}
          <div className="space-y-3">
            {/* Resend button */}
            <button
              onClick={handleResend}
              disabled={resendLoading}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
            >
              {resendLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Mail className="w-4 h-4" />
              )}
              Resend Verification Email
            </button>
            
            {/* Refresh button */}
            <button
              onClick={handleRefresh}
              disabled={refreshLoading}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-700/50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
            >
              {refreshLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              I've Verified My Email
            </button>
            
            {/* Sign out link */}
            <button
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-gray-400 hover:text-gray-300 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
          
          {/* Auto-refresh note */}
          <p className="text-xs text-gray-600 mt-6">
            This page will automatically update when you verify your email.
          </p>
        </div>
        
        {/* Footer */}
        <p className="text-center text-xs text-gray-600 mt-4">
          Need help?{' '}
          <a href="mailto:support@altai.dev" className="text-blue-400 hover:underline">
            Contact Support
          </a>
        </p>
      </div>
    </div>
  );
}

export default EmailVerificationGate;
