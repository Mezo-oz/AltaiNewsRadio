/**
 * WHY THIS ASSESSMENT PANEL
 * 
 * Collapsible transparency panel showing:
 * - Key drivers (3-5 bullets max)
 * - Relevant sources
 * 
 * @version 1.0.0
 */

import React, { useState } from 'react';
import { WhyThisAssessmentProps } from '../../types/ui';
import { RelevantSourcesList } from './RelevantSources';
import { VOCABULARY } from '../../constants/vocabulary';

export const WhyThisAssessment: React.FC<WhyThisAssessmentProps> = ({
  keyDrivers,
  sources,
  isExpanded: initialExpanded = false,
  onToggle
}) => {
  const [isExpanded, setIsExpanded] = useState(initialExpanded);
  
  const handleToggle = () => {
    setIsExpanded(!isExpanded);
    onToggle?.();
  };
  
  // Limit to 5 drivers max
  const displayedDrivers = keyDrivers.slice(0, 5);
  
  return (
    <div style={styles.container}>
      {/* Header - always visible */}
      <button style={styles.header} onClick={handleToggle}>
        <span style={styles.title}>{VOCABULARY.WHY_THIS_ASSESSMENT}</span>
        <span style={styles.chevron}>{isExpanded ? '▼' : '▶'}</span>
      </button>
      
      {/* Collapsible content */}
      {isExpanded && (
        <div style={styles.content}>
          {/* Key Drivers */}
          <div style={styles.driversSection}>
            <ul style={styles.driversList}>
              {displayedDrivers.map((driver, index) => (
                <li key={index} style={styles.driverItem}>
                  {driver}
                </li>
              ))}
            </ul>
          </div>
          
          {/* Sources */}
          <div style={styles.sourcesSection}>
            <h4 style={styles.sourcesTitle}>
              {VOCABULARY.SOURCES_USED} ({sources.length})
            </h4>
            <RelevantSourcesList sources={sources} />
          </div>
        </div>
      )}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    backgroundColor: '#f8fafc',
    borderRadius: '8px',
    overflow: 'hidden',
    marginTop: '24px'
  },
  header: {
    width: '100%',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    backgroundColor: 'transparent',
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left'
  },
  title: {
    fontSize: '15px',
    fontWeight: 600,
    color: '#334155'
  },
  chevron: {
    fontSize: '12px',
    color: '#64748b'
  },
  content: {
    padding: '0 20px 20px 20px'
  },
  driversSection: {
    marginBottom: '20px'
  },
  driversList: {
    margin: 0,
    paddingLeft: '20px',
    listStyleType: 'disc'
  },
  driverItem: {
    fontSize: '14px',
    color: '#475569',
    lineHeight: 1.6,
    marginBottom: '8px'
  },
  sourcesSection: {
    borderTop: '1px solid #e2e8f0',
    paddingTop: '16px'
  },
  sourcesTitle: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#64748b',
    margin: '0 0 12px 0',
    textTransform: 'uppercase',
    letterSpacing: '0.5px'
  }
};

export default WhyThisAssessment;
