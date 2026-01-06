/**
 * MARKET DETAIL PAGE
 * 
 * Deep dive view with:
 * - "Why this assessment?"
 * - Relevant sources
 * - Assessment history
 * - Explicit uncertainty notes
 * 
 * @version 1.0.0
 */

import React from 'react';
import { MarketDetailProps, AssessmentHistoryEntry } from '../../types/ui';
import { ConfidenceBadge, ConfidenceBadgeCompact } from './ConfidenceBadge';
import { WhyThisAssessment } from './WhyThisAssessment';
import { PolymarketHandoff } from './PolymarketHandoff';
import { 
  getAnswerLabel, 
  formatRelativeTime,
  EVIDENCE_STATUS_CONFIG,
  VOCABULARY
} from '../../constants/vocabulary';

export const MarketDetailPage: React.FC<MarketDetailProps> = ({ market, onBack }) => {
  const { answer, descriptor, isPositive } = getAnswerLabel(market.probability);
  const evidenceConfig = EVIDENCE_STATUS_CONFIG[market.evidenceStatus];
  const probabilityPercent = Math.round(market.probability * 100);
  
  return (
    <div style={styles.page}>
      {/* Back button */}
      {onBack && (
        <button style={styles.backButton} onClick={onBack}>
          ← Back to markets
        </button>
      )}
      
      <div style={styles.card}>
        {/* Answer Section - Largest element */}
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
        <h1 style={styles.question}>{market.question}</h1>
        
        {/* Probability */}
        <div style={styles.probability}>{probabilityPercent}%</div>
        
        {/* Confidence Badge (visually loud) */}
        <div style={styles.confidenceSection}>
          <span style={styles.label}>Confidence:</span>
          <ConfidenceBadge level={market.confidence} showDescription />
        </div>
        
        {/* Evidence Status */}
        <div style={styles.evidenceSection}>
          <span style={styles.label}>Evidence:</span>
          <span style={styles.evidenceValue}>
            {evidenceConfig.label}
            {market.evidenceStatus === 'fallback' && (
              <span style={styles.fallbackNote}> (base-rate assessment)</span>
            )}
          </span>
        </div>
        
        {/* Last Updated */}
        <div style={styles.updatedSection}>
          <span style={styles.label}>{VOCABULARY.LAST_UPDATED}:</span>
          <span style={styles.updatedValue}>
            {formatRelativeTime(market.lastUpdated)}
          </span>
        </div>
        
        {/* Narrative (if available) */}
        {market.narrative && (
          <div style={styles.narrativeSection}>
            <p style={styles.narrative}>{market.narrative}</p>
          </div>
        )}
        
        {/* Uncertainty Notes */}
        {market.uncertaintyNotes && market.uncertaintyNotes.length > 0 && (
          <div style={styles.uncertaintySection}>
            <h3 style={styles.sectionTitle}>Uncertainty Notes</h3>
            <ul style={styles.uncertaintyList}>
              {market.uncertaintyNotes.map((note, i) => (
                <li key={i} style={styles.uncertaintyItem}>{note}</li>
              ))}
            </ul>
          </div>
        )}
        
        {/* Why This Assessment Panel */}
        <WhyThisAssessment
          keyDrivers={market.keyDrivers}
          sources={market.relevantSources}
          isExpanded={true}
        />
        
        {/* ═══════════════════════════════════════════════════════════════════════
            V1 BUILDERS ATTRIBUTION: Polymarket Handoff
            ═══════════════════════════════════════════════════════════════════════
            Direction-only assessment with explicit handoff to Polymarket.
            No trading advice. No execution. No sizing.
            ═══════════════════════════════════════════════════════════════════════ */}
        <div style={styles.handoffSection}>
          <PolymarketHandoff
            marketId={market.marketId}
            probability={market.probability}
            confidence={market.confidence}
            showAssessment={true}
          />
        </div>
        
        {/* Assessment History (collapsed by default per Polish #3) */}
        {market.assessmentHistory && market.assessmentHistory.length > 1 && (
          <AssessmentHistorySection 
            history={market.assessmentHistory}
            defaultCollapsed={true}
          />
        )}
      </div>
    </div>
  );
};

