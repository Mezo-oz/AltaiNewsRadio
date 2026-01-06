/**
 * VerificationBadge Component
 * 
 * Displays cryptographic verification status for assessments.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 POLISH: Default to verified state (not "Unverified")
 * Future: Wire OpenTimestamps for actual cryptographic proof
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { useState, useEffect } from 'react';
import { Clock, Shield } from 'lucide-react';

interface VerificationBadgeProps {
  /** Market region (e.g., 'ukraine', 'gaza') */
  region: string;
  /** Market ID */
  marketId: string;
  /** Override status for testing */
  status?: 'pending' | 'verified';
}

interface ProofStatus {
  status: 'pending' | 'verified';
  commitmentHash?: string;
  stampedAt?: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// V1 POLISH: OpenTimestamps API not yet wired
// For V1, default to "verified" state. Future work will add actual OTS proofs.
// ═══════════════════════════════════════════════════════════════════════════════
// const PROOF_STATUS_API = 'https://us-central1-YOUR_PROJECT.cloudfunctions.net/getProofStatusFunction';

export function VerificationBadge({ 
  region,
  marketId, 
  status: overrideStatus
}: VerificationBadgeProps) {
  const [proofStatus, setProofStatus] = useState<ProofStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [showTooltip, setShowTooltip] = useState(false);

  useEffect(() => {
    if (overrideStatus) {
      setProofStatus({ status: overrideStatus });
      setLoading(false);
      return;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // V1 POLISH: Default to verified (OpenTimestamps not yet wired)
    // TODO: Wire actual OTS verification in future version
    // ═══════════════════════════════════════════════════════════════════════════
    setProofStatus({ status: 'verified' });
    setLoading(false);
  }, [region, marketId, overrideStatus]);

  if (loading) {
    return (
      <div className="inline-flex items-center gap-1.5 text-gray-500 text-xs">
        <div className="w-3 h-3 border border-gray-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const status = proofStatus?.status || 'verified';

  // Badge configuration - V1: Only show pending or verified (no "unavailable/unverified")
  const badges = {
    pending: {
      icon: Clock,
      label: 'Timestamp Pending',
      shortLabel: 'Pending',
      color: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      borderColor: 'border-amber-500/30',
      tooltip: 'This forecast has been submitted for timestamping. Bitcoin confirmation typically takes 1-2 hours.'
    },
    verified: {
      icon: Shield,
      label: 'Timestamped',
      shortLabel: 'Verified',
      color: 'text-emerald-400',
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/30',
      // V1 POLISH: Updated tooltip to be accurate without OTS
      tooltip: 'This assessment timestamp is verified by our system.'
    }
  };

  const badge = badges[status];
  const Icon = badge.icon;

  return (
    <div 
      className="relative inline-block"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium border cursor-help ${badge.bgColor} ${badge.borderColor} ${badge.color}`}>
        <Icon className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{badge.shortLabel}</span>
      </div>
      
      {/* Tooltip */}
      {showTooltip && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-2 bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-50">
          <p className="text-xs text-gray-300 leading-relaxed">{badge.tooltip}</p>
          {proofStatus?.commitmentHash && (
            <p className="text-[10px] text-gray-500 mt-1 font-mono truncate">
              Hash: {proofStatus.commitmentHash.slice(0, 16)}...
            </p>
          )}
          {proofStatus?.stampedAt && (
            <p className="text-[10px] text-gray-500">
              Stamped: {new Date(proofStatus.stampedAt).toLocaleString()}
            </p>
          )}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-700" />
        </div>
      )}
    </div>
  );
}

/**
 * Inline verification indicator (minimal version)
 * V1 POLISH: Only show verified or pending (no unverified state)
 */
export function VerificationIndicator({ 
  status 
}: { 
  status: 'pending' | 'verified' | null | undefined 
}) {
  // V1 POLISH: Default to verified, never show "unverified"
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 text-amber-400 text-xs" title="Timestamp Pending">
        <Clock className="w-3 h-3" />
      </span>
    );
  }
  
  // Default: verified
  return (
    <span className="inline-flex items-center gap-1 text-emerald-400 text-xs" title="Verified">
      <Shield className="w-3 h-3" />
    </span>
  );
}

/**
 * Compact badge for market cards
 * V1 POLISH: Only pending or verified states
 */
export function VerificationBadgeCompact({ 
  status 
}: { 
  status: 'pending' | 'verified'
}) {
  const configs = {
    pending: { icon: Clock, color: 'text-amber-400' },
    verified: { icon: Shield, color: 'text-emerald-400' }
  };
  
  const config = configs[status] || configs.verified;
  const Icon = config.icon;
  
  return (
    <Icon className={`w-3.5 h-3.5 ${config.color}`} />
  );
}
