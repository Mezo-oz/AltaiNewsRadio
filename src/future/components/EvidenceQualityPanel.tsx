/**
 * EVIDENCE QUALITY PANEL
 * 
 * Displays source governance metadata in a professional, non-political way.
 * Shows confidence drivers without editorializing.
 * 
 * Add to: src/components/EvidenceQualityPanel.tsx
 */

import React from 'react';

// ============================================================
// TYPES
// ============================================================

interface EvidenceMeta {
  totalSources: number;
  byTier: {
    tier1: number;
    tier2: number;
    tier3: number;
  };
  biasDistribution: Record<string, number>;
  corroboration: {
    corroborated: boolean;
    opposingBiases: string[];
    biasGroups: number;
  };
  confidenceDegraded: boolean;
  degradationReason?: string;
  warnings: string[];
}

interface EvidenceQualityPanelProps {
  evidenceMeta?: EvidenceMeta;
  sourcesUsed?: string[];
  className?: string;
  compact?: boolean;
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

const BIAS_DISPLAY_NAMES: Record<string, string> = {
  'independent': 'Independent',
  'independent_osint': 'OSINT',
  'western_public': 'Western Media',
  'russian_milblog': 'Russian Milblog',
  'ukrainian_official': 'Ukrainian Official',
  'russian_official': 'Russian Official',
  'state_media': 'State Media',
  'nationalist': 'Nationalist',
  'aggregator': 'Aggregator',
  'tabloid': 'Tabloid'
};

function getBiasDisplayName(bias: string): string {
  return BIAS_DISPLAY_NAMES[bias] || bias;
}

function getTierColor(tier: number): string {
  switch (tier) {
    case 1: return 'text-green-400';
    case 2: return 'text-yellow-400';
    case 3: return 'text-orange-400';
    default: return 'text-gray-400';
  }
}

// ============================================================
// COMPONENTS
// ============================================================

/**
 * Row component for displaying a label-value pair
 */
const Row: React.FC<{
  label: string;
  value: React.ReactNode;
  status?: 'good' | 'warn' | 'error' | 'neutral';
}> = ({ label, value, status = 'neutral' }) => {
  const statusColors = {
    good: 'text-green-400',
    warn: 'text-yellow-400',
    error: 'text-red-400',
    neutral: 'text-gray-300'
  };

  return (
    <div className="flex justify-between items-center py-1">
      <span className="text-gray-500 text-sm">{label}</span>
      <span className={`text-sm font-medium ${statusColors[status]}`}>
        {value}
      </span>
    </div>
  );
};

/**
 * Tier distribution badge
 */
const TierBadge: React.FC<{ tier: number; count: number }> = ({ tier, count }) => {
  if (count === 0) return null;
  
  const colors = {
    1: 'bg-green-900/50 text-green-400 border-green-700',
    2: 'bg-yellow-900/50 text-yellow-400 border-yellow-700',
    3: 'bg-orange-900/50 text-orange-400 border-orange-700'
  };

  return (
    <span className={`px-2 py-0.5 rounded text-xs border ${colors[tier as 1|2|3] || 'bg-gray-800 text-gray-400'}`}>
      T{tier}: {count}
    </span>
  );
};

/**
 * Confidence degradation warning banner
 */
export const ConfidenceWarning: React.FC<{ reason?: string }> = ({ reason }) => {
  if (!reason) return null;
  
  return (
    <div className="bg-yellow-900/30 border border-yellow-700/50 rounded-lg px-3 py-2 mb-3">
      <div className="flex items-start gap-2">
        <span className="text-yellow-400 text-sm">⚠️</span>
        <div>
          <p className="text-yellow-400 text-sm font-medium">Confidence Reduced</p>
          <p className="text-yellow-400/80 text-xs mt-0.5">{reason}</p>
        </div>
      </div>
    </div>
  );
};

/**
 * Main Evidence Quality Panel
 */
export const EvidenceQualityPanel: React.FC<EvidenceQualityPanelProps> = ({
  evidenceMeta,
  sourcesUsed: _sourcesUsed,  // Reserved for future use
  className = '',
  compact = false
}) => {
  if (!evidenceMeta) return null;

  const {
    totalSources,
    byTier,
    biasDistribution,
    corroboration,
    confidenceDegraded,
    degradationReason,
    warnings
  } = evidenceMeta;

  // Format bias categories for display
  const biasCategories = Object.entries(biasDistribution)
    .filter(([_, count]) => count > 0)
    .map(([bias]) => getBiasDisplayName(bias))
    .slice(0, 4); // Limit to 4 for UI

  // Corroboration status
  const corroborationStatus = corroboration.corroborated ? 'good' : 
    corroboration.biasGroups > 1 ? 'warn' : 'error';
  
  const corroborationText = corroboration.corroborated
    ? `Confirmed (${corroboration.biasGroups} groups)`
    : corroboration.biasGroups > 1
      ? `Partial (${corroboration.biasGroups} groups)`
      : 'Limited';

  if (compact) {
    // Compact version - single line summary
    return (
      <div className={`flex items-center gap-3 text-xs text-gray-400 ${className}`}>
        <span>{totalSources} sources</span>
        <span className="text-gray-600">•</span>
        <span className={getTierColor(1)}>T1:{byTier.tier1}</span>
        <span className={getTierColor(2)}>T2:{byTier.tier2}</span>
        <span className={getTierColor(3)}>T3:{byTier.tier3}</span>
        {confidenceDegraded && (
          <>
            <span className="text-gray-600">•</span>
            <span className="text-yellow-400">⚠ Reduced confidence</span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={`bg-gray-900/50 border border-gray-700/50 rounded-lg p-3 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-gray-400 text-xs font-medium uppercase tracking-wide">
          Evidence Quality
        </h4>
        {confidenceDegraded && (
          <span className="text-yellow-400 text-xs">⚠ Degraded</span>
        )}
      </div>

      {/* Confidence Warning */}
      {confidenceDegraded && degradationReason && (
        <ConfidenceWarning reason={degradationReason} />
      )}

      {/* Stats */}
      <div className="space-y-1">
        <Row 
          label="Sources Used" 
          value={totalSources}
          status={totalSources >= 3 ? 'good' : totalSources >= 1 ? 'warn' : 'error'}
        />
        
        {/* Tier Distribution */}
        <div className="flex justify-between items-center py-1">
          <span className="text-gray-500 text-sm">Tier Mix</span>
          <div className="flex gap-1">
            <TierBadge tier={1} count={byTier.tier1} />
            <TierBadge tier={2} count={byTier.tier2} />
            <TierBadge tier={3} count={byTier.tier3} />
          </div>
        </div>

        {/* Bias Coverage */}
        <Row 
          label="Bias Coverage" 
          value={biasCategories.length > 0 ? biasCategories.join(', ') : 'Unknown'}
          status={biasCategories.length >= 2 ? 'good' : 'warn'}
        />

        {/* Corroboration */}
        <Row 
          label="Corroboration" 
          value={corroborationText}
          status={corroborationStatus}
        />
      </div>

      {/* Opposing Biases Agreement (if corroborated) */}
      {corroboration.corroborated && corroboration.opposingBiases.length > 0 && (
        <div className="mt-2 pt-2 border-t border-gray-700/50">
          <p className="text-xs text-green-400/80">
            ✓ Agreement across: {corroboration.opposingBiases.join(', ')}
          </p>
        </div>
      )}

      {/* Warnings (optional, collapsed by default) */}
      {warnings.length > 0 && !confidenceDegraded && (
        <details className="mt-2 pt-2 border-t border-gray-700/50">
          <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-400">
            {warnings.length} note{warnings.length > 1 ? 's' : ''}
          </summary>
          <ul className="mt-1 space-y-0.5">
            {warnings.map((warning, i) => (
              <li key={i} className="text-xs text-gray-500">• {warning}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

/**
 * Source Badge - shows tier and bias for a single source
 */
export const SourceBadge: React.FC<{
  name: string;
  tier?: number | null;
  bias?: string | null;
  compact?: boolean;
}> = ({ name, tier, bias, compact = false }) => {
  const tierColor = tier ? getTierColor(tier) : 'text-gray-400';
  const biasDisplay = bias ? getBiasDisplayName(bias) : null;

  if (compact) {
    return (
      <span className={`inline-flex items-center gap-1 text-xs ${tierColor}`}>
        {tier && <span className="opacity-60">T{tier}</span>}
        <span>{name}</span>
      </span>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 px-2 py-1 bg-gray-800/50 rounded text-xs">
      {tier && (
        <span className={`font-medium ${tierColor}`}>T{tier}</span>
      )}
      <span className="text-gray-300">{name}</span>
      {biasDisplay && (
        <span className="text-gray-500">({biasDisplay})</span>
      )}
    </div>
  );
};

/**
 * Sources List - displays all sources used in an assessment
 */
export const SourcesList: React.FC<{
  sources: Array<{
    source: string;
    tier?: number | null;
    bias?: string | null;
    url?: string;
  }>;
  maxDisplay?: number;
}> = ({ sources, maxDisplay = 10 }) => {
  const displaySources = sources.slice(0, maxDisplay);
  const remaining = sources.length - maxDisplay;

  return (
    <div className="space-y-1">
      <h4 className="text-gray-400 text-xs font-medium uppercase tracking-wide mb-2">
        Sources ({sources.length})
      </h4>
      <div className="flex flex-wrap gap-1">
        {displaySources.map((s, i) => (
          <SourceBadge
            key={i}
            name={s.source}
            tier={s.tier}
            bias={s.bias}
            compact
          />
        ))}
        {remaining > 0 && (
          <span className="text-xs text-gray-500">+{remaining} more</span>
        )}
      </div>
    </div>
  );
};

export default EvidenceQualityPanel;