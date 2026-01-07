/**
 * RELEVANT SOURCES
 * 
 * Shows only sources actually used in assessment.
 * No semantic similarity suggestions.
 * No recommended content.
 * 
 * @version 1.0.0
 */

import React from 'react';
import { RelevantSourcesProps, RelevantSource } from '../../types/ui';
import { formatRelativeTime } from '../../constants/vocabulary';

// Tier labels for display
const TIER_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Primary',
  2: 'Secondary',
  3: 'State Media'
};

const SourceItem: React.FC<{ source: RelevantSource }> = ({ source }) => {
  const dateStr = formatRelativeTime(source.publishedAt);
  
  return (
    <div style={styles.sourceItem}>
      <div style={styles.sourceHeader}>
        <span style={styles.sourceName}>{source.sourceName}</span>
        <span style={styles.sourceDate}>{dateStr}</span>
        <span style={{
          ...styles.tierBadge,
          backgroundColor: source.tier === 1 ? '#dcfce7' : 
                          source.tier === 2 ? '#fef9c3' : '#fee2e2',
          color: source.tier === 1 ? '#16a34a' :
                 source.tier === 2 ? '#ca8a04' : '#dc2626'
        }}>
          {TIER_LABELS[source.tier]}
        </span>
      </div>
      
      {source.title && (
        <div style={styles.sourceTitle}>
          {source.url ? (
            <a 
              href={source.url} 
              target="_blank" 
              rel="noopener noreferrer"
              style={styles.sourceLink}
            >
              {source.title}
            </a>
          ) : (
            source.title
          )}
        </div>
      )}
      
      {source.relevanceNote && (
        <div style={styles.relevanceNote}>
          {source.relevanceNote}
        </div>
      )}
    </div>
  );
};

export const RelevantSourcesList: React.FC<RelevantSourcesProps> = ({ sources }) => {
  if (sources.length === 0) {
    return (
      <div style={styles.noSources}>
        No sources available
      </div>
    );
  }
  
  return (
    <div style={styles.container}>
      {sources.map((source, index) => (
        <SourceItem key={source.sourceId + index} source={source} />
      ))}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  sourceItem: {
    padding: '12px',
    backgroundColor: '#ffffff',
    borderRadius: '6px',
    border: '1px solid #e2e8f0'
  },
  sourceHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '6px',
    flexWrap: 'wrap'
  },
  sourceName: {
    fontWeight: 600,
    fontSize: '14px',
    color: '#334155'
  },
  sourceDate: {
    fontSize: '12px',
    color: '#94a3b8'
  },
  tierBadge: {
    fontSize: '10px',
    fontWeight: 600,
    padding: '2px 6px',
    borderRadius: '4px',
    textTransform: 'uppercase'
  },
  sourceTitle: {
    fontSize: '13px',
    color: '#475569',
    marginBottom: '4px'
  },
  sourceLink: {
    color: '#2563eb',
    textDecoration: 'none'
  },
  relevanceNote: {
    fontSize: '12px',
    color: '#64748b',
    fontStyle: 'italic'
  },
  noSources: {
    fontSize: '13px',
    color: '#94a3b8',
    fontStyle: 'italic'
  }
};

export default RelevantSourcesList;
