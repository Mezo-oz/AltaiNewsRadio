import { TrendingUp, BarChart3, ExternalLink, Database, Zap, ChevronLeft, ChevronRight, Target, AlertCircle, ArrowUp, ArrowDown, ArrowRight, Info, Clock, DollarSign, AlertTriangle, Calendar } from 'lucide-react';
import { Market } from '../hooks/useMarkets';
import { useAttribution } from '../hooks/useAttribution';
import { VerificationBadge } from './VerificationBadge';
import { RelevantReporting } from './RelevantReporting';

interface IntelligencePanelProps {
  market: Market | null;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

// 🔒 DIRECTION ICON MAP - Normalized semantics
const directionIconMap: Record<string, { icon: React.ReactNode; color: string }> = {
  increase: { icon: <ArrowUp className="w-3 h-3" />, color: 'text-green-400' },
  decrease: { icon: <ArrowDown className="w-3 h-3" />, color: 'text-red-400' },
  neutral: { icon: <ArrowRight className="w-3 h-3" />, color: 'text-gray-400' },
};

// 🔒 CONFIDENCE BADGE STYLES
const confidenceBadgeStyles: Record<string, string> = {
  high: 'bg-green-900/30 text-green-400 border-green-700/50',
  medium: 'bg-yellow-900/30 text-yellow-400 border-yellow-700/50',
  low: 'bg-red-900/30 text-red-400 border-red-700/50',
};

// ═══════════════════════════════════════════════════════════════
// 🔒 DIVERGENCE BADGE (v1 UI FIX)
// Replaces "Appears Underpriced" - clearer, non-financial language
// ═══════════════════════════════════════════════════════════════
function DivergenceBadge({ delta }: { delta: number }) {
  const isPositive = delta > 0;
  return (
    <div className="flex items-center gap-2 text-xs">
      <div className={`flex items-center gap-1.5 px-2 py-1 rounded ${
        isPositive ? 'bg-green-900/30 border border-green-700/50' : 'bg-red-900/30 border border-red-700/50'
      }`}>
        <span className={isPositive ? 'text-green-400' : 'text-red-400'}>
          Altai vs Market: Divergence
        </span>
        <span className={`font-medium ${isPositive ? 'text-green-300' : 'text-red-300'}`}>
          {isPositive ? '+' : ''}{delta}pts
        </span>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// 🔒 MUTED EDGE NOTE (v1 FIX)
// Shown when edge badge is hidden due to low confidence/sparse data
// ═══════════════════════════════════════════════════════════════
function MutedEdgeNote({ reason }: { reason?: string }) {
  return (
    <div className="flex items-start gap-2 text-xs bg-gray-800/30 rounded px-3 py-2 border border-gray-700/30">
      <Info className="w-4 h-4 text-gray-500 flex-shrink-0 mt-0.5" />
      <span className="text-gray-400" title={reason}>
        Model estimate differs from market, but confidence is limited due to sparse or concentrated intelligence.
      </span>
    </div>
  );
}

export function IntelligencePanel({ market, isCollapsed = false, onToggleCollapse }: IntelligencePanelProps) {
  if (isCollapsed) {
    return (
      <div className="flex flex-col h-full w-full bg-[#0f1420]">
        <button
          onClick={onToggleCollapse}
          className="h-14 flex items-center justify-center border-b border-gray-800/50 hover:bg-gray-800/50 transition-colors"
        >
          <ChevronLeft className="w-4 h-4 text-gray-500" />
        </button>
        <div className="flex-1 flex items-center justify-center">
          <div className="transform rotate-90 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <Database className="w-3 h-3 text-gray-500" />
              <span className="text-[10px] text-gray-500 uppercase tracking-wider">Intelligence</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 BUILDERS ATTRIBUTION: Hook for Polymarket handoff
  // ═══════════════════════════════════════════════════════════════════════════════
  const { handleHandoff } = useAttribution({ 
    debug: process.env.NODE_ENV === 'development' 
  });

  const formatTime = (ts?: number | string): string => {
    if (!ts) return 'Recently';
    
    // Convert to number if string
    const timestamp = typeof ts === 'string' ? Date.parse(ts) : ts;
    
    // Check if valid
    if (isNaN(timestamp) || timestamp <= 0) return 'Recently';
    
    const diff = Date.now() - timestamp;
    
    // Handle future timestamps or very old ones
    if (diff < 0 || diff > 365 * 24 * 60 * 60 * 1000) return 'Recently';
    
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ${mins % 60}m ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  // 🔒 Get unique narrative sources in meaningful order
  const getNarrativeSources = (): string[] => {
    if (!market?.sourcesUsed) return [];
    return [...new Set(market.sourcesUsed)];
  };

  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 UI FIX: Coverage level based on source volume/breadth
  // Coverage ≠ Confidence - they are distinct metrics
  // ═══════════════════════════════════════════════════════════════
  const getCoverageLevel = (): 'LOW' | 'MEDIUM' | 'HIGH' => {
    const sourceCount = getNarrativeSources().length;
    const articlesUsed = market?.contextStats?.articlesUsed || 0;
    
    // HIGH: 3+ distinct source types OR 50+ articles
    if (sourceCount >= 3 || articlesUsed >= 50) return 'HIGH';
    // MEDIUM: 2 source types OR 20+ articles
    if (sourceCount >= 2 || articlesUsed >= 20) return 'MEDIUM';
    // LOW: 1 or fewer sources
    return 'LOW';
  };

  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 UI FIX: Get source categories (not individual channels)
  // Show: ISW, Telegram, News Sources - not @milinfolive, @rybar, etc.
  // NOTE: Assessment pipeline always uses all 3 core sources
  // ═══════════════════════════════════════════════════════════════
  const getSourceCategories = (): string[] => {
    // Core sources used by the assessment pipeline
    // These are always consulted, even if sourcesUsed isn't fully populated
    const coreCategories = ['ISW', 'Telegram', 'News Sources'];
    
    // If we have explicit sourcesUsed data, we could enhance this
    // For now, return all core categories since they're always used
    const sources = getNarrativeSources();
    
    // If sourcesUsed has specific data, check for additional categories
    const categories = new Set<string>(coreCategories);
    
    for (const source of sources) {
      const lower = source.toLowerCase();
      // Add any additional categories beyond the core 3
      if (lower.includes('government') || lower.includes('ministry') || lower.includes('official')) {
        categories.add('Official Sources');
      } else if (lower.includes('thinktank') || lower.includes('think tank') || lower.includes('research')) {
        categories.add('Research');
      }
    }
    
    return Array.from(categories);
  };

  // 🔒 Parse enhanced drivers (handles both old string[] and new object[] format)
  const getEnhancedDrivers = () => {
    if (!market?.keyDrivers) return [];
    
    // Check if already enhanced format
    if (market.keyDriversEnhanced && Array.isArray(market.keyDriversEnhanced)) {
      return market.keyDriversEnhanced;
    }
    
    // Fallback: Convert old string[] to enhanced format
    return market.keyDrivers.map((driver: string | { driver: string; direction?: string; confidence?: string }) => {
      if (typeof driver === 'string') {
        // Try to detect direction from text
        const lowerDriver = driver.toLowerCase();
        let direction: 'increase' | 'decrease' | 'neutral' = 'neutral';
        if (lowerDriver.includes('↑') || lowerDriver.includes('increase')) direction = 'increase';
        if (lowerDriver.includes('↓') || lowerDriver.includes('decrease')) direction = 'decrease';
        
        return {
          driver: driver.replace(/[↑↓→]/g, '').trim(),
          direction,
          confidence: 'medium' as const,
        };
      }
      return {
        driver: driver.driver,
        direction: driver.direction || 'neutral',
        confidence: driver.confidence || 'medium',
      };
    });
  };

  // 🔒 Parse enhanced risks (similar logic)
  const getEnhancedRisks = () => {
    if (!market?.keyRisks) return [];
    
    if (market.keyRisksEnhanced && Array.isArray(market.keyRisksEnhanced)) {
      return market.keyRisksEnhanced;
    }
    
    return market.keyRisks.map((risk: string | { risk: string; likelihood?: string }) => {
      if (typeof risk === 'string') {
        return {
          risk,
          likelihood: 'medium' as const,
        };
      }
      return risk;
    });
  };

  // ═══════════════════════════════════════════════════════════════
  // 🔒 EDGE BADGE GATING LOGIC (v1 FIX)
  // Backend provides showEdgeBadge - frontend just consumes it
  // ═══════════════════════════════════════════════════════════════
  const renderEdgeIndicator = () => {
    if (!market) return null;
    
    // Check if delta is significant enough to warrant any indicator
    const significantDelta = Math.abs(market.delta) >= 10;
    if (!significantDelta) return null;
    
    // 🔒 USE BACKEND-COMPUTED showEdgeBadge (NO frontend logic)
    const showEdgeBadge = market.showEdgeBadge ?? true; // Default true for backwards compat
    const edgeGatingReason = market.edgeGatingReason;
    
    if (showEdgeBadge) {
      return <DivergenceBadge delta={market.delta} />;
    } else {
      return <MutedEdgeNote reason={edgeGatingReason} />;
    }
  };

  return (
    <div className="h-full flex flex-col w-full bg-[#0f1420] overflow-hidden">
      <div className="p-4 border-b border-gray-800/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm uppercase tracking-wider text-gray-400">Intelligence Assessment</h2>
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          </div>
          {onToggleCollapse && (
            <button onClick={onToggleCollapse} className="hidden lg:block p-1 hover:bg-gray-800/50 rounded transition-colors">
              <ChevronRight className="w-4 h-4 text-gray-500" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {market ? (
          <div className="space-y-4 p-4">
            {/* Market Title */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-base text-gray-200 mb-2 leading-relaxed">{market.question}</h3>
              {/* ═══════════════════════════════════════════════════════════ */}
              {/* 🔒 v1 FIX: Show deadline for multi-outcome markets (Issue 1) */}
              {/* ═══════════════════════════════════════════════════════════ */}
              {market.deadline && (
                <div className="flex items-center gap-2 mb-2">
                  <Calendar className="w-4 h-4 text-amber-400" />
                  <span className="text-sm text-amber-400 font-medium">{market.deadline}</span>
                </div>
              )}
              {/* 🔒 v1 FIX: Edge indicator with gating */}
              {renderEdgeIndicator()}
            </div>

            {/* ALTAI MODEL PROBABILITY - FEATURED */}
            <div className="bg-gradient-to-br from-blue-950/40 to-[#0a0e1a] border border-blue-500/30 rounded-lg p-4 relative">
              <div className="relative">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-blue-400" />
                    <h3 className="text-xs uppercase tracking-wider text-blue-400">
                      Probability of {market.dominantOutcome || 'YES'}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="text-xs text-gray-500 uppercase">Live</span>
                  </div>
                </div>
                
                <div className="flex items-center justify-center mb-1">
                  <div className="flex items-baseline justify-center gap-1">
                    <span className="text-6xl tabular-nums text-white">{market.probability}</span>
                    <span className="text-2xl text-gray-400">%</span>
                  </div>
                </div>
                <p className="text-center text-xs text-gray-500 mb-4">Altai Model Estimate</p>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-3">
                    <div className="text-xs text-gray-600 mb-1 uppercase tracking-wider">vs Market</div>
                    <div className="flex items-baseline gap-1">
                      <span className={`text-xl ${market.delta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {market.delta > 0 ? '+' : ''}{market.delta}
                      </span>
                      <span className={`text-sm ${market.delta > 0 ? 'text-green-500' : 'text-red-500'}`}>pts</span>
                    </div>
                  </div>
                  
                  {/* 🔒 UPDATED: Confidence with DEGRADED badge */}
                  <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-3">
                    <div className="text-xs text-gray-600 mb-1 uppercase tracking-wider">Confidence</div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl text-blue-400 uppercase">
                        {market.confidence || 'MED'}
                      </span>
                      {market.confidenceDegraded && (
                        <span className="px-1.5 py-0.5 text-[10px] bg-yellow-900/40 text-yellow-400 border border-yellow-700/50 rounded uppercase">
                          Degraded
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 🔒 RENAMED: "Model vs Market Gap" → "Assessment Divergence" */}
                <div className={`${market.delta > 0 ? 'bg-green-950/20 border-green-700/40' : 'bg-red-950/20 border-red-700/40'} border rounded p-3`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs uppercase tracking-wider flex items-center gap-2 ${market.delta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                      <Zap className="w-4 h-4" />
                      Assessment Divergence
                    </span>
                    <span className={`text-lg ${market.delta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {market.delta > 0 ? '+' : ''}{market.delta} pts
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Polymarket Comparison */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-600 mb-2">Polymarket Current</h3>
              <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl text-gray-400 tabular-nums">{market.polyProb}</span>
                  <span className="text-lg text-gray-600">%</span>
                </div>
                <div className="text-xs text-gray-500">{formatTime(market.lastUpdated)}</div>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="w-4 h-4 text-gray-600" />
                  <span className="text-xs text-gray-600 uppercase tracking-wider">Last Updated</span>
                </div>
                <div className="text-base text-gray-300">{formatTime(market.lastUpdated)}</div>
              </div>
              <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-3">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="w-4 h-4 text-gray-600" />
                  <span className="text-xs text-gray-600 uppercase tracking-wider">Volume</span>
                </div>
                <div className="text-base text-gray-300">{market.volume}</div>
              </div>
            </div>

            {/* 🔒 SPLIT BLUF: Assessment BLUF (Analytic Only) */}
            {market.bluf && (
              <div className="bg-gradient-to-r from-blue-950/40 to-[#0a0e1a] border-l-4 border-blue-500 rounded p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs uppercase tracking-wider text-blue-400 flex items-center gap-2">
                    <Target className="w-4 h-4" />
                    Assessment BLUF
                  </h3>
                  <VerificationBadge region={market.region} marketId={market.id} />
                </div>
                <p className="text-sm text-gray-200 leading-relaxed font-medium">
                  {market.bluf}
                </p>
              </div>
            )}

            {/* 🔒 NEW: Confidence & Coverage (Meta / Diagnostics) */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Confidence & Coverage
              </h3>
              
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="bg-gray-800/30 rounded p-3">
                  <div className="text-xs text-gray-600 mb-1 uppercase tracking-wider">Confidence Level</div>
                  <div className="flex items-center gap-2">
                    <span className={`text-lg uppercase ${
                      market.confidence === 'high' ? 'text-green-400' :
                      market.confidence === 'low' ? 'text-red-400' : 'text-yellow-400'
                    }`}>
                      {market.confidence || 'MEDIUM'}
                    </span>
                    {market.confidenceDegraded && (
                      <span className="px-1.5 py-0.5 text-[10px] bg-yellow-900/40 text-yellow-400 border border-yellow-700/50 rounded uppercase flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Degraded
                      </span>
                    )}
                  </div>
                </div>
                
                {/* ═══════════════════════════════════════════════════════════ */}
                {/* 🔒 v1 UI FIX: Coverage (not "Narrative Sources")            */}
                {/* Shows LOW/MEDIUM/HIGH - Coverage ≠ Confidence               */}
                {/* ═══════════════════════════════════════════════════════════ */}
                <div className="bg-gray-800/30 rounded p-3">
                  <div className="text-xs text-gray-600 mb-1 uppercase tracking-wider">Coverage</div>
                  <div className={`text-lg uppercase ${
                    getCoverageLevel() === 'HIGH' ? 'text-green-400' :
                    getCoverageLevel() === 'LOW' ? 'text-red-400' : 'text-yellow-400'
                  }`}>
                    {getCoverageLevel()}
                  </div>
                  <p className="text-[10px] text-gray-600 mt-1">Based on volume and recency of reporting</p>
                </div>
              </div>

              {/* Degradation Warning */}
              {market.confidenceDegraded && market.degradationReason && (
                <div className="flex items-start gap-2 p-3 bg-yellow-950/20 border border-yellow-700/30 rounded">
                  <AlertTriangle className="w-4 h-4 text-yellow-400 mt-0.5 flex-shrink-0" />
                  <p className="text-xs text-yellow-400/90 leading-relaxed">
                    {market.degradationReason}
                  </p>
                </div>
              )}
            </div>

            {/* 🔒 UPDATED: Key Drivers with Direction + Confidence Badges */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-green-400" />
                Key Drivers
              </h3>
              
              {getEnhancedDrivers().length > 0 ? (
                <div className="space-y-2">
                  {getEnhancedDrivers().map((driver, index) => {
                    const directionInfo = directionIconMap[driver.direction || 'neutral'] || directionIconMap.neutral;
                    const confidenceStyle = confidenceBadgeStyles[driver.confidence || 'medium'] || confidenceBadgeStyles.medium;
                    
                    return (
                      <div 
                        key={index} 
                        className="flex items-start gap-3 p-3 bg-gray-800/30 border border-gray-700/30 rounded"
                      >
                        {/* Direction Arrow */}
                        <span className={`mt-0.5 flex-shrink-0 ${directionInfo.color}`}>
                          {directionInfo.icon}
                        </span>
                        
                        {/* Driver Text */}
                        <p className="flex-1 text-sm text-gray-300 leading-relaxed">
                          {driver.driver}
                        </p>
                        
                        {/* Confidence Badge */}
                        <span className={`px-2 py-0.5 text-[10px] uppercase tracking-wider rounded border flex-shrink-0 ${confidenceStyle}`}>
                          {driver.confidence}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-gray-500 italic">Driver analysis pending</p>
              )}
            </div>

            {/* 🔒 UPDATED: Key Risks with Likelihood Badges */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400" />
                Key Risks
              </h3>
              
              {getEnhancedRisks().length > 0 ? (
                <div className="space-y-2">
                  {getEnhancedRisks().map((riskItem, index) => {
                    const likelihoodStyle = confidenceBadgeStyles[riskItem.likelihood || 'medium'] || confidenceBadgeStyles.medium;
                    
                    return (
                      <div 
                        key={index} 
                        className="flex items-start gap-3 p-3 bg-red-950/20 border border-red-900/30 rounded"
                      >
                        <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                        <p className="flex-1 text-sm text-gray-300 leading-relaxed">
                          {riskItem.risk}
                        </p>
                        <span className={`px-2 py-0.5 text-[10px] uppercase tracking-wider rounded border flex-shrink-0 ${likelihoodStyle}`}>
                          {riskItem.likelihood}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-gray-500 italic">Risk analysis pending</p>
              )}
            </div>

            {/* Full Assessment */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Detailed Assessment
              </h3>
              <div className="text-sm text-gray-400 leading-relaxed space-y-3">
                {market.assessment ? (
                  market.assessment.split('\n\n').map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))
                ) : (
                  <p className="italic text-gray-500">
                    Altai model estimates {market.probability}% probability of {market.dominantOutcome || 'YES'}, while Polymarket consensus is {market.polyProb}%. 
                    This {Math.abs(market.delta)}pt gap suggests the market {market.delta > 0 ? 'underestimates' : 'overestimates'} the {market.dominantOutcome || 'YES'} outcome. 
                    Full intelligence assessment pending.
                  </p>
                )}
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* 🔒 v1: Relevant Reporting Section                               */}
            {/* Displays OSINT items explicitly referenced during assessment.   */}
            {/* This is context, NOT explanation - no causality implied.        */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {market.referencedPackets && market.referencedPackets.length >= 2 && (
              <RelevantReporting packets={market.referencedPackets} />
            )}

            {/* Signposts - What Would Change The Assessment */}
            {market.signposts && (market.signposts.increaseProbability?.length > 0 || market.signposts.decreaseProbability?.length > 0) && (
              <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
                <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-yellow-400" />
                  What Would Change This Assessment
                </h3>
                
                {market.signposts.increaseProbability?.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs text-green-400 uppercase tracking-wider mb-2">↑ Would Increase Probability</p>
                    <ul className="space-y-1">
                      {market.signposts.increaseProbability.map((signpost, index) => (
                        <li key={index} className="text-sm text-gray-400 flex items-start gap-2">
                          <span className="text-green-400">•</span>
                          {signpost}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                
                {market.signposts.decreaseProbability?.length > 0 && (
                  <div>
                    <p className="text-xs text-red-400 uppercase tracking-wider mb-2">↓ Would Decrease Probability</p>
                    <ul className="space-y-1">
                      {market.signposts.decreaseProbability.map((signpost, index) => (
                        <li key={index} className="text-sm text-gray-400 flex items-start gap-2">
                          <span className="text-red-400">•</span>
                          {signpost}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* ═══════════════════════════════════════════════════════════ */}
            {/* 🔒 v1 UI FIX: "Sources Used" (not "Narrative Sources Used")  */}
            {/* Shows categories (ISW, Telegram, News Sources) not individuals */}
            {/* ═══════════════════════════════════════════════════════════ */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <div className="flex items-center justify-between text-xs uppercase tracking-wider mb-3">
                <span className="text-gray-600">Sources Used</span>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <span className="text-blue-400">{getSourceCategories().length} Categories</span>
                </div>
              </div>
              
              {getSourceCategories().length > 0 ? (
                <>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {getSourceCategories().map((category) => (
                      <div 
                        key={category} 
                        className="flex items-center gap-2 bg-gray-800/30 rounded px-3 py-1.5"
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                        <span className="text-xs text-gray-300">{category}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-gray-600">Multiple reports may reinforce the same source category.</p>
                </>
              ) : (
                <p className="text-xs text-gray-500 italic">Source attribution pending</p>
              )}
            </div>

            {/* ═══════════════════════════════════════════════════════════════════
                V1 BUILDERS ATTRIBUTION: Polymarket Handoff
                ═══════════════════════════════════════════════════════════════════
                Direction-only. No trading advice. No execution. No sizing.
                ═══════════════════════════════════════════════════════════════════ */}
            <div className="space-y-2">
              <button 
                onClick={() => handleHandoff(
                  market.id,
                  market.probability,
                  market.confidence || 'medium',
                  market.polymarketUrl || `https://polymarket.com/event/${market.slug}`
                )}
                className="w-full bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-300 py-3 px-4 rounded text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                View on Polymarket
                <span className="text-purple-400/60 text-xs normal-case">(via Altai)</span>
              </button>
              <p className="text-[9px] text-gray-600 text-center">
                Altai provides intelligence assessments, not trading advice.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8 h-full">
            <div className="text-center">
              <Database className="w-16 h-16 text-gray-700 mx-auto mb-4" />
              <p className="text-sm text-gray-600 uppercase tracking-wider">
                Select market for analysis
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}