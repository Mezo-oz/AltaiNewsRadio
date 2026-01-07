import { TrendingUp, AlertCircle, ArrowUp, ArrowDown, ArrowRight } from 'lucide-react';
import { confidenceBadgeStyles, type EnhancedDriver, type EnhancedRisk } from '../../lib/helpers';

const directionIconMap: Record<string, { icon: React.ReactNode; color: string }> = {
  increase: { icon: <ArrowUp className="w-3 h-3" />, color: 'text-green-400' },
  decrease: { icon: <ArrowDown className="w-3 h-3" />, color: 'text-red-400' },
  neutral: { icon: <ArrowRight className="w-3 h-3" />, color: 'text-gray-400' },
};

interface DriversSectionProps {
  drivers: EnhancedDriver[];
}

export function DriversSection({ drivers }: DriversSectionProps) {
  return (
    <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
      <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
        <TrendingUp className="w-4 h-4 text-green-400" />
        Key Drivers
      </h3>

      {drivers.length > 0 ? (
        <div className="space-y-2">
          {drivers.map((driver, index) => {
            const directionInfo = directionIconMap[driver.direction || 'neutral'] || directionIconMap.neutral;
            const confidenceStyle = confidenceBadgeStyles[driver.confidence || 'medium'] || confidenceBadgeStyles.medium;

            return (
              <div
                key={index}
                className="flex items-start gap-3 p-3 bg-gray-800/30 border border-gray-700/30 rounded"
              >
                <span className={`mt-0.5 flex-shrink-0 ${directionInfo.color}`}>
                  {directionInfo.icon}
                </span>
                <p className="flex-1 text-sm text-gray-300 leading-relaxed">
                  {driver.driver}
                </p>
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
  );
}

interface RisksSectionProps {
  risks: EnhancedRisk[];
}

export function RisksSection({ risks }: RisksSectionProps) {
  return (
    <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
      <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-red-400" />
        Key Risks
      </h3>

      {risks.length > 0 ? (
        <div className="space-y-2">
          {risks.map((riskItem, index) => {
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
  );
}
