/**
 * MARKET CARD
 * 
 * Answer-first card layout per spec:
 * Answer → Probability → Confidence → Evidence
 * 
 * @version 1.0.0
 */

import React from 'react';
import { MarketCardProps } from '../../types/ui';
import { ConfidenceBadgeCompact } from './ConfidenceBadge';
import { 
  getAnswerLabel, 
  formatRelativeTime,
  EVIDENCE_STATUS_CONFIG,
  VOCABULARY
} from '../../constants/vocabulary';

export const MarketCard: React.FC<MarketCardProps> = ({ market, onClick }) => {
  const { answer, descriptor, isPositive } = getAnswerLabel(market.probability);
  const evidenceConfig = EVIDENCE_STATUS_CONFIG[market.evidenceStatus];
  const probabilityPercent = Math.round(market.probability * 100);
  
  return (
    <div style={styles.card} onClick={onClick}>
      {/* Answer Headline - THE MOST PROMINENT ELEMENT */}
      <div style={styles.answerSection}>
        <span style={{
          ...styles.answer,
          color: isPositive ? '#16a34a' : '#dc2626'
        }}>
          {answer}
        </span>
        <span style={styles.descriptor}>— {descriptor}</span>
      </div>
      
      {/* Question */}
      <h3 style={styles.question}>
        {market.shortQuestion || market.question}
      </h3>
      
      {/* Probability (secondary) */}
      <div style={styles.probability}>
        {probabilityPercent}%
      </div>
      
      {/* Meta row: Confidence + Evidence + Updated */}
      <div style={styles.metaRow}>
        <ConfidenceBadgeCompact level={market.confidence} />
        <span style={styles.metaSeparator}>•</span>
        <span style={styles.evidence}>{evidenceConfig.label}</span>
        <span style={styles.metaSeparator}>•</span>
        <span style={styles.updated}>
          {VOCABULARY.LAST_UPDATED}: {formatRelativeTime(market.lastUpdated)}
        </span>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  card: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    cursor: 'pointer',
    transition: 'box-shadow 0.2s',
    // Generous whitespace per spec
    marginBottom: '16px'
  },
  answerSection: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '8px',
    marginBottom: '12px'
  },
  answer: {
    fontSize: '28px',
    fontWeight: 700,
    letterSpacing: '-0.5px'
  },
  descriptor: {
    fontSize: '16px',
    color: '#64748b',
    fontWeight: 400
  },
  question: {
    fontSize: '18px',
    fontWeight: 500,
    color: '#1e293b',
    margin: '0 0 16px 0',
    lineHeight: 1.4
  },
  probability: {
    fontSize: '32px',
    fontWeight: 600,
    color: '#334155',
    marginBottom: '16px'
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '8px',
    fontSize: '13px',
    color: '#64748b'
  },
  metaSeparator: {
    color: '#cbd5e1'
  },
  evidence: {
    color: '#64748b'
  },
  updated: {
    color: '#94a3b8'
  }
};

export default MarketCard;
