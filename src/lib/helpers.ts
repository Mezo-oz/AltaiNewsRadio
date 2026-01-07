/**
 * Shared helper functions for the Altai Intelligence Engine
 */

import type { Market } from '../hooks/useMarkets';

// ═══════════════════════════════════════════════════════════════
// TIME FORMATTING
// ═══════════════════════════════════════════════════════════════

export function formatTime(ts?: number | string): string {
  if (!ts) return 'Recently';

  const timestamp = typeof ts === 'string' ? Date.parse(ts) : ts;
  if (isNaN(timestamp) || timestamp <= 0) return 'Recently';

  const diff = Date.now() - timestamp;
  if (diff < 0 || diff > 365 * 24 * 60 * 60 * 1000) return 'Recently';

  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ═══════════════════════════════════════════════════════════════
// MARKET INTELLIGENCE HELPERS
// ═══════════════════════════════════════════════════════════════

export function getNarrativeSources(market: Market | null): string[] {
  if (!market?.sourcesUsed) return [];
  return [...new Set(market.sourcesUsed)];
}

export function getCoverageLevel(market: Market | null): 'LOW' | 'MEDIUM' | 'HIGH' {
  const sources = getNarrativeSources(market);
  const sourceCount = sources.length;
  const articlesUsed = market?.contextStats?.articlesUsed || 0;

  if (sourceCount >= 3 || articlesUsed >= 50) return 'HIGH';
  if (sourceCount >= 2 || articlesUsed >= 20) return 'MEDIUM';
  return 'LOW';
}

export function getSourceCategories(market: Market | null): string[] {
  const coreCategories = ['ISW', 'Telegram', 'News Sources'];
  const sources = getNarrativeSources(market);
  const categories = new Set<string>(coreCategories);

  for (const source of sources) {
    const lower = source.toLowerCase();
    if (lower.includes('government') || lower.includes('ministry') || lower.includes('official')) {
      categories.add('Official Sources');
    } else if (lower.includes('thinktank') || lower.includes('think tank') || lower.includes('research')) {
      categories.add('Research');
    }
  }

  return Array.from(categories);
}

// ═══════════════════════════════════════════════════════════════
// DRIVER & RISK PARSING
// ═══════════════════════════════════════════════════════════════

export interface EnhancedDriver {
  driver: string;
  direction: 'increase' | 'decrease' | 'neutral';
  confidence: 'high' | 'medium' | 'low';
}

export interface EnhancedRisk {
  risk: string;
  likelihood: 'high' | 'medium' | 'low';
}

export function getEnhancedDrivers(market: Market | null): EnhancedDriver[] {
  if (!market?.keyDrivers) return [];

  if (market.keyDriversEnhanced && Array.isArray(market.keyDriversEnhanced)) {
    return market.keyDriversEnhanced;
  }

  return market.keyDrivers.map((driver: string | { driver: string; direction?: string; confidence?: string }) => {
    if (typeof driver === 'string') {
      const lowerDriver = driver.toLowerCase();
      let direction: 'increase' | 'decrease' | 'neutral' = 'neutral';
      if (lowerDriver.includes('↑') || lowerDriver.includes('increase')) direction = 'increase';
      if (lowerDriver.includes('↓') || lowerDriver.includes('decrease')) direction = 'decrease';

      return {
        driver: driver.replace(/[↑↓→]/g, '').trim(),
        direction,
        confidence: 'medium' as const,
      };
    }
    return {
      driver: driver.driver,
      direction: (driver.direction || 'neutral') as 'increase' | 'decrease' | 'neutral',
      confidence: (driver.confidence || 'medium') as 'high' | 'medium' | 'low',
    };
  });
}

export function getEnhancedRisks(market: Market | null): EnhancedRisk[] {
  if (!market?.keyRisks) return [];

  if (market.keyRisksEnhanced && Array.isArray(market.keyRisksEnhanced)) {
    return market.keyRisksEnhanced;
  }

  return market.keyRisks.map((risk: string | { risk: string; likelihood?: string }) => {
    if (typeof risk === 'string') {
      return { risk, likelihood: 'medium' as const };
    }
    return {
      risk: risk.risk,
      likelihood: (risk.likelihood || 'medium') as 'high' | 'medium' | 'low',
    };
  });
}

// ═══════════════════════════════════════════════════════════════
// STYLE CONSTANTS
// ═══════════════════════════════════════════════════════════════

export const confidenceBadgeStyles: Record<string, string> = {
  high: 'bg-green-900/30 text-green-400 border-green-700/50',
  medium: 'bg-yellow-900/30 text-yellow-400 border-yellow-700/50',
  low: 'bg-red-900/30 text-red-400 border-red-700/50',
};
