import { useState, useMemo } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';

import './lib/firebase';

import { Header } from './components/Header';
import { MarketsPanel } from './components/MarketsPanel';
import { MapView } from './components/MapView';
import { AlertsPanel } from './components/AlertsPanel';
import { IntelligencePanel } from './components/IntelligencePanel';
import { ResizablePanel } from './components/ResizablePanel';
import { AccountPage } from './components/AccountPage';
import { SeoMeta, shouldNoIndex } from './components/SeoMeta';

import { useMarkets } from './hooks/useMarkets';
import { useFeatures } from './hooks/useFeatures';
import { useAlerts } from './hooks/useAlerts';

import { TrendingUp, Map, BarChart3 } from 'lucide-react';

import AuthAction from './components/auth/AuthAction';

export default function App() {
  const location = useLocation();
  const noIndex = shouldNoIndex(location.pathname);
  
  return (
    <>
      {/* ═══════════════════════════════════════════════════════════════
          V1 SEO: Dynamic meta tags based on route
          - Public pages: index, follow
          - Account/Auth pages: noindex, nofollow
          ═══════════════════════════════════════════════════════════════ */}
      <SeoMeta 
        title={noIndex ? 'Account' : 'Geopolitical Intelligence'}
        description="AI-powered OSINT analysis and probability forecasting for geopolitical events."
        noIndex={noIndex}
      />
      
      <Routes>
        {/* Firebase Auth action handler */}
        <Route path="/auth/action" element={<AuthAction />} />

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 🔒 v1 FIX: /account route for account settings                  */}
      {/* NOTE: No /pricing route - all upgrades use UpgradeModal         */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <Route path="/account" element={<AccountPage />} />

      {/* Main application */}
      <Route path="/*" element={<MainApp />} />
    </Routes>
    </>
  );
}

/**
 * Main application UI
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V4 UPDATE: Region handling changed
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * OLD: Region tabs in MapView controlled which markets were shown
 * NEW: Map has location search bar (not tied to markets)
 *      Markets are fetched across ALL regions
 *      Region is derived from market data, not UI selection
 * 
 * This aligns with V4 contract: "Regions are metadata, not configuration"
 * ═══════════════════════════════════════════════════════════════════════════════
 */
function MainApp() {
  const [selectedMarketId, setSelectedMarketId] = useState<string | null>(null);
  const [marketsCollapsed, setMarketsCollapsed] = useState(false);
  const [intelligenceCollapsed, setIntelligenceCollapsed] = useState(false);
  const [mobileTab, setMobileTab] = useState<'markets' | 'map' | 'intel'>('map');

  // ═══════════════════════════════════════════════════════════════
  // V4: Fetch ALL markets (no region filter)
  // NOTE: useMarkets hook needs to be updated to support no-argument call
  // ═══════════════════════════════════════════════════════════════
  const { markets, loading: marketsLoading, totalCount } = useMarkets();
  const { features, total: featureCount } = useFeatures();
  const { alerts, formatTime } = useAlerts(markets);

  // Selected market
  const selectedMarket = useMemo(() => {
    if (!selectedMarketId) return null;
    return markets.find(m => m.id === selectedMarketId) || null;
  }, [selectedMarketId, markets]);

  // Header stats
  const marketCount = totalCount || 120;
  const highPriorityCount = useMemo(() => {
    return markets.filter(m => Math.abs(m.delta) >= 10).length;
  }, [markets]);
  const alertCount = highPriorityCount || alerts.length || 50;

  return (
    <div className="h-screen flex flex-col bg-[#0a0e1a] text-gray-200">
      <Header marketCount={marketCount} alertCount={alertCount} />

      {/* Mobile Tab Navigation */}
      <div className="lg:hidden flex border-b border-gray-800/50 bg-[#0f1420]">
        <button
          onClick={() => setMobileTab('markets')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs uppercase tracking-wider transition-colors ${
            mobileTab === 'markets'
              ? 'text-blue-400 bg-blue-600/10 border-b-2 border-blue-500'
              : 'text-gray-500'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span className="hidden sm:inline">Markets</span>
        </button>

        <button
          onClick={() => setMobileTab('map')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs uppercase tracking-wider transition-colors ${
            mobileTab === 'map'
              ? 'text-blue-400 bg-blue-600/10 border-b-2 border-blue-500'
              : 'text-gray-500'
          }`}
        >
          <Map className="w-4 h-4" />
          <span className="hidden sm:inline">Map</span>
        </button>

        <button
          onClick={() => setMobileTab('intel')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs uppercase tracking-wider transition-colors ${
            mobileTab === 'intel'
              ? 'text-blue-400 bg-blue-600/10 border-b-2 border-blue-500'
              : 'text-gray-500'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span className="hidden sm:inline">Intel</span>
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel - Markets */}
        <div
          className={`border-r border-gray-800/50 flex-shrink-0 ${
            mobileTab === 'markets' ? 'flex' : 'hidden'
          } lg:flex`}
        >
          <ResizablePanel
            side="left"
            defaultWidth={320}
            minWidth={280}
            maxWidth={500}
            isCollapsed={marketsCollapsed}
            collapsedWidth={48}
          >
            <MarketsPanel
              markets={markets}
              selectedId={selectedMarketId}
              onSelect={setSelectedMarketId}
              totalCount={totalCount}
              loading={marketsLoading}
              isCollapsed={marketsCollapsed}
              onToggleCollapse={() => setMarketsCollapsed(!marketsCollapsed)}
            />
          </ResizablePanel>
        </div>

        {/* Center - Map (with location search, no region props) */}
        <div
          className={`flex-1 relative ${
            mobileTab === 'map' ? 'flex' : 'hidden'
          } lg:flex`}
        >
          <MapView
            features={features}
            featureCount={featureCount}
          />

          <div className="hidden lg:block">
            <AlertsPanel alerts={alerts} formatTime={formatTime} />
          </div>
        </div>

        {/* Right Panel - Intelligence */}
        <div
          className={`border-l border-gray-800/50 flex-shrink-0 ${
            mobileTab === 'intel' ? 'flex' : 'hidden'
          } lg:flex`}
        >
          <ResizablePanel
            side="right"
            defaultWidth={384}
            minWidth={320}
            maxWidth={550}
            isCollapsed={intelligenceCollapsed}
            collapsedWidth={48}
          >
            <IntelligencePanel
              market={selectedMarket}
              isCollapsed={intelligenceCollapsed}
              onToggleCollapse={() =>
                setIntelligenceCollapsed(!intelligenceCollapsed)
              }
            />
          </ResizablePanel>
        </div>
      </div>
    </div>
  );
}