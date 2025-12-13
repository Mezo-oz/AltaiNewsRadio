import { TrendingUp, TrendingDown, DollarSign, Clock, BarChart3, CheckCircle2, ExternalLink, Database, Zap, ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { Market } from '../hooks/useMarkets';

interface IntelligencePanelProps {
  market: Market | null;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const factors = [
  { name: 'Military operations', impact: -20, trend: 'down' as const },
  { name: 'Diplomatic channels', impact: 5, trend: 'up' as const },
  { name: 'Economic pressure', impact: -3, trend: 'down' as const },
  { name: 'Public sentiment', impact: 2, trend: 'up' as const },
];

const dataSources = [
  { name: 'NewAtlas', status: 'active', latency: '12ms' },
  { name: 'Metaculus', status: 'active', latency: '8ms' },
  { name: 'Manifold', status: 'active', latency: '15ms' },
  { name: 'NewsNow', status: 'active', latency: '22ms' },
];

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

  const formatTime = (ts?: number): string => {
    if (!ts) return 'N/A';
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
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
              <div className="flex items-center gap-2 text-xs">
                {market.delta > 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-green-400" />
                    <span className="text-green-400">YES APPEARS UNDERPRICED</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-red-400" />
                    <span className="text-red-400">NO APPEARS UNDERPRICED</span>
                  </>
                )}
              </div>
            </div>

            {/* ALTAI MODEL PROBABILITY - FEATURED */}
            <div className="bg-gradient-to-br from-blue-950/40 to-[#0a0e1a] border border-blue-500/30 rounded-lg p-4 relative">
              <div className="relative">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-blue-400" />
                    <h3 className="text-xs uppercase tracking-wider text-blue-400">Altai Model Probability</h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="text-xs text-gray-500 uppercase">Live</span>
                  </div>
                </div>
                
                <div className="flex items-center justify-center mb-4">
                  <div className="flex items-baseline justify-center gap-1">
                    <span className="text-6xl tabular-nums text-white">{market.probability}</span>
                    <span className="text-2xl text-gray-400">%</span>
                  </div>
                </div>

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
                  
                  <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-3">
                    <div className="text-xs text-gray-600 mb-1 uppercase tracking-wider">Confidence</div>
                    <div className="text-xl text-blue-400">MED+</div>
                  </div>
                </div>

                {/* Edge indicator bar */}
                <div className={`${market.delta > 0 ? 'bg-green-950/20 border-green-700/40' : 'bg-red-950/20 border-red-700/40'} border rounded p-3`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs uppercase tracking-wider flex items-center gap-2 ${market.delta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                      <Zap className="w-4 h-4" />
                      Detected Edge
                    </span>
                    <span className={`text-lg ${market.delta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {market.delta > 0 ? '+' : ''}{market.delta}%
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
                <div className="flex items-center gap-2 text-xs text-gray-600 mb-1 uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-blue-400" />
                  Updated
                </div>
                <div className="text-base text-gray-300">{formatTime(market.lastUpdated)}</div>
              </div>

              <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-3">
                <div className="flex items-center gap-2 text-xs text-gray-600 mb-1 uppercase tracking-wider">
                  <DollarSign className="w-4 h-4 text-blue-400" />
                  Volume
                </div>
                <div className="text-base text-gray-300">{market.volume}</div>
              </div>
            </div>

            {/* Action Button */}
            <button className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2">
              <Zap className="w-4 h-4" />
              Execute Trade: BUY {market.delta > 0 ? 'YES' : 'NO'}
            </button>

            {/* Impact Factors */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Impact Drivers
              </h3>
              <div className="space-y-3">
                {factors.map((factor, index) => (
                  <div key={index} className="flex items-center justify-between text-sm">
                    <span className="text-gray-400 flex-1">{factor.name}</span>
                    <div className="flex items-center gap-2">
                      {factor.trend === 'up' ? (
                        <TrendingUp className="w-4 h-4 text-green-400" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-red-400" />
                      )}
                      <span className={`${factor.impact > 0 ? 'text-green-400' : 'text-red-400'} w-14 text-right`}>
                        {factor.impact > 0 ? '+' : ''}{factor.impact}pts
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Assessment */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Assessment
              </h3>
              <p className="text-sm text-gray-400 leading-relaxed">
                {market.assessment || `Military operations reduce the probability by 20pts due to Russia's continued advances. Historical resilience claims by Putin lead to a 5pts decrease. Trial probability is ${market.probability}%, indicating a ${Math.abs(market.delta)}pts ${market.delta > 0 ? 'increase' : 'decrease'} versus market consensus. Final assessment suggests ${market.delta > 0 ? 'YES' : 'NO'} position is undervalued.`}
              </p>
            </div>

            {/* Data Sources */}
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <div className="flex items-center justify-between text-xs uppercase tracking-wider mb-3">
                <span className="text-gray-600">Data Sources</span>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span className="text-green-400">All Active</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {dataSources.map((source) => (
                  <div key={source.name} className="flex items-center justify-between bg-gray-800/30 rounded px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                      <span className="text-xs text-gray-400">{source.name}</span>
                    </div>
                    <span className="text-xs text-gray-600">{source.latency}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* View on Polymarket */}
            <a 
              href={market.polymarketUrl || `https://polymarket.com/event/${market.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-300 py-3 px-4 rounded text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              View on Polymarket
            </a>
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
