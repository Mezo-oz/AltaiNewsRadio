// unified-ingestion/core/types.ts

// ============================================================
// ARTICLE
// ============================================================

export interface Article {
  id: string;
  url: string;
  canonicalUrl: string;

  source: string;
  sourceDomain: string;
  sourceType: 'wire' | 'analysis' | 'news' | 'telegram' | 'government';

  reliability: number;
  reliabilityTier: 'tier1' | 'tier2' | 'tier3';

  assessmentRole:
    | 'primary_analysis'
    | 'primary_reporting'
    | 'confirmation_only'
    | 'market_context'
    | 'experimental';

  title: string;
  fullText: string;
  rawHtml: string;
  wordCount: number;

  media?: {
    type: 'video' | 'photo' | 'document';
    url?: string;
    thumbnailUrl?: string;
    duration?: string;
  };

  regions: string[];
  language?: string;

  extractionStatus:
    | 'ok'
    | 'partial'
    | 'selector_fail'
    | 'too_short'
    | 'blocked'
    | 'paywall'
    | 'quarantined';

  quarantineReason?: string;

  publishedAt: number | null;
  fetchedAt: number;

  audit: {
    extractionMethod: string;
    selectorsUsed: string[];
    contentHash: string;
    fetchDurationMs: number;
    fingerprint?: string;
  };

  _sourceMetadata?: {
    tier?: number;
    bias?: string;
    weight?: number;
    bypassQuarantine?: boolean;
  };

  _curatedMetadata?: any;
}

// ============================================================
// INGESTION RUN
// ============================================================

export interface IngestionRun {
  id: string;
  startedAt: number;
  completedAt?: number;

  source: string;
  category: 'wire' | 'news' | 'analysis' | 'telegram';
  trigger: 'scheduled' | 'manual';

  stats: {
    articlesFoundTotal: number;
    articlesPlanned: number;
    articlesIngested: number;
    articlesDuplicate: number;
    articlesFailedExtraction: number;
    totalWordsIngested: number;
    coverageRatio: number;
  };

  byRegion?: Record<string, number>;
  bySource?: Record<string, number>;

  articles: {
    url: string;
    status: 'ingested' | 'duplicate' | 'failed' | 'too_short' | 'paywall';
    wordCount?: number;
    error?: string;
    skipReason?: string;
  }[];

  errors: string[];
}

// ============================================================
// SOURCE HEALTH
// ============================================================

export interface SourceHealth {
  domain: string;
  consecutiveFailures: number;
  pausedUntil: number | null;
  lastSuccess: number | null;
  lastError: string | null;
  lastErrorTime: number | null;
  totalFailures24h: number;
  totalSuccesses24h: number;
}
