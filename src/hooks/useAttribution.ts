/**
 * USE ATTRIBUTION HOOK
 * 
 * Logs builder attribution events on Polymarket handoff.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1: Direction-only attribution, no execution
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Records:
 * - Market ID
 * - Direction (YES/NO)
 * - Probability
 * - Confidence
 * - Timestamp
 * 
 * Does NOT record:
 * - Trade size
 * - Position
 * - Wallet address
 * - Order details
 * 
 * @module hooks/useAttribution
 */

import { useCallback, useRef } from 'react';
import { ref, push, serverTimestamp } from 'firebase/database';
import { db } from '../lib/firebase';
import { 
  AttributionEvent, 
  DEFAULT_HANDOFF_CONFIG,
  deriveDirectionFromProbability 
} from '../types/attribution';

// ═══════════════════════════════════════════════════════════════════════════════
// SESSION ID
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate a simple session ID for deduplication.
 */
function generateSessionId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HOOK
// ═══════════════════════════════════════════════════════════════════════════════

export interface UseAttributionOptions {
  /** User ID if authenticated */
  userId?: string;
  
  /** Enable logging (dev mode) */
  debug?: boolean;
}

export interface UseAttributionReturn {
  /**
   * Log an attribution event and open Polymarket.
   * 
   * @param marketId - Polymarket market ID
   * @param probability - Altai probability (0-100)
   * @param confidence - Altai confidence level
   * @param polymarketUrl - Optional custom Polymarket URL
   */
  handleHandoff: (
    marketId: string,
    probability: number,
    confidence: 'high' | 'medium' | 'low',
    polymarketUrl?: string
  ) => Promise<void>;
  
  /**
   * Build Polymarket URL with attribution params.
   */
  buildAttributedUrl: (baseUrl: string) => string;
}

export function useAttribution(
  options: UseAttributionOptions = {}
): UseAttributionReturn {
  const { userId, debug = false } = options;
  
  // Session ID persists for the hook lifetime
  const sessionIdRef = useRef<string>(generateSessionId());
  
  /**
   * Build Polymarket URL with builder attribution.
   */
  const buildAttributedUrl = useCallback((baseUrl: string): string => {
    const url = new URL(baseUrl);
    url.searchParams.set(
      DEFAULT_HANDOFF_CONFIG.attributionParam,
      DEFAULT_HANDOFF_CONFIG.builderId
    );
    return url.toString();
  }, []);
  
  /**
   * Log attribution event to RTDB.
   */
  const logAttribution = useCallback(async (
    event: Omit<AttributionEvent, 'timestamp' | 'source'>
  ): Promise<void> => {
    try {
      const attributionsRef = ref(db, 'system/builder-attribution/events');
      
      const fullEvent: AttributionEvent = {
        ...event,
        timestamp: Date.now(),
        source: 'altai-ui',
        sessionId: sessionIdRef.current,
        userId: userId || undefined
      };
      
      await push(attributionsRef, {
        ...fullEvent,
        _serverTimestamp: serverTimestamp()
      });
      
      if (debug) {
        console.log('[Attribution] Event logged:', fullEvent);
      }
    } catch (error) {
      // Fail silently - attribution is not critical path
      if (debug) {
        console.warn('[Attribution] Failed to log event:', error);
      }
    }
  }, [userId, debug]);
  
  /**
   * Handle handoff to Polymarket.
   * 
   * 1. Derive direction from probability
   * 2. Log attribution event
   * 3. Open Polymarket in new tab
   */
  const handleHandoff = useCallback(async (
    marketId: string,
    probability: number,
    confidence: 'high' | 'medium' | 'low',
    polymarketUrl?: string
  ): Promise<void> => {
    // Derive direction
    const { direction } = deriveDirectionFromProbability(probability);
    
    // Log attribution (async, non-blocking)
    logAttribution({
      marketId,
      direction,
      probability,
      confidence
    });
    
    // Build attributed URL
    const baseUrl = polymarketUrl || 
      `${DEFAULT_HANDOFF_CONFIG.baseUrl}/event/${marketId}`;
    const attributedUrl = buildAttributedUrl(baseUrl);
    
    if (debug) {
      console.log('[Attribution] Handoff:', {
        marketId,
        direction,
        probability,
        confidence,
        url: attributedUrl
      });
    }
    
    // Open in new tab
    window.open(attributedUrl, '_blank', 'noopener,noreferrer');
  }, [logAttribution, buildAttributedUrl, debug]);
  
  return {
    handleHandoff,
    buildAttributedUrl
  };
}

export default useAttribution;
