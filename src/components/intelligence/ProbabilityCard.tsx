import { Target, Zap, AlertTriangle } from 'lucide-react';
import type { Market } from '../../hooks/useMarkets';

interface ProbabilityCardProps {
  market: Market;
}

export function ProbabilityCard({ market }: ProbabilityCardProps) {
  return (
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
  );
}

interface ConfidenceCoverageCardProps {
  market: Market;
  coverageLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export function ConfidenceCoverageCard({ market, coverageLevel }: ConfidenceCoverageCardProps) {
  return (
    <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
      <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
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

        <div className="bg-gray-800/30 rounded p-3">
          <div className="text-xs text-gray-600 mb-1 uppercase tracking-wider">Coverage</div>
          <div className={`text-lg uppercase ${
            coverageLevel === 'HIGH' ? 'text-green-400' :
            coverageLevel === 'LOW' ? 'text-red-400' : 'text-yellow-400'
          }`}>
            {coverageLevel}
          </div>
          <p className="text-[10px] text-gray-600 mt-1">Based on volume and recency of reporting</p>
        </div>
      </div>

      {market.confidenceDegraded && market.degradationReason && (
        <div className="flex items-start gap-2 p-3 bg-yellow-950/20 border border-yellow-700/30 rounded">
          <AlertTriangle className="w-4 h-4 text-yellow-400 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-yellow-400/90 leading-relaxed">
            {market.degradationReason}
          </p>
        </div>
      )}
    </div>
  );
}
