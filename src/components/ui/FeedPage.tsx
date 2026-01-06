/**
 * FEED PAGE
 * 
 * Scannable list of markets.
 * Only shows published markets.
 * 
 * Shows only:
 * - Answer
 * - Probability
 * - Confidence badge
 * - Last updated
 * 
 * @version 1.0.0
 */

import React from 'react';
import { SystemStatus, FeedState } from '../../types/ui';
import { SystemStatusStrip } from './SystemStatusStrip';
import { MarketCard } from './MarketCard';
import { FEED_HEADER } from '../../constants/vocabulary';

interface FeedPageProps {
  feedState: FeedState;
  systemStatus: SystemStatus;
  onMarketClick: (marketId: string) => void;
}

export const FeedPage: React.FC<FeedPageProps> = ({
  feedState,
  systemStatus,
  onMarketClick
}) => {
  // Filter to only published markets
  const publishedMarkets = feedState.markets.filter(
    m => m.publicationStatus === 'published'
  );
  
  const hiddenCount = feedState.totalMarkets - publishedMarkets.length;
  
  return (
    <div style={styles.page}>
      {/* System Status Strip */}
      <SystemStatusStrip status={systemStatus} />
      
      {/* Feed Content */}
      <div style={styles.content}>
        {/* Header */}
        <header style={styles.header}>
          <h1 style={styles.title}>{FEED_HEADER.TITLE}</h1>
          <p style={styles.subtitle}>
            {FEED_HEADER.SUBTITLE}
            {hiddenCount > 0 && (
              <span style={styles.hiddenNote}>
                {' '}{FEED_HEADER.HIDDEN_NOTE(hiddenCount)}
              </span>
            )}
          </p>
        </header>
        
        {/* Loading State */}
        {feedState.isLoading && (
          <div style={styles.loading}>Loading markets...</div>
        )}
        
        {/* Error State */}
        {feedState.error && (
          <div style={styles.error}>{feedState.error}</div>
        )}
        
        {/* Markets List */}
        {!feedState.isLoading && !feedState.error && (
          <div style={styles.marketsList}>
            {publishedMarkets.length === 0 ? (
              <div style={styles.empty}>
                No markets with sufficient evidence at this time.
              </div>
            ) : (
              publishedMarkets.map(market => (
                <MarketCard
                  key={market.marketId}
                  market={market}
                  onClick={() => onMarketClick(market.marketId)}
                />
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    backgroundColor: '#f1f5f9'
  },
  content: {
    maxWidth: '800px',
    margin: '0 auto',
    padding: '32px 16px'
  },
  header: {
    marginBottom: '32px'
  },
  title: {
    fontSize: '28px',
    fontWeight: 700,
    color: '#1e293b',
    margin: '0 0 8px 0'
  },
  subtitle: {
    fontSize: '15px',
    color: '#64748b',
    margin: 0,
    lineHeight: 1.5
  },
  hiddenNote: {
    color: '#94a3b8'
  },
  marketsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  loading: {
    textAlign: 'center',
    padding: '48px',
    color: '#64748b',
    fontSize: '15px'
  },
  error: {
    textAlign: 'center',
    padding: '48px',
    color: '#dc2626',
    fontSize: '15px'
  },
  empty: {
    textAlign: 'center',
    padding: '48px',
    color: '#64748b',
    fontSize: '15px',
    backgroundColor: '#ffffff',
    borderRadius: '12px'
  }
};

export default FeedPage;
