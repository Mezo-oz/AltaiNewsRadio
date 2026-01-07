import { Zap } from 'lucide-react';

interface SignpostsSectionProps {
  signposts: {
    increaseProbability?: string[];
    decreaseProbability?: string[];
  };
}

export function SignpostsSection({ signposts }: SignpostsSectionProps) {
  const hasIncrease = signposts.increaseProbability && signposts.increaseProbability.length > 0;
  const hasDecrease = signposts.decreaseProbability && signposts.decreaseProbability.length > 0;

  if (!hasIncrease && !hasDecrease) return null;

  return (
    <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
      <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
        <Zap className="w-4 h-4 text-yellow-400" />
        What Would Change This Assessment
      </h3>

      {hasIncrease && (
        <div className="mb-3">
          <p className="text-xs text-green-400 uppercase tracking-wider mb-2">↑ Would Increase Probability</p>
          <ul className="space-y-1">
            {signposts.increaseProbability!.map((signpost, index) => (
              <li key={index} className="text-sm text-gray-400 flex items-start gap-2">
                <span className="text-green-400">•</span>
                {signpost}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasDecrease && (
        <div>
          <p className="text-xs text-red-400 uppercase tracking-wider mb-2">↓ Would Decrease Probability</p>
          <ul className="space-y-1">
            {signposts.decreaseProbability!.map((signpost, index) => (
              <li key={index} className="text-sm text-gray-400 flex items-start gap-2">
                <span className="text-red-400">•</span>
                {signpost}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
