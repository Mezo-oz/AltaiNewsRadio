/**
 * EXPLAINER
 * 
 * Static page or modal explaining what Altai is/is not.
 * Prevents user confusion and misaligned expectations.
 * 
 * @version 1.0.0
 */

import React from 'react';
import { VOCABULARY, EXPLAINER_CONTENT } from '../../constants/vocabulary';

interface ExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExplainerModal: React.FC<ExplainerModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  
  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <button style={styles.closeButton} onClick={onClose}>×</button>
        <ExplainerContent />
      </div>
    </div>
  );
};

export const ExplainerContent: React.FC = () => {
  return (
    <div style={styles.content}>
      {/* What Altai Is */}
      <section style={styles.section}>
        <h2 style={styles.sectionTitle}>
          <span style={styles.checkmark}>✓</span>
          {VOCABULARY.WHAT_ALTAI_IS}
        </h2>
        <ul style={styles.list}>
          {EXPLAINER_CONTENT.whatAltaiIs.map((item, i) => (
            <li key={i} style={styles.listItem}>{item}</li>
          ))}
        </ul>
      </section>
      
      {/* What Altai Is Not */}
      <section style={styles.section}>
        <h2 style={{...styles.sectionTitle, color: '#dc2626'}}>
          <span style={styles.cross}>✗</span>
          {VOCABULARY.WHAT_ALTAI_IS_NOT}
        </h2>
        <ul style={styles.list}>
          {EXPLAINER_CONTENT.whatAltaiIsNot.map((item, i) => (
            <li key={i} style={{...styles.listItem, color: '#64748b'}}>{item}</li>
          ))}
        </ul>
      </section>
      
      {/* Methodology Note */}
      <section style={styles.methodologySection}>
        <p style={styles.methodologyText}>
          Altai only shows forecasts when sufficient evidence exists. 
          Markets with limited coverage are hidden rather than guessed.
          All assessments are traceable to specific sources.
        </p>
      </section>
    </div>
  );
};

// Standalone page version
export const ExplainerPage: React.FC = () => {
  return (
    <div style={styles.page}>
      <div style={styles.pageContent}>
        <h1 style={styles.pageTitle}>About Altai</h1>
        <ExplainerContent />
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  // Modal styles
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '16px'
  },
  modal: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    maxWidth: '500px',
    width: '100%',
    maxHeight: '90vh',
    overflow: 'auto',
    position: 'relative',
    padding: '32px'
  },
  closeButton: {
    position: 'absolute',
    top: '16px',
    right: '16px',
    width: '32px',
    height: '32px',
    border: 'none',
    backgroundColor: '#f1f5f9',
    borderRadius: '50%',
    fontSize: '20px',
    cursor: 'pointer',
    color: '#64748b'
  },
  
  // Content styles
  content: {},
  section: {
    marginBottom: '24px'
  },
  sectionTitle: {
    fontSize: '18px',
    fontWeight: 600,
    color: '#16a34a',
    margin: '0 0 12px 0',
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  checkmark: {
    fontSize: '16px'
  },
  cross: {
    fontSize: '16px'
  },
  list: {
    margin: 0,
    paddingLeft: '24px'
  },
  listItem: {
    fontSize: '15px',
    color: '#334155',
    lineHeight: 1.6,
    marginBottom: '8px'
  },
  methodologySection: {
    backgroundColor: '#f8fafc',
    borderRadius: '8px',
    padding: '16px',
    marginTop: '24px'
  },
  methodologyText: {
    fontSize: '14px',
    color: '#64748b',
    lineHeight: 1.6,
    margin: 0
  },
  
  // Page styles
  page: {
    minHeight: '100vh',
    backgroundColor: '#f1f5f9',
    padding: '48px 16px'
  },
  pageContent: {
    maxWidth: '600px',
    margin: '0 auto',
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '32px'
  },
  pageTitle: {
    fontSize: '28px',
    fontWeight: 700,
    color: '#1e293b',
    margin: '0 0 24px 0'
  }
};

export default ExplainerModal;
