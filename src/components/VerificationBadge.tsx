/**
 * VerificationBadge Component
 * 
 * Displays cryptographic verification status for assessments.
 * Simple badge: Pending, Verified, or Unverified
 */

import { useState, useEffect } from 'react';
import { Clock, Link2, AlertTriangle } from 'lucide-react';

interface VerificationBadgeProps {
  assessmentId: string;
  /** Override status for testing */
  status?: 'pending' | 'verified' | 'unavailable';
}

interface ProofStatus {
  status: 'pending' | 'verified' | 'unavailable';
}

export function VerificationBadge({ 
  assessmentId, 
  status: overrideStatus
}: VerificationBadgeProps) {
  const [proofStatus, setProofStatus] = useState<ProofStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (overrideStatus) {
      setProofStatus({ status: overrideStatus });
      setLoading(false);
      return;
    }

    // Fetch proof status from API
    async function fetchStatus() {
      try {
        const response = await fetch(
          `https://getproofstatus-etjmdexmpq-uc.a.run.app?assessmentId=${assessmentId}`
        );
        const data = await response.json();
        
        if (data.ok) {
          setProofStatus({ status: data.status });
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
  }, [assessmentId, overrideStatus]);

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
      label: 'Pending',
      color: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      borderColor: 'border-amber-500/30'
    },
    verified: {
      icon: Link2,
      label: 'Verified',
      color: 'text-emerald-400',
      bgColor: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/30'
    },
    unavailable: {
      icon: AlertTriangle,
      label: 'Unverified',
      color: 'text-gray-500',
      bgColor: 'bg-gray-500/10',
      borderColor: 'border-gray-500/30'
    }
  };

  const badge = badges[status];
  const Icon = badge.icon;

  return (
    <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium border ${badge.bgColor} ${badge.borderColor} ${badge.color}`}>
      <Icon className="w-3.5 h-3.5" />
      <span>{badge.label}</span>
    </div>
  );
}

/**
 * Inline verification indicator (minimal)
 */
export function VerificationIndicator({ 
  verified 
}: { 
  verified: boolean | null | undefined 
}) {
  if (verified === true) {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-400 text-xs" title="Verified">
        <Link2 className="w-3 h-3" />
      </span>
    );
  }
  
  if (verified === false) {
    return (
      <span className="inline-flex items-center gap-1 text-amber-400 text-xs" title="Pending">
        <Clock className="w-3 h-3" />
      </span>
    );
  }

  return null;
}