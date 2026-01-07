import { ExternalLink } from 'lucide-react';

interface PolymarketButtonProps {
  onClick: () => void;
}

export function PolymarketButton({ onClick }: PolymarketButtonProps) {
  return (
    <div className="space-y-2">
      <button
        onClick={onClick}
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
  );
}
