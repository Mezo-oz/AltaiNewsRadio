import { ChevronLeft, ChevronRight, Database, Target, BarChart3, Clock, DollarSign, Calendar } from 'lucide-react';
import { Market } from '../hooks/useMarkets';
import { useAttribution } from '../hooks/useAttribution';
import { VerificationBadge } from './VerificationBadge';
import { RelevantReporting } from './RelevantReporting';
import { formatTime, getCoverageLevel, getSourceCategories, getEnhancedDrivers, getEnhancedRisks } from '../lib/helpers';
import { DivergenceBadge, MutedEdgeNote } from './intelligence/DivergenceBadge';
import { ProbabilityCard, ConfidenceCoverageCard } from './intelligence/ProbabilityCard';
import { DriversSection, RisksSection } from './intelligence/DriversRisksSection';
import { SignpostsSection } from './intelligence/SignpostsSection';
import { SourcesSection } from './intelligence/SourcesSection';
import { PolymarketButton } from './intelligence/PolymarketButton';

interface IntelligencePanelProps {
  market: Market | null;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

function CollapsedView({ onToggleCollapse }: { onToggleCollapse?: () => void }) {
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

function EmptyState() {
  return (
    <div className="flex-1 flex items-center justify-center p-8 h-full">
      <div className="text-center">
        <Database className="w-16 h-16 text-gray-700 mx-auto mb-4" />
        <p className="text-sm text-gray-600 uppercase tracking-wider">Select market for analysis</p>
      </div>
    </div>
  );
}

export function IntelligencePanel({ market, isCollapsed = false, onToggleCollapse }: IntelligencePanelProps) {
  const { handleHandoff } = useAttribution({ debug: process.env.NODE_ENV === 'development' });

  if (isCollapsed) return <CollapsedView onToggleCollapse={onToggleCollapse} />;

  const renderEdgeIndicator = () => {
    if (!market || Math.abs(market.delta) < 10) return null;
    const showEdgeBadge = market.showEdgeBadge ?? true;
    return showEdgeBadge
      ? <DivergenceBadge delta={market.delta} />
      : <MutedEdgeNote reason={market.edgeGatingReason} />;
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
            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-base text-gray-200 mb-2 leading-relaxed">{market.question}</h3>
              {market.deadline && (
                <div className="flex items-center gap-2 mb-2">
                  <Calendar className="w-4 h-4 text-amber-400" />
                  <span className="text-sm text-amber-400 font-medium">{market.deadline}</span>
                </div>
              )}
              {renderEdgeIndicator()}
            </div>

            <ProbabilityCard market={market} />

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

            {market.bluf && (
              <div className="bg-gradient-to-r from-blue-950/40 to-[#0a0e1a] border-l-4 border-blue-500 rounded p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs uppercase tracking-wider text-blue-400 flex items-center gap-2">
                    <Target className="w-4 h-4" />
                    Assessment BLUF
                  </h3>
                  <VerificationBadge region={market.region} marketId={market.id} />
                </div>
                <p className="text-sm text-gray-200 leading-relaxed font-medium">{market.bluf}</p>
              </div>
            )}

            <ConfidenceCoverageCard market={market} coverageLevel={getCoverageLevel(market)} />
            <DriversSection drivers={getEnhancedDrivers(market)} />
            <RisksSection risks={getEnhancedRisks(market)} />

            <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Detailed Assessment
              </h3>
              <div className="text-sm text-gray-400 leading-relaxed space-y-3">
                {market.assessment ? (
                  market.assessment.split('\n\n').map((paragraph, index) => <p key={index}>{paragraph}</p>)
                ) : (
                  <p className="italic text-gray-500">
                    Altai model estimates {market.probability}% probability of {market.dominantOutcome || 'YES'},
                    while Polymarket consensus is {market.polyProb}%. This {Math.abs(market.delta)}pt gap suggests
                    the market {market.delta > 0 ? 'underestimates' : 'overestimates'} the {market.dominantOutcome || 'YES'} outcome.
                  </p>
                )}
              </div>
            </div>

            {market.referencedPackets && market.referencedPackets.length >= 2 && (
              <RelevantReporting packets={market.referencedPackets} />
            )}

            {market.signposts && <SignpostsSection signposts={market.signposts} />}
            <SourcesSection categories={getSourceCategories(market)} />

            <PolymarketButton
              onClick={() => handleHandoff(
                market.id,
                market.probability,
                market.confidence || 'medium',
                market.polymarketUrl || `https://polymarket.com/event/${market.slug}`
              )}
            />
          </div>
        ) : (
          <EmptyState />
        )}
      </div>
    </div>
  );
}
