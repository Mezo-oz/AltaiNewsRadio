import { useState, useEffect } from 'react';
import { ref, onValue, off } from 'firebase/database';
import { db } from '../lib/firebase';
import { RegionId, REGIONS } from '../lib/config';

// ═══════════════════════════════════════════════════════════════
// 🔒 v1 FIX: Helper to extract deadline from slug (Issue 1)
// Multi-outcome markets have slugs like:
// - will-russia-test-a-nuclear-weapon-by-december-31-2025
// - will-ukraine-recognize-russian-sovereignty-by-june-30-2026
// ═══════════════════════════════════════════════════════════════

const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'
];

const MONTH_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

/**
 * Format ISO date string to readable format (e.g., "Dec 31, 2025")
 */
function formatIsoDate(isoString: string): string | null {
  if (!isoString) return null;
  
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return null;
    
    const month = MONTH_ABBR[date.getUTCMonth()];
    const day = date.getUTCDate();
    const year = date.getUTCFullYear();
    
    return `${month} ${day}, ${year}`;
  } catch {
    return null;
  }
}

function extractDeadlineFromSlug(slug: string): string | null {
  if (!slug) return null;
  
  const lower = slug.toLowerCase();
  
  // Pattern: by-month-day-year (e.g., by-december-31-2025)
  const byPattern = /by-([a-z]+)-(\d{1,2})-(\d{4})/i;
  const byMatch = lower.match(byPattern);
  
  if (byMatch) {
    const [, month, day, year] = byMatch;
    if (MONTH_NAMES.includes(month)) {
      // Format as "Dec 31, 2025"
      const monthAbbr = month.charAt(0).toUpperCase() + month.slice(1, 3);
      return `${monthAbbr} ${day}, ${year}`;
    }
  }
  
  // Pattern: before-month-day-year
  const beforePattern = /before-([a-z]+)-(\d{1,2})-(\d{4})/i;
  const beforeMatch = lower.match(beforePattern);
  
  if (beforeMatch) {
    const [, month, day, year] = beforeMatch;
    if (MONTH_NAMES.includes(month)) {
      const monthAbbr = month.charAt(0).toUpperCase() + month.slice(1, 3);
      return `Before ${monthAbbr} ${day}, ${year}`;
    }
  }
  
  // Pattern: in-year (e.g., in-2025)
  const inYearPattern = /in-(\d{4})(?:-|$)/;
  const inYearMatch = lower.match(inYearPattern);
  
  if (inYearMatch) {
    return `In ${inYearMatch[1]}`;
  }
  
  // Pattern: year only at end (e.g., -2025, -2026)
  const yearEndPattern = /-(\d{4})$/;
  const yearEndMatch = lower.match(yearEndPattern);
  
  if (yearEndMatch) {
    // Only return if "by" appears in the slug
    if (lower.includes('-by-')) {
      return `By ${yearEndMatch[1]}`;
    }
  }
  
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// V1 POLISH: Parse deadline string back to Date for expiry filtering
// Handles formats like "Dec 31, 2025", "Before Jan 1, 2026", "In 2025", "By 2026"
// ═══════════════════════════════════════════════════════════════════════════════
function parseDeadlineToDate(deadline: string | undefined): Date | null {
  if (!deadline) return null;
  
  // Try standard format: "Dec 31, 2025" or "Jan 1, 2026"
  const standardMatch = deadline.match(/^(?:Before\s+)?([A-Z][a-z]{2})\s+(\d{1,2}),\s+(\d{4})$/);
  if (standardMatch) {
    const [, monthAbbr, day, year] = standardMatch;
    const monthIndex = MONTH_ABBR.indexOf(monthAbbr);
    if (monthIndex !== -1) {
      return new Date(parseInt(year), monthIndex, parseInt(day), 23, 59, 59);
    }
  }
  
  // Try "In YYYY" format - use Dec 31 of that year
  const inYearMatch = deadline.match(/^In\s+(\d{4})$/);
  if (inYearMatch) {
    return new Date(parseInt(inYearMatch[1]), 11, 31, 23, 59, 59);
  }
  
  // Try "By YYYY" format - use Dec 31 of that year
  const byYearMatch = deadline.match(/^By\s+(\d{4})$/);
  if (byYearMatch) {
    return new Date(parseInt(byYearMatch[1]), 11, 31, 23, 59, 59);
  }
  
  return null;
}

/**
 * Check if a market is expired based on its deadline
 */
function isMarketExpired(market: Market): boolean {
  const deadlineDate = parseDeadlineToDate(market.deadline);
  if (!deadlineDate) return false; // Can't determine, assume not expired
  
  return deadlineDate < new Date();
}

export interface Market {
  id: string;
  slug: string;
  question: string;
  region: string;
  regionDisplay: string;
  probability: number;
  polyProb: number;
  delta: number;
  volume: string;
  volumeNum: number;
  confidence?: 'high' | 'medium' | 'low';
  lastUpdated?: number;
  polymarketUrl?: string;
  
  // ═══════════════════════════════════════════════════════════════
  // 🔒 v4.0.2: Dominant outcome for probability polarity fix
  // Indicates whether probability refers to YES or NO outcome
  // ═══════════════════════════════════════════════════════════════
  dominantOutcome?: 'YES' | 'NO';
  
  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 FIX: Deadline for multi-outcome markets (Issue 1)
  // ═══════════════════════════════════════════════════════════════
  deadline?: string;
  
  // Rich assessment fields
  bluf?: string;
  assessment?: string;
  keyDrivers?: string[];
  keyRisks?: string[];
  signposts?: {
    increaseProbability: string[];
    decreaseProbability: string[];
  };
  
  // Red team insights
  redTeam?: {
    summary: string;
    challenges: string[];
    risk: string;
  };
  
  // 🔒 Confidence & Coverage fields
  confidenceDegraded?: boolean;
  degradationReason?: string;
  
  // 🔒 Narrative sources (replaces hardcoded Data Sources)
  sourcesUsed?: string[];
  
  // 🔒 Enhanced Key Drivers with direction + confidence
  keyDriversEnhanced?: {
    driver: string;
    direction: 'increase' | 'decrease' | 'neutral';
    confidence: 'high' | 'medium' | 'low';
  }[];
  
  // 🔒 Enhanced Key Risks with likelihood
  keyRisksEnhanced?: {
    risk: string;
    likelihood: 'high' | 'medium' | 'low';
  }[];
  
  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 FIX: Edge Gating Fields (from backend)
  // ═══════════════════════════════════════════════════════════════
  
  /** 
   * Confidence level of the assessment.
   * Maps to 'confidence' field but explicit for edge gating.
   */
  confidenceLevel?: 'high' | 'medium' | 'low';
  
  /**
   * Whether to show edge badge (UNDERPRICED/OVERPRICED).
   * Backend computes this based on:
   * - confidenceLevel !== 'low'
   * - distinctSourceCount >= 2
   * - articlesUsed >= 30
   * 
   * 🔒 POLICY: Frontend does NO logic - just reads this boolean.
   */
  showEdgeBadge?: boolean;
  
  /**
   * Reason why edge badge is hidden (if showEdgeBadge === false).
   * Used for tooltips/debugging.
   */
  edgeGatingReason?: string;
  
  /**
   * Context statistics from assessment.
   * Shown in "Intelligence Coverage" section.
   */
  contextStats?: {
    /** Total articles/packets used in assessment */
    articlesUsed: number;
    
    /** Number of distinct sources (e.g., ISW, BBC, Telegram) */
    distinctSourceCount: number;
    
    /** Fraction of articles from dominant source (0-1) */
    dominantSourceFraction: number;
    
    /** Name of the dominant source */
    dominantSourceName: string;
    
    /** Total word count across all articles */
    totalWords?: number;
  };
  
  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1: Referenced OSINT Packets for Relevant Reporting section
  // These are packets explicitly used during the assessment run.
  // UI-facing only - do NOT infer causality, weighting, or importance.
  // ═══════════════════════════════════════════════════════════════
  referencedPackets?: {
    id: string;
    source: {
      type: 'telegram' | 'isw' | 'media' | 'government' | 'thinktank' | 'ngo';
      name: string;
      url?: string;
    };
    title?: string;
    publishedAt: string;
  }[];
}

/**
 * Parse a single market from Firebase data
 */
function parseMarket(slug: string, m: any, regionId: string): Market {
  const region = REGIONS.find(r => r.id === regionId);
  
  const polyProb = Math.round((m.outcomes?.[0]?.price || 0.5) * 100);
  const altaiProb = m.deepAssessment?.probability || polyProb;
  const delta = altaiProb - polyProb;
  
  const vol = m.volume || 0;
  let volume = '$0';
  if (vol >= 1000000) {
    volume = `$${(vol / 1000000).toFixed(1)}M`;
  } else if (vol >= 1000) {
    volume = `$${(vol / 1000).toFixed(1)}K`;
  } else if (vol > 0) {
    volume = `$${vol.toFixed(0)}`;
  }

  // Try multiple possible field locations for the question/title
  let question = m.question 
    || m.title 
    || m.market?.question 
    || m.market?.title
    || m.description
    || m.groupItemTitle
    || (typeof slug === 'string' && slug.includes('-') ? slug.replace(/-/g, ' ') : `Market ${slug}`);

  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 FIX: Extract deadline from slug or format ISO date
  // ═══════════════════════════════════════════════════════════════
  let deadline: string | undefined = undefined;
  
  const rawDeadline = m.deadline || m.endDate;
  if (rawDeadline) {
    if (typeof rawDeadline === 'string' && rawDeadline.includes('T')) {
      deadline = formatIsoDate(rawDeadline) || undefined;
    } else {
      deadline = rawDeadline;
    }
  }
  
  if (!deadline) {
    deadline = extractDeadlineFromSlug(slug) || undefined;
  }

  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 UI FIX: Replace truncated "by...?" with actual deadline
  // ═══════════════════════════════════════════════════════════════
  if (typeof question === 'string' && deadline) {
    if (/by\.{2,}\??$/i.test(question) || /by…\??$/i.test(question)) {
      const baseQuestion = question
        .replace(/\s*by\.{2,}\??$/i, '')
        .replace(/\s*by…\??$/i, '');
      question = `${baseQuestion} by ${deadline}?`;
    }
  }

  // 🔒 Parse enhanced drivers
  const rawDrivers = m.deepAssessment?.keyDrivers || [];
  const keyDriversEnhanced = rawDrivers.map((d: any) => {
    if (typeof d === 'string') {
      const lowerD = d.toLowerCase();
      let direction: 'increase' | 'decrease' | 'neutral' = 'neutral';
      if (lowerD.includes('↑') || lowerD.includes('increase')) direction = 'increase';
      if (lowerD.includes('↓') || lowerD.includes('decrease')) direction = 'decrease';
      
      return {
        driver: d.replace(/[↑↓→]/g, '').trim(),
        direction,
        confidence: 'medium' as const,
      };
    }
    return {
      driver: d.driver || d,
      direction: d.direction || 'neutral',
      confidence: d.confidence || 'medium',
    };
  });

  // 🔒 Parse enhanced risks
  const rawRisks = m.deepAssessment?.keyRisks || [];
  const keyRisksEnhanced = rawRisks.map((r: any) => {
    if (typeof r === 'string') {
      return {
        risk: r,
        likelihood: 'medium' as const,
      };
    }
    return {
      risk: r.risk || r,
      likelihood: r.likelihood || 'medium',
    };
  });

  // 🔒 Get sources from audit trail
  const sourcesUsed = m.deepAssessment?.sourcesUsed 
    || m.deepAssessment?._audit?.sources 
    || [];

  // ═══════════════════════════════════════════════════════════════
  // 🔒 v1 FIX: Parse edge gating fields from backend
  // ═══════════════════════════════════════════════════════════════
  const confidenceLevel = m.deepAssessment?.confidence || 'medium';
  const contextStats = m.deepAssessment?.contextStats || m.deepAssessment?._audit?.contextStats;
  
  let showEdgeBadge = m.deepAssessment?.showEdgeBadge;
  let edgeGatingReason = m.deepAssessment?.edgeGatingReason;
  
  // Fallback: compute locally if backend hasn't provided it yet
  if (showEdgeBadge === undefined && contextStats) {
    const distinctSourceCount = contextStats.distinctSourceCount || 0;
    const articlesUsed = contextStats.articlesUsed || 0;
    
    if (confidenceLevel === 'low') {
      showEdgeBadge = false;
      edgeGatingReason = 'Confidence is low - assessment may not be reliable';
    } else if (distinctSourceCount < 2) {
      showEdgeBadge = false;
      edgeGatingReason = `Only ${distinctSourceCount} source(s) - need at least 2 for edge signals`;
    } else if (articlesUsed < 30) {
      showEdgeBadge = false;
      edgeGatingReason = `Only ${articlesUsed} articles - need at least 30 for edge signals`;
    } else {
      showEdgeBadge = true;
    }
  }
  
  if (showEdgeBadge === undefined) {
    showEdgeBadge = true;
  }

  return {
    id: m.marketId || m.conditionId || slug,
    slug: m.slug || slug,
    question,
    region: regionId,
    regionDisplay: region?.displayName || regionId,
    probability: altaiProb,
    polyProb,
    delta,
    volume,
    volumeNum: vol,
    confidence: confidenceLevel,
    lastUpdated: Number(m.deepAssessment?.timestamp) || Number(m.lastUpdated) || Date.now(),
    polymarketUrl: m.url || `https://polymarket.com/event/${slug}`,
    dominantOutcome: m.deepAssessment?.dominantOutcome || 'YES',  // 🔒 v4.0.2: Probability polarity fix
    deadline,
    bluf: m.deepAssessment?.bluf || null,
    assessment: m.deepAssessment?.reasoning || m.deepAssessment?.assessment || m.deepAssessment?.summary || null,
    keyDrivers: m.deepAssessment?.keyDrivers || null,
    keyRisks: m.deepAssessment?.keyRisks || null,
    signposts: m.deepAssessment?.signposts || null,
    redTeam: m.deepAssessment?.redTeam || null,
    confidenceDegraded: m.deepAssessment?._audit?.selectionStats?.confidenceDegraded || false,
    degradationReason: m.deepAssessment?._audit?.selectionStats?.degradationReason || null,
    sourcesUsed,
    keyDriversEnhanced,
    keyRisksEnhanced,
    confidenceLevel,
    showEdgeBadge,
    edgeGatingReason,
    contextStats: contextStats ? {
      articlesUsed: contextStats.articlesUsed || 0,
      distinctSourceCount: contextStats.distinctSourceCount || 0,
      dominantSourceFraction: contextStats.dominantSourceFraction || 0,
      dominantSourceName: contextStats.dominantSourceName || '',
      totalWords: contextStats.totalWords,
    } : undefined,
    referencedPackets: m.deepAssessment?.referencedPackets || m.deepAssessment?._audit?.referencedPackets || undefined,
  };
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * V4 UPDATE: useMarkets now supports fetching ALL regions
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Usage:
 * - useMarkets()           → Fetches ALL regions, merges results
 * - useMarkets('ukraine')  → Fetches only Ukraine (backwards compatible)
 * 
 * This aligns with V4 contract: "Regions are metadata, not configuration"
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export function useMarkets(regionId?: RegionId) {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  useEffect(() => {
    // ═══════════════════════════════════════════════════════════════
    // Determine which regions to fetch
    // ═══════════════════════════════════════════════════════════════
    const regionsToFetch: RegionId[] = regionId 
      ? [regionId] 
      : REGIONS.map(r => r.id);
    
    // Track data from each region
    const regionData: Record<string, Market[]> = {};
    let listenersReady = 0;
    
    // ═══════════════════════════════════════════════════════════════
    // Subscribe to each region
    // ═══════════════════════════════════════════════════════════════
    const unsubscribes: (() => void)[] = [];
    
    for (const rid of regionsToFetch) {
      const marketsRef = ref(db, `polymarketMarkets/${rid}`);
      
      const callback = (snapshot: any) => {
        const data = snapshot.val();
        
        if (!data) {
          regionData[rid] = [];
        } else {
          const parsed: Market[] = [];
          
          for (const [slug, market] of Object.entries(data)) {
            parsed.push(parseMarket(slug, market, rid));
          }
          
          regionData[rid] = parsed;
        }
        
        listenersReady++;
        
        // Once all listeners have fired at least once, merge and update
        if (listenersReady >= regionsToFetch.length) {
          const allMarkets = Object.values(regionData).flat();
          
          // ═══════════════════════════════════════════════════════════════
          // V1 POLISH: Filter out expired markets (deadline < today)
          // Historical data remains in Firebase, just hidden from active UI
          // ═══════════════════════════════════════════════════════════════
          const activeMarkets = allMarkets.filter(m => !isMarketExpired(m));
          
          activeMarkets.sort((a, b) => b.volumeNum - a.volumeNum);
          
          setTotalCount(activeMarkets.length);
          setMarkets(activeMarkets);
          setLoading(false);
        }
      };
      
      onValue(marketsRef, callback);
      
      unsubscribes.push(() => off(marketsRef, 'value', callback));
    }

    return () => {
      unsubscribes.forEach(unsub => unsub());
    };
  }, [regionId]);

  return { markets, loading, totalCount };
}