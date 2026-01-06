import { Activity, AlertTriangle, Crown, LogOut, Settings } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { AuthModal } from './AuthModal';
import { UpgradeModal } from './UpgradeModal';

interface HeaderProps {
  marketCount: number;
  alertCount: number;
}

export function Header({ marketCount, alertCount }: HeaderProps) {
  const { user, profile, isSubscribed, signOut, loading } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [showUserMenu, setShowUserMenu] = useState(false);
  
  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 FIX: Separate upgrade modal for logged-in users
  // ═══════════════════════════════════════════════════════════════
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const openAuth = (mode: 'signin' | 'signup') => {
    setAuthMode(mode);
    setShowAuthModal(true);
  };

  // 🔒 v1 FIX: Direct to upgrade modal, not auth modal
  const handleUpgrade = () => {
    setShowUserMenu(false);
    setShowUpgradeModal(true);
  };

  return (
    <>
      <header className="bg-[#0f1420] border-b border-gray-800/50 px-4 md:px-6 py-3">
        <div className="flex items-center justify-between">
          {/* Left - Logo */}
          <div className="flex items-center gap-2 md:gap-3">
            <div className="w-8 h-8 md:w-10 md:h-10 rounded overflow-hidden flex items-center justify-center">
              {/* V1 POLISH: Use 512px version for crisp rendering on all displays */}
              <img src="/web-app-manifest-512x512.png" alt="Altai" className="w-full h-full object-contain" />
            </div>
            <div>
              <h1 className="text-xs md:text-sm tracking-wide text-gray-100">ALTAI INTELLIGENCE</h1>
              <p className="text-[9px] md:text-[10px] text-gray-500 uppercase tracking-wider">Polymarket Analysis System</p>
            </div>
          </div>
          
          {/* Center - Stats */}
          <div className="flex items-center gap-3 md:gap-6">
            <div className="hidden md:flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-[11px] text-gray-400">Live Data</span>
            </div>
            <div className="hidden lg:flex items-center gap-2">
              <Activity className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-[11px] text-gray-300">Active Markets: <span className="text-blue-400">{marketCount}</span></span>
            </div>
            <div className="hidden lg:flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
              <span className="text-[11px] text-gray-300">High Priority: <span className="text-orange-400">{alertCount}</span></span>
            </div>
          </div>

          {/* Right - User */}
          <div className="flex items-center gap-2">
            {loading ? (
              <div className="w-20 h-8 bg-gray-800/50 rounded animate-pulse" />
            ) : user ? (
              <div className="relative">
                <button
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-800/50 transition-colors"
                >
                  {isSubscribed ? (
                    <span className="hidden sm:flex items-center gap-1 px-2 py-0.5 bg-gradient-to-r from-amber-600/20 to-yellow-600/20 border border-amber-500/30 rounded text-[10px] text-amber-400 uppercase tracking-wider">
                      <Crown className="w-3 h-3" />
                      Pro
                    </span>
                  ) : (
                    // ═══════════════════════════════════════════════════════════════
                    // V1 IDENTITY FIX: Show username from canonical record
                    // ═══════════════════════════════════════════════════════════════
                    <span className="hidden sm:block text-[11px] text-gray-500 truncate max-w-[100px]">
                      {profile?.username || 'User'}
                    </span>
                  )}
                  <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center">
                    {/* V1 CANONICAL: Avatar initial from username only, NOT email */}
                    <span className="text-sm text-white font-medium">
                      {profile?.username?.[0]?.toUpperCase() || 'U'}
                    </span>
                  </div>
                </button>

                {/* Dropdown */}
                {showUserMenu && (
                  <>
                    {/* Backdrop to close menu */}
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setShowUserMenu(false)} 
                    />
                    
                    <div className="absolute right-0 top-full mt-2 w-56 bg-[#0f1420] border border-gray-800/50 rounded-lg shadow-xl z-50 overflow-hidden">
                      <div className="p-3 border-b border-gray-800/50 bg-gray-800/20">
                        {/* ═══════════════════════════════════════════════════════════ */}
                        {/* V1 IDENTITY FIX: Show username from canonical record        */}
                        {/* ═══════════════════════════════════════════════════════════ */}
                        <p className="text-sm text-gray-200 truncate">{profile?.username || 'User'}</p>
                        <p className="text-xs text-gray-600 truncate">@{(profile?.username || 'user').toLowerCase().replace(/\s+/g, '')}</p>
                        {isSubscribed && (
                          <span className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 bg-amber-600/20 border border-amber-500/30 rounded text-[10px] text-amber-400">
                            <Crown className="w-3 h-3" />
                            Pro Member
                          </span>
                        )}
                      </div>
                      
                      {/* ═══════════════════════════════════════════════════════════ */}
                      {/* 🔒 v1 FIX: Use handleUpgrade to open modal with Stripe      */}
                      {/* ═══════════════════════════════════════════════════════════ */}
                      {!isSubscribed && (
                        <button
                          onClick={handleUpgrade}
                          className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-amber-400 hover:bg-amber-600/10 transition-colors border-b border-gray-800/50"
                        >
                          <Crown className="w-4 h-4" />
                          Upgrade to Pro
                        </button>
                      )}

                      {/* ═══════════════════════════════════════════════════════════ */}
                      {/* 🔒 v1 FIX: Use React Router Link instead of <a href>        */}
                      {/* This ensures proper SPA navigation without full reload     */}
                      {/* ═══════════════════════════════════════════════════════════ */}
                      <Link
                        to="/account"
                        onClick={() => setShowUserMenu(false)}
                        className="flex items-center gap-2 px-3 py-2.5 text-sm text-gray-400 hover:bg-gray-800/50 transition-colors"
                      >
                        <Settings className="w-4 h-4" />
                        Account Settings
                      </Link>
                      
                      <button
                        onClick={() => {
                          signOut();
                          setShowUserMenu(false);
                        }}
                        className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-gray-400 hover:bg-gray-800/50 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAuth('signin')}
                  className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition-colors"
                >
                  Sign In
                </button>
                <button
                  onClick={() => openAuth('signup')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded text-xs text-white transition-colors"
                >
                  <Crown className="w-3 h-3" />
                  Subscribe
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <AuthModal 
        isOpen={showAuthModal} 
        onClose={() => setShowAuthModal(false)}
        defaultMode={authMode}
      />
      
      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 🔒 v1 FIX: Upgrade modal with correct $20/$180 pricing          */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
      />
    </>
  );
}