/**
 * UI VOCABULARY - FROZEN TERMINOLOGY
 * 
 * Normalized language across UI to prevent drift.
 * All UI copy must follow this vocabulary exactly.
 * 
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// EVIDENCE & COVERAGE
// ═══════════════════════════════════════════════════════════════════════════════

export const VOCABULARY = {
  // Evidence scarcity
  LOW_EVIDENCE: 'Low evidence',
  SUFFICIENT_EVIDENCE: 'Sufficient evidence',
  STRONG_EVIDENCE: 'Strong evidence',
  
  // Base-rate logic
  FALLBACK_USED: 'Fallback used',
  EVIDENCE_BASED: 'Evidence-based',
  
  // Hidden markets
  HIDDEN_LOW_COVERAGE: 'Hidden due to low coverage',
  HIDDEN_REASON: 'Some markets are hidden due to low coverage.',
  
  // Confidence levels (never use percentages)
  CONFIDENCE_HIGH: 'High',
  CONFIDENCE_MEDIUM: 'Medium',
  CONFIDENCE_LOW: 'Low',
  
  // Assessment status
  LAST_UPDATED: 'Last updated',
  SYSTEM_ACTIVE: 'System Active',
  
  // Actions
  VIEW_DETAILS: 'View details',
  WHY_THIS_ASSESSMENT: 'Why this assessment?',
  SOURCES_USED: 'Sources used',
  
  // Explainer
  WHAT_ALTAI_IS: 'What Altai Is',
  WHAT_ALTAI_IS_NOT: 'What Altai Is Not',
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 BUILDERS ATTRIBUTION: Intelligence-first language
  // ═══════════════════════════════════════════════════════════════════════════════
  ALTAI_ASSESSMENT: 'Altai assessment',
  VIEW_ON_POLYMARKET: 'View on Polymarket',
  VIA_ALTAI: 'via Altai',
  OSINT_BASED: 'Based on OSINT-driven analysis',
  NOT_TRADING_ADVICE: 'Altai provides intelligence assessments, not trading advice',
  LIKELIHOOD: 'likelihood'
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// FEED HEADER
// ═══════════════════════════════════════════════════════════════════════════════

export const FEED_HEADER = {
  TITLE: 'Intelligence Forecasts',
  SUBTITLE: 'Showing markets with sufficient evidence.',
  HIDDEN_NOTE: (count: number) => 
    count > 0 ? `${count} market${count === 1 ? '' : 's'} hidden due to low coverage.` : ''
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIDENCE BADGES
// ═══════════════════════════════════════════════════════════════════════════════

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export const CONFIDENCE_CONFIG: Record<ConfidenceLevel, {
  label: string;
  emoji: string;
  color: string;
  bgColor: string;
  description: string;
  tooltip: string;
}> = {
  high: {
    label: 'High',
    emoji: '🟢',
    color: '#16a34a',
    bgColor: '#dcfce7',
    description: 'Strong evidence',
    tooltip: 'Multiple independent, recent sources'
  },
  medium: {
    label: 'Medium',
    emoji: '🟡',
    color: '#ca8a04',
    bgColor: '#fef9c3',
    description: 'Mixed evidence',
    tooltip: 'Mixed or partially corroborated evidence'
  },
  low: {
    label: 'Low',
    emoji: '🔴',
    color: '#dc2626',
    bgColor: '#fee2e2',
    description: 'Base-rate / fallback',
    tooltip: 'Base-rate estimate due to limited evidence'
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// ANSWER LABELS
// ═══════════════════════════════════════════════════════════════════════════════

export const ANSWER_LABELS = {
  YES: 'YES',
  NO: 'NO',
  LIKELY: 'Likely',
  UNLIKELY: 'Unlikely',
  UNCERTAIN: 'Uncertain'
} as const;

export function getAnswerLabel(probability: number): {
  answer: string;
  descriptor: string;
  isPositive: boolean;
} {
  if (probability >= 0.75) {
    return { answer: 'YES', descriptor: 'Likely', isPositive: true };
  } else if (probability >= 0.55) {
    return { answer: 'YES', descriptor: 'Somewhat likely', isPositive: true };
  } else if (probability >= 0.45) {
    return { answer: 'UNCERTAIN', descriptor: 'Could go either way', isPositive: false };
  } else if (probability >= 0.25) {
    return { answer: 'NO', descriptor: 'Somewhat unlikely', isPositive: false };
  } else {
    return { answer: 'NO', descriptor: 'Unlikely', isPositive: false };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVIDENCE STATUS
// ═══════════════════════════════════════════════════════════════════════════════

export type EvidenceStatus = 'strong' | 'sufficient' | 'limited' | 'fallback';

export const EVIDENCE_STATUS_CONFIG: Record<EvidenceStatus, {
  label: string;
  description: string;
}> = {
  strong: {
    label: 'Strong evidence',
    description: 'Multiple high-quality sources'
  },
  sufficient: {
    label: 'Sufficient evidence',
    description: 'Adequate sources available'
  },
  limited: {
    label: 'Limited evidence',
    description: 'Few sources available'
  },
  fallback: {
    label: 'Fallback used',
    description: 'Base-rate assessment due to low coverage'
  }
};

export function getEvidenceStatus(
  evidenceMass: number,
  usedFallback: boolean
): EvidenceStatus {
  if (usedFallback) return 'fallback';
  if (evidenceMass >= 0.7) return 'strong';
  if (evidenceMass >= 0.4) return 'sufficient';
  return 'limited';
}

// ═══════════════════════════════════════════════════════════════════════════════
// TIME FORMATTING
// ═══════════════════════════════════════════════════════════════════════════════

export function formatRelativeTime(isoDate: string): string {
  const now = Date.now();
  const then = new Date(isoDate).getTime();
  const diffMs = now - then;
  
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  
  return new Date(isoDate).toLocaleDateString();
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPLAINER CONTENT
// ═══════════════════════════════════════════════════════════════════════════════

export const EXPLAINER_CONTENT = {
  whatAltaiIs: [
    'Evidence-gated intelligence forecasts',
    'Conservative by design',
    'Transparent about uncertainty',
    'Grounded in traceable sources'
  ],
  whatAltaiIsNot: [
    'Real-time news feed',
    'Prediction market',
    'Trading advice',
    'Always-on assessor'
  ],
  whyMarketsHidden: [
    'Markets require sufficient evidence before assessment.',
    'When coverage is low, we hide the market rather than guess.',
    'This prevents overconfidence and maintains forecast quality.',
    'Hidden markets may become visible when more evidence arrives.'
  ]
} as const;
