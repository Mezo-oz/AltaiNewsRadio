import { Info } from 'lucide-react';

export function DivergenceBadge({ delta }: { delta: number }) {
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

export function MutedEdgeNote({ reason }: { reason?: string }) {
  return (
    <div className="flex items-start gap-2 text-xs bg-gray-800/30 rounded px-3 py-2 border border-gray-700/30">
      <Info className="w-4 h-4 text-gray-500 flex-shrink-0 mt-0.5" />
      <span className="text-gray-400" title={reason}>
        Model estimate differs from market, but confidence is limited due to sparse or concentrated intelligence.
      </span>
    </div>
  );
}
