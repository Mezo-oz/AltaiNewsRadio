/**
 * POLYMARKET HANDOFF BUTTON
 * 
 * Explicit handoff to Polymarket with builder attribution.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 NON-NEGOTIABLE RULES:
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * ❌ Do NOT recommend trade size
 * ❌ Do NOT use trading terms (buy, sell, undervalued, edge, alpha, etc.)
 * ❌ Do NOT execute or route orders
 * ❌ Do NOT abstract Polymarket behind Altai UI
 * 
 * ✅ Display direction-only assessment (YES/NO with likelihood)
 * ✅ Use intelligence language, not trading language
 * ✅ Explicit handoff to Polymarket
 * ✅ Record builder attribution on click
 * 
 * @module components/ui/PolymarketHandoff
 */

import React from 'react';
import { useAttribution } from '../../hooks/useAttribution';
import { deriveDirectionFromProbability } from '../../types/attribution';

// ═══════════════════════════════════════════════════════════════════════════════
// PROPS
// ═══════════════════════════════════════════════════════════════════════════════

export interface PolymarketHandoffProps {
  /** Polymarket market/slug ID */
  marketId: string;
  
  /** Altai probability (0-100 or 0-1) */
  probability: number;
  
  /** Altai confidence level */
  confidence: 'high' | 'medium' | 'low';
  
  /** Optional custom Polymarket URL */
  polymarketUrl?: string;
  
  /** Show assessment summary above button */
  showAssessment?: boolean;
  
  /** Compact mode (smaller button) */
  compact?: boolean;
  
  /** Optional user ID for attribution */
  userId?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export const PolymarketHandoff: React.FC<PolymarketHandoffProps> = ({
  marketId,
  probability,
  confidence,
  polymarketUrl,
  showAssessment = true,
  compact = false,
  userId
}) => {
  const { handleHandoff } = useAttribution({ userId, debug: process.env.NODE_ENV === 'development' });
  
  // Normalize probability to 0-100 if needed
  const normalizedProb = probability <= 1 ? probability * 100 : probability;
  const probPercent = Math.round(normalizedProb);
  
  // Derive direction
  const { direction, likelihood } = deriveDirectionFromProbability(probPercent);
  const isYes = direction === 'YES';
  
  const handleClick = () => {
    handleHandoff(marketId, probPercent, confidence, polymarketUrl);
  };
  
  return (
    <div style={styles.container}>
      {/* Assessment Summary */}
      {showAssessment && (
        <div style={styles.assessmentSection}>
          <span style={styles.assessmentLabel}>Altai assessment:</span>
          <span style={{
            ...styles.direction,
            color: isYes ? '#16a34a' : '#dc2626'
          }}>
            {direction}
          </span>
          <span style={styles.likelihood}>
            ({likelihood}% likelihood)
          </span>
        </div>
      )}
      
      {/* OSINT Note */}
      {showAssessment && (
        <p style={styles.osintNote}>
          Based on OSINT-driven analysis.
        </p>
      )}
      
      {/* Handoff Button */}
      <button
        onClick={handleClick}
        style={compact ? styles.buttonCompact : styles.button}
        aria-label="View on Polymarket via Altai attribution"
      >
        <svg 
          style={styles.icon} 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="2"
        >
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
        View on Polymarket
        <span style={styles.attribution}>(via Altai)</span>
      </button>
      
      {/* Legal Note */}
      <p style={styles.legalNote}>
        Altai provides intelligence assessments, not trading advice.
      </p>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// COMPACT VERSION (for cards)
// ═══════════════════════════════════════════════════════════════════════════════

export const PolymarketHandoffCompact: React.FC<Omit<PolymarketHandoffProps, 'showAssessment' | 'compact'>> = (props) => {
  return <PolymarketHandoff {...props} showAssessment={false} compact={true} />;
};

// ═══════════════════════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════════════════════

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  assessmentSection: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '8px',
    flexWrap: 'wrap'
  },
  assessmentLabel: {
    fontSize: '14px',
    color: '#64748b',
    fontWeight: 500
  },
  direction: {
    fontSize: '20px',
    fontWeight: 700
  },
  likelihood: {
    fontSize: '14px',
    color: '#64748b'
  },
  osintNote: {
    fontSize: '12px',
    color: '#94a3b8',
    margin: 0,
    fontStyle: 'italic'
  },
  button: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    width: '100%',
    padding: '14px 20px',
    fontSize: '14px',
    fontWeight: 600,
    color: '#7c3aed',
    backgroundColor: '#f5f3ff',
    border: '1px solid #c4b5fd',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    textTransform: 'uppercase',
    letterSpacing: '0.5px'
  },
  buttonCompact: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    width: '100%',
    padding: '10px 16px',
    fontSize: '12px',
    fontWeight: 600,
    color: '#7c3aed',
    backgroundColor: '#f5f3ff',
    border: '1px solid #c4b5fd',
    borderRadius: '6px',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    textTransform: 'uppercase',
    letterSpacing: '0.5px'
  },
  icon: {
    width: '16px',
    height: '16px'
  },
  attribution: {
    fontSize: '11px',
    fontWeight: 400,
    color: '#a78bfa',
    textTransform: 'none'
  },
  legalNote: {
    fontSize: '10px',
    color: '#94a3b8',
    margin: 0,
    textAlign: 'center'
  }
};

export default PolymarketHandoff;
