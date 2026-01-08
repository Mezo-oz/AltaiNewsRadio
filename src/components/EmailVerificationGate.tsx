/**
 * EMAIL VERIFICATION GATE
 * 
 * Blocks unverified users from accessing the app.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 AUTH FIX: Email verification is REQUIRED
 * 
 * CRITICAL BEHAVIOR:
 * - IF user.emailVerified === true → immediately redirect to "/"
 * - No waiting. No polling. No user click required.
 * - Uses window.location.replace() to avoid back-button loops
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * This component is shown when:
 * - User is authenticated (signed in)
 * - User's email is NOT verified
 * 
 * User can:
 * - Request a new verification email
 * - Sign out and try again
 * - Check if they've verified (manual refresh)
 * 
 * @module components/EmailVerificationGate
 */

import { useState, useEffect } from 'react';
import { getAuth } from 'firebase/auth';
import { Mail, RefreshCw, LogOut, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export function EmailVerificationGate() {
  const auth = getAuth();
  const { 
    user, 
    signOut, 
    resendVerificationEmail, 
    error 
  } = useAuth();
  
  const [resendLoading, setResendLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 FIX: Hard redirect if already verified
  // 
  // This catches the case where user is verified but gate is still showing.
  // Uses replace() to prevent back-button loops.
  // ═══════════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (user && user.emailVerified) {
      console.log('[EmailVerificationGate] User already verified, redirecting...');
      window.location.replace('/');
    }
  }, [user?.emailVerified]);
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 FIX: Poll for verification status every 5 seconds
  // User may have clicked the link in another tab
  // ═══════════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const interval = setInterval(async () => {
      if (auth.currentUser) {
        await auth.currentUser.reload();
        if (auth.currentUser.emailVerified) {
          console.log('[EmailVerificationGate] Polling detected verification, redirecting...');
          window.location.replace('/');
        }
      }
    }, 5000);
    
    return () => clearInterval(interval);
  }, [auth]);
  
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
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 FIX: "I've Verified My Email" button handler
  // 
  // MUST: reload auth user, then force redirect with replace()
  // DO NOT: just set React state or use navigate()
  // Firebase does not re-fire onAuthStateChanged after reload()
  // ═══════════════════════════════════════════════════════════════════════════════
  const handleRefresh = async () => {
    setRefreshLoading(true);
    setLocalError(null);
    
    try {
      if (auth.currentUser) {
        await auth.currentUser.reload();
      }
      // Force redirect - let the app re-evaluate auth state fresh
      window.location.replace('/');
    } catch (err: any) {
      setLocalError('Failed to check verification status');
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