import { useState, useMemo } from 'react';
import { X, CheckCircle2, Zap, TrendingUp, BarChart3, Shield, Crown, Loader2, Mail, Lock, Eye, EyeOff, User, XCircle, CheckCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePayments } from '../hooks/usePayments';

// Check for dangerous patterns
const containsDangerousChars = (input: string): boolean => {
  return /[.$#\[\]\/\\<>]/.test(input);
};

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'signin' | 'signup' | 'upgrade';
}

// ═══════════════════════════════════════════════════════════════
// v1 FIX: Correct pricing constants
// Monthly: $20/month
// Annual: $180/year ($15/month equivalent)
// ═══════════════════════════════════════════════════════════════
const PRICING = {
  monthly: 20,
  annual: 180,
  annualMonthly: 15, // $15/month when paid annually
  savings: 60,       // $20*12 - $180
};

export function AuthModal({ isOpen, onClose, defaultMode = 'signin' }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'upgrade' | 'reset'>(defaultMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'annual'>('annual');
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Password validation
  const isPasswordValid = useMemo(() => password.length >= 8, [password]);
  const showPasswordHint = mode === 'signup' && password.length > 0;
  
  // Username validation
  // V1 CANONICAL: This is a LOCAL form field for username input during signup
  // NOT related to Auth displayName or profile.displayName
  const isUsernameValid = useMemo(() => usernameInput.length >= 3 && !containsDangerousChars(usernameInput), [usernameInput]);
  const showUsernameHint = mode === 'signup' && usernameInput.length > 0;
  const [loading, setLoading] = useState(false);

  const { signIn, signUp, resetPassword, error: authError } = useAuth();
  const { subscribe, loading: paymentLoading } = usePayments();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      if (mode === 'signin') {
        await signIn(email, password);
        onClose();
      } else if (mode === 'signup') {
        // Validate username
        if (!usernameInput || usernameInput.length < 3) {
          throw new Error('Username must be at least 3 characters');
        }
        if (containsDangerousChars(usernameInput)) {
          throw new Error('Username contains invalid characters');
        }
        // Validate password
        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters');
        }
        // Sanitize and submit
        
        await signUp(email, password);
        
        // ═══════════════════════════════════════════════════════════════════════════
        // V1 EMAIL VERIFICATION: Show success message instead of closing modal
        // User will be blocked by verification gate until they verify
        // ═══════════════════════════════════════════════════════════════════════════
        setSuccessMessage('Account created! Please check your email to verify your account.');
        // Don't close modal - let user see the message
        // The verification gate will handle blocking until verified
      } else if (mode === 'reset') {
        await resetPassword(email);
        setSuccessMessage('Password reset email sent! Check your inbox.');
      }
    } catch (err: any) {
      setLocalError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleUpgrade = async () => {
    await subscribe(billingPeriod);
  };

  const error = localError || authError;

  // Get current display price based on billing period
  const currentDisplayPrice = billingPeriod === 'annual' ? PRICING.annualMonthly : PRICING.monthly;
  const totalAnnual = PRICING.annual;

  // Sign In / Sign Up Forms
  const renderAuthForm = () => (
    <div className="p-6">
      <div className="grid md:grid-cols-2 gap-6">
        {/* Left side - Form */}
        <div className="bg-[#0a0e1a] border border-gray-800/50 rounded-lg p-6">
          <div className="mb-4">
            <h3 className="text-xl text-gray-100 mb-2">
              {mode === 'signin' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Reset Password'}
            </h3>
            <p className="text-sm text-gray-400">
              {mode === 'signin' ? 'Welcome back to ALTAI' : mode === 'signup' ? 'Get started with free access' : 'We\'ll send you a reset link'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded text-red-400 text-sm">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mb-4 p-3 bg-green-500/10 border border-green-500/30 rounded text-green-400 text-sm">
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs text-gray-500 mb-1 uppercase tracking-wider">Username</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Choose a username"
                    className="w-full bg-[#0f1420] border border-gray-800/50 rounded pl-10 pr-4 py-2.5 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-blue-500/50"
                  />
                </div>
                {/* Username validation hint */}
                {showUsernameHint && (
                  <div className={`flex items-center gap-2 mt-1.5 text-xs ${isUsernameValid ? 'text-green-400' : 'text-red-400'}`}>
                    {isUsernameValid ? (
                      <CheckCircle className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{isUsernameValid ? 'Username looks good' : 'Username must be 3+ characters, no special symbols'}</span>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs text-gray-500 mb-1 uppercase tracking-wider">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full bg-[#0f1420] border border-gray-800/50 rounded pl-10 pr-4 py-2.5 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-blue-500/50"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs text-gray-500 mb-1 uppercase tracking-wider">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Minimum 8 characters' : '••••••••'}
                    className="w-full bg-[#0f1420] border border-gray-800/50 rounded pl-10 pr-10 py-2.5 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-blue-500/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-400"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {/* Password validation hint */}
                {showPasswordHint && (
                  <div className={`flex items-center gap-2 mt-1.5 text-xs ${isPasswordValid ? 'text-green-400' : 'text-red-400'}`}>
                    {isPasswordValid ? (
                      <CheckCircle className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{isPasswordValid ? 'Password meets requirements' : 'Please use a secure password with 8 or more characters'}</span>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white rounded transition-colors flex items-center justify-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'signin' ? (
                'Sign In'
              ) : mode === 'signup' ? (
                'Create Account'
              ) : (
                'Send Reset Link'
              )}
            </button>
          </form>

          <div className="mt-4 text-center text-sm">
            {mode === 'signin' ? (
              <>
                <button
                  onClick={() => setMode('reset')}
                  className="text-gray-500 hover:text-gray-400 transition-colors"
                >
                  Forgot password?
                </button>
                <span className="text-gray-600 mx-2">•</span>
                <button
                  onClick={() => setMode('signup')}
                  className="text-blue-400 hover:text-blue-300 transition-colors"
                >
                  Create account
                </button>
              </>
            ) : mode === 'signup' ? (
              <button
                onClick={() => setMode('signin')}
                className="text-blue-400 hover:text-blue-300 transition-colors"
              >
                Already have an account? Sign in
              </button>
            ) : (
              <button
                onClick={() => setMode('signin')}
                className="text-blue-400 hover:text-blue-300 transition-colors"
              >
                Back to sign in
              </button>
            )}
          </div>
        </div>

        {/* Right side - Premium promo */}
        <div className="bg-gradient-to-br from-amber-900/20 to-[#0a0e1a] border border-amber-500/30 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <Crown className="w-6 h-6 text-amber-400" />
            <h3 className="text-lg text-gray-100">Premium Access</h3>
          </div>

          <p className="text-sm text-gray-400 mb-4">
            Designed for analysts, traders, and decision-makers.
          </p>

          <ul className="space-y-3 mb-6">
            {[
              'Full access to every global intelligence market',
              'Live probabilistic forecasts — updated as events unfold',
              'Model-driven analysis that fuses OSINT, markets & data',
              'Early-warning signals before narratives go mainstream',
              'Automated alerts when probabilities materially shift',
              'Transparent reasoning & confidence scoring',
            ].map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                <span className="text-sm text-gray-300">{feature}</span>
              </li>
            ))}
          </ul>

          {/* Billing toggle */}
          <div className="flex justify-center mb-3">
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded-lg p-1 flex">
              <button
                onClick={() => setBillingPeriod('monthly')}
                className={`px-4 py-1.5 rounded transition-all ${
                  billingPeriod === 'monthly' ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                onClick={() => setBillingPeriod('annual')}
                className={`px-4 py-1.5 rounded transition-all ${
                  billingPeriod === 'annual' ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Annual
                <span className="ml-1 text-[10px] text-green-400">Save ${PRICING.savings}</span>
              </button>
            </div>
          </div>

          {/* v1 FIX: Correct pricing display */}
          <div className="mb-4 text-center">
            <div className="flex items-baseline justify-center gap-1 mb-1">
              <span className="text-3xl text-white">${currentDisplayPrice}</span>
              <span className="text-gray-400">/month</span>
            </div>
            {billingPeriod === 'annual' && (
              <p className="text-xs text-gray-500">Billed annually (${totalAnnual}/year)</p>
            )}
          </div>

          <button
            onClick={handleUpgrade}
            disabled={paymentLoading}
            className="w-full px-4 py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:from-gray-600 disabled:to-gray-700 text-white rounded transition-colors shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2"
          >
            {paymentLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Crown className="w-4 h-4" />
                Upgrade to Premium
              </>
            )}
          </button>

          <p className="text-xs text-gray-500 text-center mt-3">Cancel anytime</p>
        </div>
      </div>
    </div>
  );

  // Upgrade-focused view (for existing users)
  const renderUpgradeView = () => (
    <div className="p-6">
      <div className="max-w-2xl mx-auto">
        <div className="bg-gradient-to-br from-amber-600/20 via-amber-900/30 to-[#0a0e1a] border-2 border-amber-500/50 rounded-lg p-8 mb-6">
          <div className="text-center mb-6">
            <Crown className="w-16 h-16 text-amber-400 mx-auto mb-4" />
            <h3 className="text-2xl text-gray-100 mb-2">Unlock Full Intelligence</h3>
            <p className="text-gray-400">Designed for analysts, traders, and decision-makers.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-4 mb-8">
            <div className="bg-[#0a0e1a] border border-amber-500/30 rounded-lg p-4">
              <Zap className="w-6 h-6 text-amber-400 mb-2" />
              <h4 className="text-sm text-gray-200 mb-1">Live Forecasts</h4>
              <p className="text-xs text-gray-500">Probabilistic forecasts updated as events unfold</p>
            </div>

            <div className="bg-[#0a0e1a] border border-amber-500/30 rounded-lg p-4">
              <TrendingUp className="w-6 h-6 text-green-400 mb-2" />
              <h4 className="text-sm text-gray-200 mb-1">Global Markets</h4>
              <p className="text-xs text-gray-500">Full access to every intelligence market</p>
            </div>

            <div className="bg-[#0a0e1a] border border-amber-500/30 rounded-lg p-4">
              <BarChart3 className="w-6 h-6 text-purple-400 mb-2" />
              <h4 className="text-sm text-gray-200 mb-1">Model-Driven Analysis</h4>
              <p className="text-xs text-gray-500">Fuses OSINT, markets & data signals</p>
            </div>

            <div className="bg-[#0a0e1a] border border-amber-500/30 rounded-lg p-4">
              <Shield className="w-6 h-6 text-orange-400 mb-2" />
              <h4 className="text-sm text-gray-200 mb-1">Early-Warning Signals</h4>
              <p className="text-xs text-gray-500">Alerts before narratives go mainstream</p>
            </div>
          </div>

          {/* Billing toggle */}
          <div className="flex justify-center mb-4">
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded-lg p-1 flex">
              <button
                onClick={() => setBillingPeriod('monthly')}
                className={`px-6 py-2 rounded text-sm transition-all ${
                  billingPeriod === 'monthly' ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                onClick={() => setBillingPeriod('annual')}
                className={`px-6 py-2 rounded text-sm transition-all ${
                  billingPeriod === 'annual' ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Annual
                <span className="ml-2 text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded">
                  Save ${PRICING.savings}
                </span>
              </button>
            </div>
          </div>

          {/* v1 FIX: Correct pricing display */}
          <div className="text-center mb-6">
            <div className="flex items-baseline justify-center gap-2 mb-2">
              <span className="text-4xl text-white">${currentDisplayPrice}</span>
              <span className="text-gray-400">/month</span>
            </div>
            {billingPeriod === 'annual' && (
              <p className="text-sm text-gray-500">Billed annually (${totalAnnual}/year)</p>
            )}
          </div>

          <button
            onClick={handleUpgrade}
            disabled={paymentLoading}
            className="w-full px-6 py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:from-gray-600 disabled:to-gray-700 text-white rounded-lg transition-colors shadow-lg shadow-orange-500/20 text-lg flex items-center justify-center gap-2"
          >
            {paymentLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Crown className="w-5 h-5" />
                Upgrade to Premium
              </>
            )}
          </button>
        </div>

        <div className="text-center">
          <p className="text-xs text-gray-600 mb-2">Secure payment powered by Stripe</p>
          <button
            onClick={onClose}
            className="text-sm text-gray-500 hover:text-gray-400 transition-colors"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#0f1420] border border-gray-800 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded overflow-hidden flex items-center justify-center">
              {/* V1 POLISH: Use 512px version for crisp rendering */}
              <img src="/web-app-manifest-512x512.png" alt="ALTAI" className="w-full h-full object-contain" />
            </div>
            <div>
              <h2 className="text-lg text-gray-100">ALTAI INTELLIGENCE</h2>
              <p className="text-xs text-gray-500">
                {mode === 'upgrade' ? 'Upgrade to Premium' : 'Sign In or Create Account'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-800/50 rounded transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {mode === 'upgrade' ? renderUpgradeView() : renderAuthForm()}
      </div>
    </div>
  );
}