// Polish #3: History collapsed by default to preserve clarity
const AssessmentHistorySection: React.FC<{
  history: AssessmentHistoryEntry[];
  defaultCollapsed?: boolean;
}> = ({ history, defaultCollapsed = true }) => {
  const [isCollapsed, setIsCollapsed] = React.useState(defaultCollapsed);
  
  // History shows older entries only (latest is shown in main view)
  const olderEntries = history.slice(1);
  
  return (
    <div style={historyStyles.container}>
      <button 
        style={historyStyles.header}
        onClick={() => setIsCollapsed(!isCollapsed)}
      >
        <span style={historyStyles.title}>Assessment History</span>
        <span style={historyStyles.count}>
          {olderEntries.length} previous {olderEntries.length === 1 ? 'assessment' : 'assessments'}
        </span>
        <span style={historyStyles.chevron}>{isCollapsed ? '▶' : '▼'}</span>
      </button>
      
      {!isCollapsed && (
        <div style={historyStyles.list}>
          {olderEntries.map((entry) => (
            <div key={entry.assessmentId} style={historyStyles.entry}>
              <span style={historyStyles.date}>
                {formatRelativeTime(entry.timestamp)}
              </span>
              <span style={historyStyles.prob}>
                {Math.round(entry.probability * 100)}%
              </span>
              <ConfidenceBadgeCompact level={entry.confidence} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const historyStyles: Record<string, React.CSSProperties> = {
  container: {
    marginTop: '24px',
    backgroundColor: '#f8fafc',
    borderRadius: '8px',
    overflow: 'hidden'
  },
  header: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 16px',
    backgroundColor: 'transparent',
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left'
  },
  title: {
    fontSize: '14px',
    fontWeight: 600,
    color: '#64748b'
  },
  count: {
    fontSize: '12px',
    color: '#94a3b8',
    flex: 1
  },
  chevron: {
    fontSize: '10px',
    color: '#94a3b8'
  },
  list: {
    padding: '0 16px 16px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  entry: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '8px 12px',
    backgroundColor: '#ffffff',
    borderRadius: '6px',
    fontSize: '13px'
  },
  date: {
    color: '#64748b',
    minWidth: '80px'
  },
  prob: {
    fontWeight: 600,
    color: '#334155'
  }
};

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    backgroundColor: '#f1f5f9',
    padding: '24px 16px'
  },
  backButton: {
    display: 'inline-block',
    marginBottom: '16px',
    padding: '8px 16px',
    fontSize: '14px',
    color: '#64748b',
    backgroundColor: 'transparent',
    border: '1px solid #e2e8f0',
    borderRadius: '6px',
    cursor: 'pointer',
    maxWidth: '800px'
  },
  card: {
    maxWidth: '800px',
    margin: '0 auto',
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '32px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
  },
  answerSection: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '12px',
    marginBottom: '16px'
  },
  answer: {
    fontSize: '48px',
    fontWeight: 700,
    letterSpacing: '-1px'
  },
  descriptor: {
    fontSize: '20px',
    color: '#64748b'
  },
  question: {
    fontSize: '24px',
    fontWeight: 600,
    color: '#1e293b',
    margin: '0 0 24px 0',
    lineHeight: 1.4
  },
  probability: {
    fontSize: '56px',
    fontWeight: 700,
    color: '#334155',
    marginBottom: '32px'
  },
  confidenceSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '16px'
  },
  evidenceSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '16px'
  },
  updatedSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '24px',
    paddingBottom: '24px',
    borderBottom: '1px solid #e2e8f0'
  },
  label: {
    fontSize: '14px',
    fontWeight: 500,
    color: '#64748b'
  },
  evidenceValue: {
    fontSize: '14px',
    color: '#334155'
  },
  fallbackNote: {
    color: '#94a3b8',
    fontStyle: 'italic'
  },
  updatedValue: {
    fontSize: '14px',
    color: '#334155'
  },
  narrativeSection: {
    marginBottom: '24px'
  },
  narrative: {
    fontSize: '15px',
    color: '#475569',
    lineHeight: 1.7,
    margin: 0
  },
  uncertaintySection: {
    backgroundColor: '#fef9c3',
    borderRadius: '8px',
    padding: '16px',
    marginBottom: '24px'
  },
  sectionTitle: {
    fontSize: '14px',
    fontWeight: 600,
    color: '#854d0e',
    margin: '0 0 8px 0'
  },
  uncertaintyList: {
    margin: 0,
    paddingLeft: '20px'
  },
  uncertaintyItem: {
    fontSize: '13px',
    color: '#854d0e',
    marginBottom: '4px'
  },
  handoffSection: {
    marginTop: '24px',
    paddingTop: '24px',
    borderTop: '1px solid #e2e8f0'
  }
};

export default MarketDetailPage;
