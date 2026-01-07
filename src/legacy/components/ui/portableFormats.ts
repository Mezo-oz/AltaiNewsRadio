/**
 * PORTABLE CARD FORMATS
 * 
 * Card formats reusable for Discord embeds and mobile app.
 * Pure data transforms, no React dependencies.
 * 
 * @version 1.0.0
 */

import { MarketSummary, MarketDetail, RelevantSource } from '../../types/ui';
import { 
  getAnswerLabel, 
  CONFIDENCE_CONFIG, 
  EVIDENCE_STATUS_CONFIG,
  formatRelativeTime,
  ConfidenceLevel,
  EvidenceStatus
} from '../../constants/vocabulary';

// ═══════════════════════════════════════════════════════════════════════════════
// DISCORD EMBED FORMAT
// ═══════════════════════════════════════════════════════════════════════════════

export interface DiscordEmbed {
  title: string;
  description: string;
  color: number;
  fields: Array<{ name: string; value: string; inline: boolean }>;
  footer: { text: string };
  timestamp: string;
}

export function formatForDiscord(market: MarketSummary): DiscordEmbed {
  const { answer, descriptor } = getAnswerLabel(market.probability);
  const probabilityPercent = Math.round(market.probability * 100);
  const confidenceConfig = CONFIDENCE_CONFIG[market.confidence];
  const evidenceConfig = EVIDENCE_STATUS_CONFIG[market.evidenceStatus];
  
  // Color based on answer
  const color = answer === 'YES' ? 0x16a34a : 
                answer === 'NO' ? 0xdc2626 : 0xca8a04;
  
  return {
    title: `${answer} — ${descriptor}`,
    description: market.question,
    color,
    fields: [
      {
        name: 'Probability',
        value: `${probabilityPercent}%`,
        inline: true
      },
      {
        name: 'Confidence',
        value: `${confidenceConfig.emoji} ${confidenceConfig.label}`,
        inline: true
      },
      {
        name: 'Evidence',
        value: evidenceConfig.label,
        inline: true
      }
    ],
    footer: {
      text: `Updated ${formatRelativeTime(market.lastUpdated)}`
    },
    timestamp: market.lastUpdated
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MOBILE CARD FORMAT
// ═══════════════════════════════════════════════════════════════════════════════

export interface MobileCard {
  id: string;
  answer: string;
  answerDescriptor: string;
  isPositive: boolean;
  question: string;
  probabilityPercent: number;
  confidence: {
    level: ConfidenceLevel;
    label: string;
    emoji: string;
    color: string;
  };
  evidence: {
    status: EvidenceStatus;
    label: string;
  };
  lastUpdated: string;
  lastUpdatedRelative: string;
}

export function formatForMobile(market: MarketSummary): MobileCard {
  const { answer, descriptor, isPositive } = getAnswerLabel(market.probability);
  const confidenceConfig = CONFIDENCE_CONFIG[market.confidence];
  const evidenceConfig = EVIDENCE_STATUS_CONFIG[market.evidenceStatus];
  
  return {
    id: market.marketId,
    answer,
    answerDescriptor: descriptor,
    isPositive,
    question: market.shortQuestion || market.question,
    probabilityPercent: Math.round(market.probability * 100),
    confidence: {
      level: market.confidence,
      label: confidenceConfig.label,
      emoji: confidenceConfig.emoji,
      color: confidenceConfig.color
    },
    evidence: {
      status: market.evidenceStatus,
      label: evidenceConfig.label
    },
    lastUpdated: market.lastUpdated,
    lastUpdatedRelative: formatRelativeTime(market.lastUpdated)
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// PLAIN TEXT FORMAT (for SMS, notifications)
// ═══════════════════════════════════════════════════════════════════════════════

export function formatForPlainText(market: MarketSummary): string {
  const { answer, descriptor } = getAnswerLabel(market.probability);
  const probabilityPercent = Math.round(market.probability * 100);
  const confidenceConfig = CONFIDENCE_CONFIG[market.confidence];
  
  return [
    `${answer} — ${descriptor}`,
    market.shortQuestion || market.question,
    `${probabilityPercent}% | ${confidenceConfig.emoji} ${confidenceConfig.label}`,
    `Updated ${formatRelativeTime(market.lastUpdated)}`
  ].join('\n');
}

// ═══════════════════════════════════════════════════════════════════════════════
// DETAILED DISCORD EMBED (for market detail)
// ═══════════════════════════════════════════════════════════════════════════════

// Discord truncation rules
const DISCORD_MAX_DRIVERS = 2;
const DISCORD_MAX_SOURCES = 2;

export function formatDetailForDiscord(
  market: MarketDetail,
  baseUrl: string = 'https://altai.app'
): DiscordEmbed {
  const baseEmbed = formatForDiscord(market);
  
  // Add key drivers (max 2 for Discord brevity)
  if (market.keyDrivers.length > 0) {
    const displayedDrivers = market.keyDrivers.slice(0, DISCORD_MAX_DRIVERS);
    const moreCount = market.keyDrivers.length - DISCORD_MAX_DRIVERS;
    
    let driversText = displayedDrivers.map((d: string) => `• ${d}`).join('\n');
    if (moreCount > 0) {
      driversText += `\n_...and ${moreCount} more_`;
    }
    
    baseEmbed.fields.push({
      name: 'Key Drivers',
      value: driversText,
      inline: false
    });
  }
  
  // Add sources (max 2 for Discord brevity)
  if (market.relevantSources.length > 0) {
    const displayedSources = market.relevantSources.slice(0, DISCORD_MAX_SOURCES);
    const moreCount = market.relevantSources.length - DISCORD_MAX_SOURCES;
    
    let sourcesText = displayedSources
      .map((s: RelevantSource) => `${s.sourceName} (${formatRelativeTime(s.publishedAt)})`)
      .join('\n');
    if (moreCount > 0) {
      sourcesText += `\n_...and ${moreCount} more_`;
    }
    
    baseEmbed.fields.push({
      name: `Sources (${market.relevantSources.length})`,
      value: sourcesText,
      inline: false
    });
  }
  
  // Add "View full assessment" link
  baseEmbed.fields.push({
    name: '\u200B', // Zero-width space for spacing
    value: `[View full assessment](${baseUrl}/market/${market.marketId})`,
    inline: false
  });
  
  return baseEmbed;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SYSTEM STATUS FORMAT
// ═══════════════════════════════════════════════════════════════════════════════

export interface SystemStatusBanner {
  emoji: string;
  text: string;
  subtext: string;
}

export function formatSystemStatus(
  marketsAssessed: number,
  marketsHidden: number,
  lastUpdated: string,
  isActive: boolean = true
): SystemStatusBanner {
  return {
    emoji: isActive ? '🟢' : '🔴',
    text: isActive ? 'System Active' : 'System Inactive',
    subtext: `${marketsAssessed} assessed | ${marketsHidden} hidden | Updated ${formatRelativeTime(lastUpdated)}`
  };
}
