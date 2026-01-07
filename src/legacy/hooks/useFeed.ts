/**
 * USE FEED HOOK
 * 
 * Fetches and manages feed state.
 * Filters to only published markets.
 * 
 * @version 1.0.0
 */

import { useState, useEffect, useCallback } from 'react';
import { FeedState, MarketSummary, SystemStatus } from '../types/ui';

const INITIAL_FEED_STATE: FeedState = {
  markets: [],
  totalMarkets: 0,
  publishedCount: 0,
  hiddenCount: 0,
  isLoading: true,
  error: undefined
};

const INITIAL_SYSTEM_STATUS: SystemStatus = {
  isActive: true,
  marketsAssessed: 0,
  marketsHidden: 0,
  lastUpdated: new Date().toISOString()
};

interface UseFeedResult {
  feedState: FeedState;
  systemStatus: SystemStatus;
  refresh: () => Promise<void>;
}

export function useFeed(): UseFeedResult {
  const [feedState, setFeedState] = useState<FeedState>(INITIAL_FEED_STATE);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>(INITIAL_SYSTEM_STATUS);
  
  const fetchFeed = useCallback(async () => {
    setFeedState(prev => ({ ...prev, isLoading: true, error: undefined }));
    
    try {
      // TODO: Replace with actual API call
      // const response = await fetch('/api/markets');
      // const data = await response.json();
      
      // Mock data for now
      const mockMarkets: MarketSummary[] = [];
      
      const publishedMarkets = mockMarkets.filter(
        m => m.publicationStatus === 'published'
      );
      
      setFeedState({
        markets: mockMarkets,
        totalMarkets: mockMarkets.length,
        publishedCount: publishedMarkets.length,
        hiddenCount: mockMarkets.length - publishedMarkets.length,
        isLoading: false,
        error: undefined
      });
      
      setSystemStatus({
        isActive: true,
        marketsAssessed: publishedMarkets.length,
        marketsHidden: mockMarkets.length - publishedMarkets.length,
        lastUpdated: new Date().toISOString()
      });
      
    } catch (error: any) {
      setFeedState(prev => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Failed to load markets'
      }));
    }
  }, []);
  
  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);
  
  return {
    feedState,
    systemStatus,
    refresh: fetchFeed
  };
}

export default useFeed;
