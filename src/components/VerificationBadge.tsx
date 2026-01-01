/**
 * VerificationBadge Component
 * 
 * Displays cryptographic verification status for assessments.
 * Shows: Pending, Verified, or Unverified
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V4 UPDATE: Now uses region/marketId to fetch proof status
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { useState, useEffect } from 'react';
import { Clock, AlertTriangle, Shield } from 'lucide-react';

interface VerificationBadgeProps {
  /** Market region (e.g., 'ukraine', 'gaza') */
  region: string;
  /** Market ID */
  marketId: string;
  /** Override status for testing */
  status?: 'pending' | 'verified' | 'unavailable';
}

interface ProofStatus {
  status: 'pending' | 'verified' | 'unavailable';
  commitmentHash?: string;
  stampedAt?: number;
}

// API endpoint - update this to your Cloud Functions URL
const PROOF_STATUS_API = 'https://us-central1-YOUR_PROJECT.cloudfunctions.net/getProofStatusFunction';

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

    async function fetchStatus() {
      try {
        const response = await fetch(
          `${PROOF_STATUS_API}?region=${encodeURIComponent(region)}&marketId=${encodeURIComponent(marketId)}`
        );
        const data = await response.json();
        
        if (data.ok) {
          setProofStatus({ 
            status: data.status,
            commitmentHash: data.commitmentHash,
            stampedAt: data.stampedAt
          });
        } else {
          setProofStatus({ status: 'unavailable' });
        }
      } catch (error) {
        console.error('[VerificationBadge] Error fetching status:', error);
        setProofStatus({ status: 'unavailable' });
      } finally {
        setLoading(false);
      }
    }

    fetchStatus();
  }, [region, marketId, overrideStatus]);

  if (loading) {
    return (
      <div className="inline-flex items-center gap-1.5 text-gray-500 text-xs">
        <div className="w-3 h-3 border border-gray-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const status = proofStatus?.status || 'unavailable';

  // Badge configuration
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
      tooltip: 'This forecast was cryptographically timestamped using OpenTimestamps, proving it existed at or before the displayed time.'
    },
    unavailable: {
      icon: AlertTriangle,
      label: 'Not Timestamped',
      shortLabel: 'Unverified',
      color: 'text-gray-500',
      bgColor: 'bg-gray-500/10',
      borderColor: 'border-gray-500/30',
      tooltip: 'Timestamp unavailable for this assessment.'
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
 */
export function VerificationIndicator({ 
  status 
}: { 
  status: 'pending' | 'verified' | 'unavailable' | null | undefined 
}) {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-400 text-xs" title="Timestamped & Verified">
        <Shield className="w-3 h-3" />
      </span>
    );
  }
  
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 text-amber-400 text-xs" title="Timestamp Pending">
        <Clock className="w-3 h-3" />
      </span>
    );
  }

  return null;
}

/**
 * Compact badge for market cards
 */
export function VerificationBadgeCompact({ 
  status 
}: { 
  status: 'pending' | 'verified' | 'unavailable' 
}) {
  const configs = {
    pending: { icon: Clock, color: 'text-amber-400' },
    verified: { icon: Shield, color: 'text-emerald-400' },
    unavailable: { icon: AlertTriangle, color: 'text-gray-500' }
  };
  
  const config = configs[status];
  const Icon = config.icon;
  
  return (
    <Icon className={`w-3.5 h-3.5 ${config.color}`} />
  );
}