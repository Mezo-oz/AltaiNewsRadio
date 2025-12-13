import { Search, TrendingUp, TrendingDown, Filter, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Market } from '../hooks/useMarkets';

interface MarketsPanelProps {
  markets: Market[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  totalCount: number;
  loading: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function MarketsPanel({ 
  markets, 
  selectedId, 
  onSelect, 
  totalCount, 
  loading,
  isCollapsed = false,
  onToggleCollapse
}: MarketsPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'volume' | 'edge' | 'probability'>('volume');

  const filteredMarkets = markets.filter(market => 
    market.question.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sortedMarkets = [...filteredMarkets].sort((a, b) => {
    if (sortBy === 'volume') return b.volumeNum - a.volumeNum;
    if (sortBy === 'edge') return Math.abs(b.delta) - Math.abs(a.delta);
    return b.probability - a.probability;
  });

  if (isCollapsed) {
    return (
      <div className="flex flex-col h-full w-full bg-[#0f1420]">
        <button
          onClick={onToggleCollapse}
          className="h-14 flex items-center justify-center border-b border-gray-800/50 hover:bg-gray-800/50 transition-colors"
        >
          <ChevronRight className="w-4 h-4 text-gray-500" />
        </button>
        <div className="flex-1 flex items-center justify-center">
          <div className="transform -rotate-90 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <Filter className="w-3 h-3 text-gray-500" />
              <span className="text-[10px] text-gray-500 uppercase tracking-wider">Markets</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full bg-[#0f1420]">
      <div className="p-3 md:p-4 border-b border-gray-800/50">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm uppercase tracking-wider text-gray-400">Active Markets</h2>
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
          </div>
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              className="hidden lg:block p-1 hover:bg-gray-800/50 rounded transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-gray-500" />
            </button>
          )}
        </div>
        
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
          <input
            type="text"
            placeholder="Search markets..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#0a0e1a] border border-gray-800/50 rounded px-10 py-2.5 text-sm placeholder:text-gray-600 focus:outline-none focus:border-blue-500/50 transition-all text-gray-300"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-gray-600 uppercase tracking-wider hidden sm:inline">Sort:</span>
          {(['volume', 'edge', 'probability'] as const).map((sort, i) => (
            <div key={sort} className="flex items-center gap-2">
              {i > 0 && <span className="text-gray-800">|</span>}
              <button
                onClick={() => setSortBy(sort)}
                className={`px-2.5 py-1 rounded transition-all uppercase tracking-wider ${
                  sortBy === sort 
                    ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30' 
                    : 'text-gray-600 hover:text-gray-400'
                }`}
              >
                {sort === 'probability' ? 'Prob' : sort}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-center text-gray-600 text-sm">Loading markets...</div>
        ) : sortedMarkets.length === 0 ? (
          <div className="p-4 text-center text-gray-600 text-sm">No markets found</div>
        ) : (
          sortedMarkets.map((market) => (
            <button
              key={market.id}
              onClick={() => onSelect(market.id)}
              className={`w-full p-4 border-b border-gray-800/30 text-left hover:bg-gray-800/20 transition-all relative ${
                selectedId === market.id ? 'bg-blue-600/10 border-l-2 border-l-blue-500' : ''
              }`}
            >
              {selectedId === market.id && (
                <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-blue-500" />
              )}
              
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs text-blue-400 uppercase tracking-wider">{market.regionDisplay}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-gray-300 mb-2">{market.question}</p>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-baseline gap-1 mb-1">
                    <span className="text-2xl text-white tabular-nums">{market.probability}</span>
                    <span className="text-sm text-gray-500">%</span>
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    {market.delta > 0 ? (
                      <>
                        <TrendingUp className="w-3.5 h-3.5 text-green-400" />
                        <span className="text-green-400">△ +{market.delta}pts</span>
                      </>
                    ) : (
                      <>
                        <TrendingDown className="w-3.5 h-3.5 text-red-400" />
                        <span className="text-red-400">△ {market.delta}pts</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-gray-600 mb-1 uppercase tracking-wider">Volume</div>
                  <div className="text-sm text-gray-400">{market.volume}</div>
                </div>
              </div>
            </button>
          ))
        )}
      </div>
      
      {/* Bottom stats */}
      <div className="p-3 border-t border-gray-800/50 bg-[#0a0e1a]">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-600 uppercase tracking-wider">Total Markets</span>
          <span className="text-blue-400">{totalCount}</span>
        </div>
      </div>
    </div>
  );
}
