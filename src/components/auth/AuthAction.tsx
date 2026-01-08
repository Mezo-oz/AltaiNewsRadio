/**
 * AUTH ACTION HANDLER
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * Handles Firebase Auth action links (email verification, password reset, etc.)
 * 
 * Firebase sends users here with:
 *   /auth/action?mode=verifyEmail&oobCode=...&apiKey=...
 *   /auth/action?mode=resetPassword&oobCode=...&apiKey=...
 *   /auth/action?mode=recoverEmail&oobCode=...&apiKey=...
 * 
 * This component parses the mode and calls the appropriate Firebase Auth API.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getAuth,
  applyActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
} from 'firebase/auth';
import { CheckCircle, XCircle, Loader2, Lock, ArrowRight } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

type ActionMode = 'verifyEmail' | 'resetPassword' | 'recoverEmail' | null;
type Status = 'loading' | 'ready' | 'success' | 'error';

interface ActionState {
  mode: ActionMode;
  status: Status;
  errorMessage: string | null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export default function AuthAction() {
  const auth = getAuth();
  const navigate = useNavigate();

  const [state, setState] = useState<ActionState>({
    mode: null,
    status: 'loading',
    errorMessage: null,
  });

  // Password reset form state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Store oobCode in ref to avoid exposing in state/logs
  // ⚠️ SECURITY: Never log or store oobCode persistently - it's sensitive
  const [codeRef, setCodeRef] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode') as ActionMode;
    const code = params.get('oobCode');

    // ═══════════════════════════════════════════════════════════════════════════
    // Validate required params
    // ═══════════════════════════════════════════════════════════════════════════
    if (!code) {
      setState({
        mode: null,
        status: 'error',
        errorMessage: 'Invalid link: missing verification code.',
      });
      return;
    }

    if (!mode || !['verifyEmail', 'resetPassword', 'recoverEmail'].includes(mode)) {
      setState({
        mode: null,
        status: 'error',
        errorMessage: 'Invalid link: unknown action type.',
      });
      return;
    }

    // Store code for later use (password reset)
    setCodeRef(code);

    // ═══════════════════════════════════════════════════════════════════════════
    // Handle each mode
    // ═══════════════════════════════════════════════════════════════════════════
    
    if (mode === 'verifyEmail') {
      // ═══════════════════════════════════════════════════════════════════════════
      // V1 FIX: Email verification - apply code then RELOAD auth state
      // 
      // CRITICAL: applyActionCode() verifies email server-side, but the client
      // auth.currentUser object remains stale (emailVerified stays false) unless
      // we explicitly call reload(). Without this, the EmailVerificationGate
      // will still block the user even after successful verification.
      // ═══════════════════════════════════════════════════════════════════════════
      applyActionCode(auth, code)
        .then(async () => {
          // REQUIRED: Reload the current user to get updated emailVerified status
          if (auth.currentUser) {
            await auth.currentUser.reload();
            console.log('[AuthAction] Email verified, auth state reloaded');
          }
          
          setState({
            mode: 'verifyEmail',
            status: 'success',
            errorMessage: null,
          });
        })
        .catch((err) => {
          setState({
            mode: 'verifyEmail',
            status: 'error',
            errorMessage: getErrorMessage(err.code),
          });
        });
    } else if (mode === 'resetPassword') {
      // Password reset - verify code first, then show form
      verifyPasswordResetCode(auth, code)
        .then(() => {
          setState({
            mode: 'resetPassword',
            status: 'ready',
            errorMessage: null,
          });
        })
        .catch((err) => {
          setState({
            mode: 'resetPassword',
            status: 'error',
            errorMessage: getErrorMessage(err.code),
          });
        });
    } else if (mode === 'recoverEmail') {
      // Email recovery - apply immediately
      applyActionCode(auth, code)
        .then(() => {
          setState({
            mode: 'recoverEmail',
            status: 'success',
            errorMessage: null,
          });
        })
        .catch((err) => {
          setState({
            mode: 'recoverEmail',
            status: 'error',
            errorMessage: getErrorMessage(err.code),
          });
        });
    }
  }, [auth]);

  // ═══════════════════════════════════════════════════════════════════════════════
  // Password reset submit handler
  // ═══════════════════════════════════════════════════════════════════════════════
  const handlePasswordReset = async () => {
    setPasswordError(null);

    // Validate
    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    if (!codeRef) {
      setPasswordError('Invalid reset code. Please request a new link.');
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, codeRef, newPassword);
      setState({
        mode: 'resetPassword',
        status: 'success',
        errorMessage: null,
      });
    } catch (err: any) {
      setPasswordError(getErrorMessage(err.code));
    } finally {
      setSubmitting(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════════
  // Error message mapping
  // ═══════════════════════════════════════════════════════════════════════════════
  function getErrorMessage(code: string): string {
    switch (code) {
      case 'auth/expired-action-code':
        return 'This link has expired. Please request a new one.';
      case 'auth/invalid-action-code':
        return 'This link is invalid or has already been used.';
      case 'auth/user-disabled':
        return 'This account has been disabled.';
      case 'auth/user-not-found':
        return 'No account found for this email.';
      case 'auth/weak-password':
        return 'Password is too weak. Use at least 8 characters.';
      default:
        return 'An error occurred. Please try again or request a new link.';
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════════════════

  return (
    <div className="min-h-screen bg-[#0a0e1a] flex items-center justify-center p-4">
      <div className="bg-[#0f1420] border border-gray-800 rounded-lg p-8 max-w-md w-full">
        
        {/* Loading State */}
        {state.status === 'loading' && (
          <div className="text-center">
            <Loader2 className="w-12 h-12 text-blue-500 animate-spin mx-auto mb-4" />
            <h2 className="text-xl text-gray-100 mb-2">Processing...</h2>
            <p className="text-gray-400 text-sm">Please wait while we verify your link.</p>
          </div>
        )}

        {/* Error State */}
        {state.status === 'error' && (
          <div className="text-center">
            <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <XCircle className="w-8 h-8 text-red-500" />
            </div>
            <h2 className="text-xl text-gray-100 mb-2">
              {state.mode === 'verifyEmail' && 'Verification Failed'}
              {state.mode === 'resetPassword' && 'Reset Link Invalid'}
              {state.mode === 'recoverEmail' && 'Recovery Failed'}
              {!state.mode && 'Invalid Link'}
            </h2>
            <p className="text-gray-400 text-sm mb-6">
              {state.errorMessage || 'This link is invalid or has expired.'}
            </p>
            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg transition-colors"
            >
              Return to Home
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Email Verification Success */}
        {state.mode === 'verifyEmail' && state.status === 'success' && (
          <div className="text-center">
            <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-green-500" />
            </div>
            <h2 className="text-xl text-gray-100 mb-2">Email Verified!</h2>
            <p className="text-gray-400 text-sm mb-6">
              Your email has been verified successfully. You can now access all features.
            </p>
            <button
              onClick={() => {
                // ═══════════════════════════════════════════════════════════════════════════
                // V1 FIX: Use window.location instead of navigate() to force full page reload
                // 
                // REASON: After applyActionCode() + reload(), the Firebase user object is
                // updated server-side, but React's auth state (from onAuthStateChanged) 
                // won't automatically update because onAuthStateChanged only fires on 
                // sign-in/sign-out events, NOT on reload().
                //
                // A full page navigation ensures onAuthStateChanged fires fresh when the
                // app mounts, picking up the correct emailVerified=true status.
                // This prevents the verification gate loop.
                // ═══════════════════════════════════════════════════════════════════════════
                window.location.href = '/';
              }}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors font-medium"
            >
              Continue to App
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Password Reset Form */}
        {state.mode === 'resetPassword' && state.status === 'ready' && (
          <div>
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Lock className="w-8 h-8 text-blue-500" />
              </div>
              <h2 className="text-xl text-gray-100 mb-2">Reset Your Password</h2>
              <p className="text-gray-400 text-sm">
                Enter a new password for your account.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1 uppercase tracking-wider">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full bg-[#0a0e1a] border border-gray-800 rounded-lg px-4 py-3 text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-blue-500/50"
                  disabled={submitting}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1 uppercase tracking-wider">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full bg-[#0a0e1a] border border-gray-800 rounded-lg px-4 py-3 text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-blue-500/50"
                  disabled={submitting}
                />
              </div>

              {passwordError && (
                <p className="text-red-400 text-sm">{passwordError}</p>
              )}

              <button
                onClick={handlePasswordReset}
                disabled={submitting || !newPassword || !confirmPassword}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white rounded-lg transition-colors font-medium flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Resetting...
                  </>
                ) : (
                  'Reset Password'
                )}
              </button>
            </div>
          </div>
        )}

        {/* Password Reset Success */}
        {state.mode === 'resetPassword' && state.status === 'success' && (
          <div className="text-center">
            <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-green-500" />
            </div>
            <h2 className="text-xl text-gray-100 mb-2">Password Reset!</h2>
            <p className="text-gray-400 text-sm mb-6">
              Your password has been reset successfully. You can now sign in with your new password.
            </p>
            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors font-medium"
            >
              Sign In
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Email Recovery Success */}
        {state.mode === 'recoverEmail' && state.status === 'success' && (
          <div className="text-center">
            <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-green-500" />
            </div>
            <h2 className="text-xl text-gray-100 mb-2">Email Restored!</h2>
            <p className="text-gray-400 text-sm mb-6">
              Your email address has been restored successfully.
            </p>
            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors font-medium"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
