/**
 * SYSTEM STATUS STRIP
 * 
 * Lightweight, always-visible status strip at top of site.
 * Reassures users system is alive.
 * 
 * @version 1.0.0
 */

import React from 'react';
import { SystemStatusStripProps } from '../../types/ui';
import { VOCABULARY, formatRelativeTime } from '../../constants/vocabulary';

export const SystemStatusStrip: React.FC<SystemStatusStripProps> = ({ status }) => {
  const statusEmoji = status.isActive ? '🟢' : '🔴';
  const statusText = status.isActive ? VOCABULARY.SYSTEM_ACTIVE : 'System Inactive';
  
  return (
    <div style={styles.strip}>
      <div style={styles.content}>
        <span style={styles.status}>
          {statusEmoji} {statusText}
        </span>
        <span style={styles.separator}>|</span>
        <span style={styles.stat}>
          {status.marketsAssessed} markets assessed
        </span>
        {status.marketsHidden > 0 && (
          <>
            <span style={styles.separator}>|</span>
            <span style={styles.stat}>
              {status.marketsHidden} hidden (low evidence)
            </span>
          </>
        )}
        <span style={styles.separator}>|</span>
        <span style={styles.stat}>
          Updated {formatRelativeTime(status.lastUpdated)}
        </span>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  strip: {
    backgroundColor: '#f8fafc',
    borderBottom: '1px solid #e2e8f0',
    padding: '8px 16px',
    fontSize: '13px',
    color: '#64748b'
  },
  content: {
    maxWidth: '1200px',
    margin: '0 auto',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap'
  },
  status: {
    fontWeight: 500,
    color: '#334155'
  },
  separator: {
    color: '#cbd5e1'
  },
  stat: {
    color: '#64748b'
  }
};

export default SystemStatusStrip;
