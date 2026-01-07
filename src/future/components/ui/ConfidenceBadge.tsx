/**
 * CONFIDENCE BADGE
 * 
 * Visual badge for confidence level.
 * Must be visually loud per spec.
 * 
 * @version 1.0.0
 */

import React from 'react';
import { ConfidenceBadgeProps } from '../../types/ui';
import { CONFIDENCE_CONFIG, ConfidenceLevel } from '../../constants/vocabulary';

export const ConfidenceBadge: React.FC<ConfidenceBadgeProps> = ({ 
  level, 
  showDescription = false 
}) => {
  const config = CONFIDENCE_CONFIG[level];
  
  return (
    <div style={{
      ...styles.badge,
      backgroundColor: config.bgColor,
      color: config.color
    }}>
      <span style={styles.emoji}>{config.emoji}</span>
      <span style={styles.label}>{config.label}</span>
      {showDescription && (
        <span style={styles.description}>— {config.description}</span>
      )}
    </div>
  );
};

// Compact version for feed cards
export const ConfidenceBadgeCompact: React.FC<{ level: ConfidenceLevel }> = ({ level }) => {
  const config = CONFIDENCE_CONFIG[level];
  
  return (
    <span style={{
      ...styles.badgeCompact,
      backgroundColor: config.bgColor,
      color: config.color
    }}>
      {config.emoji} {config.label}
    </span>
  );
};

const styles: Record<string, React.CSSProperties> = {
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 12px',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: 500
  },
  badgeCompact: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '4px 8px',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: 500
  },
  emoji: {
    fontSize: '14px'
  },
  label: {
    fontWeight: 600
  },
  description: {
    fontWeight: 400,
    opacity: 0.8
  }
};

export default ConfidenceBadge;
