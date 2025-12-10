/**
 * Core Type Definitions for AIE Intelligence System
 * 
 * This file defines all the data structures used across the platform.
 * Import these types in any module to ensure type safety.
 */

// ============================================================
// REGIONS
// ============================================================
export type Region = 
  | 'ukraine' 
  | 'israel' 
  | 'iran' 
  | 'gaza' 
  | 'china' 
  | 'syria' 
  | 'yemen' 
  | 'korea' 
  | 'venezuela' 
  | 'middle_east'
  | 'india_pakistan'
  | 'thailand_cambodia'
  | 'south_korea'
  | 'global'
  | 'emerging'  // For new/dynamic conflicts
  | string;     // Allow dynamic region IDs

export const REGIONS: string[] = [
  'ukraine', 'israel', 'iran', 'gaza', 'china', 
  'syria', 'yemen', 'korea', 'venezuela', 'middle_east',
  'india_pakistan', 'thailand_cambodia', 'south_korea', 'global', 'emerging'
];

// Keywords that indicate breaking/emerging conflicts
export const EMERGING_CONFLICT_KEYWORDS = [
  'coup', 'military takeover', 'martial law', 'state of emergency',
  'civil war', 'armed conflict', 'insurgency', 'rebellion',
  'invasion', 'border clash', 'military intervention',
  'ethnic violence', 'genocide', 'massacre', 'ethnic cleansing',
  'terrorist attack', 'bombing', 'mass shooting'
];

// Country/region mapping for auto-detection
export const COUNTRY_REGION_MAP: Record<string, string> = {
  // Africa
  'benin': 'benin', 'niger': 'niger', 'mali': 'mali', 'burkina faso': 'burkina_faso',
  'sudan': 'sudan', 'ethiopia': 'ethiopia', 'somalia': 'somalia', 'libya': 'libya',
  'chad': 'chad', 'nigeria': 'nigeria', 'drc': 'drc', 'congo': 'drc',
  'cameroon': 'cameroon', 'central african republic': 'car', 'mozambique': 'mozambique',
  
  // Asia
  'myanmar': 'myanmar', 'burma': 'myanmar', 'bangladesh': 'bangladesh',
  'afghanistan': 'afghanistan', 'pakistan': 'pakistan', 'kashmir': 'india_pakistan',
  'philippines': 'philippines', 'indonesia': 'indonesia', 'thailand': 'thailand',
  
  // Americas
  'mexico': 'mexico', 'colombia': 'colombia', 'haiti': 'haiti', 'ecuador': 'ecuador',
  'peru': 'peru', 'brazil': 'brazil', 'nicaragua': 'nicaragua', 'guatemala': 'guatemala',
  
  // Europe
  'georgia': 'georgia', 'armenia': 'armenia', 'azerbaijan': 'azerbaijan',
  'moldova': 'moldova', 'transnistria': 'moldova', 'serbia': 'balkans', 'kosovo': 'balkans',
  'bosnia': 'balkans', 'belarus': 'belarus'
};

// ============================================================
// OSINT / INTELLIGENCE
// ============================================================
export interface OSINTPacket {
  id: string;
  title: string;
  summary: string;
  content?: string;
  source: string;
  sourceType: 'rss' | 'telegram' | 'isw' | 'manual' | 'scraper';
  url?: string;
  region: Region;
  timestamp: number;
  reliability: number; // 0-1
  quality?: number; // 0-1, text quality score
  normalized?: boolean; // whether text has been normalized
  sentiment?: 'positive' | 'negative' | 'neutral';
  entities?: string[];
  tags?: string[];
  embedding?: number[];
  linkedMarkets?: string[];
  isEmerging?: boolean; // from emerging conflict region
  crossRegions?: string[]; // cross-region intel storage
  classification?: {
    eventType?: string;
    severity?: string;
    credibilityScore?: number;
    relevanceScore?: number;
  };
}

export interface IntelSignal {
  id: string;
  type: 'military' | 'diplomatic' | 'economic' | 'political' | 'humanitarian';
  strength: number; // 0-1
  direction: 'bullish' | 'bearish' | 'neutral';
  source: string;
  timestamp: number;
  description: string;
}

// ============================================================
// POLYMARKET / MARKETS
// ============================================================
export interface PolymarketOutcome {
  name: string;
  price: number;
}

export interface PolymarketMarket {
  id: string;
  slug: string;
  question: string;
  description?: string;
  outcomes: PolymarketOutcome[];
  probability: number; // YES probability 0-1
  volume: number;
  liquidity: number;
  endDate?: string;
  resolved: boolean;
  resolution?: 'YES' | 'NO' | null;
  region: Region;
  lastUpdated: number;
  assessment?: MarketAssessment;
  ensemble?: EnsemblePrediction;
}

// ============================================================
// ASSESSMENTS
// ============================================================
export interface MarketAssessment {
  probability: number; // 0-100
  confidence: 'low' | 'medium' | 'high';
  summary: string;
  reasoning?: string;
  keyFactors?: string[];
  generatedAt: number;
  model: string;
  intelSources?: number;
}

export interface DeepAssessment extends MarketAssessment {
  executiveSummary: string;
  detailedAnalysis: string;
  scenarios?: Scenario[];
  indicators?: Indicator[];
  timestamp: number;
  verified: boolean;
  txHash?: string;
}

export interface Scenario {
  name: string;
  probability: number;
  description: string;
  triggers: string[];
}

export interface Indicator {
  name: string;
  value: string | number;
  trend: 'up' | 'down' | 'stable';
  impact: 'positive' | 'negative' | 'neutral';
}

// ============================================================
// ENSEMBLE
// ============================================================
export interface LLMPrediction {
  probability: number; // 0-1
  confidence: 'low' | 'medium' | 'high';
  reasoning: string;
  model: string;
}

export interface AlgorithmicPrediction {
  probability: number; // 0-1
  confidence: 'low' | 'medium' | 'high';
  metadata?: Record<string, unknown>;
}

export interface EnsembleModels {
  llm_gpt4mini?: LLMPrediction | null;
  llm_deepseek?: LLMPrediction | null;
  llm_haiku?: LLMPrediction | null;
  bayesian_base?: AlgorithmicPrediction;
  market_momentum?: AlgorithmicPrediction;
  osint_signals?: AlgorithmicPrediction;
  crowd_wisdom?: AlgorithmicPrediction;
}

export interface EnsembleWeights {
  llm_gpt4mini: number;
  llm_deepseek: number;
  llm_haiku: number;
  bayesian_base: number;
  market_momentum: number;
  osint_signals: number;
  crowd_wisdom: number;
}

export interface EnsemblePrediction {
  ensembleProbability: number; // 0-1 (smoothed)
  rawProbability?: number; // 0-1 (unsmoothed, for comparison)
  currentPolymarket: number; // 0-1
  divergence: number; // difference
  modelDisagreement: number; // standard deviation
  confidence: 'low' | 'medium' | 'high';
  models: EnsembleModels;
  weights: EnsembleWeights;
  contributions: Record<string, number>;
  timestamp: number;
  marketId: string;
}

export const DEFAULT_ENSEMBLE_WEIGHTS: EnsembleWeights = {
  llm_gpt4mini: 0.20,
  llm_deepseek: 0.15,
  llm_haiku: 0.15,
  bayesian_base: 0.15,
  market_momentum: 0.10,
  osint_signals: 0.15,
  crowd_wisdom: 0.10
};

// ============================================================
// CALIBRATION
// ============================================================
export interface CalibrationBucket {
  predicted: number; // bucket center (e.g., 0.3 for 30%)
  actual: number; // actual resolution rate
  count: number; // number of predictions in bucket
}

export interface CalibrationReport {
  buckets: CalibrationBucket[];
  brierScore: number;
  calibrationError: number;
  resolution: number;
  reliability: number;
  sampleSize: number;
  generatedAt: number;
}

export interface PredictionSnapshot {
  marketId: string;
  region: Region;
  predictedProbability: number;
  polymarketProbability: number;
  timestamp: number;
  resolved?: boolean;
  resolution?: 'YES' | 'NO';
  resolvedAt?: number;
}

// ============================================================
// VELOCITY
// ============================================================
export interface VelocityData {
  marketId: string;
  shortTermVelocity: number; // 6-hour change rate
  mediumTermVelocity: number; // 24-hour change rate
  longTermVelocity: number; // 7-day change rate
  acceleration: number; // rate of change of velocity
  rSquared: number; // trend reliability
  isAnomaly: boolean;
  lastUpdated: number;
}

export interface IntelVelocity {
  region: Region;
  signalCount: number;
  averageSentiment: number;
  topSources: string[];
  momentum: 'increasing' | 'decreasing' | 'stable';
  lastUpdated: number;
}

// ============================================================
// CAUSALITY
// ============================================================
export interface CausalEdge {
  source: string; // market ID
  target: string; // market ID
  weight: number; // 0-1 strength
  lag: number; // hours delay
  direction: 'positive' | 'negative';
  confidence: number;
}

export interface CausalGraph {
  nodes: string[]; // market IDs
  edges: CausalEdge[];
  lastUpdated: number;
}

// ============================================================
// ALERTS
// ============================================================
export type AlertType = 
  | 'divergence'
  | 'velocity'
  | 'intel_surge'
  | 'calibration_drift'
  | 'model_disagreement'
  | 'resolution';

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface Alert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  marketId?: string;
  region?: Region;
  timestamp: number;
  read: boolean;
  dismissed: boolean;
  data?: Record<string, unknown>;
}

// ============================================================
// USERS & AUTH
// ============================================================
export type SubscriptionTier = 'free' | 'pro' | 'premium' | 'enterprise';

export interface User {
  uid: string;
  email: string;
  displayName?: string;
  tier: SubscriptionTier;
  isAdmin: boolean;
  stripeCustomerId?: string;
  subscriptionId?: string;
  createdAt: number;
  lastLoginAt: number;
}

export interface AdminUser extends User {
  isAdmin: true;
  permissions: string[];
}

// ============================================================
// TELEGRAM
// ============================================================
interface TelegramChannel {
  id: string;
  username: string;
  name: string;
  region: Region;
  reliability: number;
  active: boolean;
  lastScraped?: number;
  lastMessageId?: number;
  // Extended fields
  title?: string;
  importance?: number;
  bias?: string;
  biasDirection?: string;
  category?: string;
  language?: string;
  messageCount?: number;
}

export interface TelegramMessage {
  id: string;
  channelId: string;
  text: string;
  timestamp: number;
  views?: number;
  forwards?: number;
}

// ============================================================
// RSS
// ============================================================
export interface RSSFeed {
  id: string;
  name: string;
  url: string;
  region: Region;
  reliability: number;
  active: boolean;
  lastFetched?: number;
  articleCount?: number;
}

// ============================================================
// SCRAPERS
// ============================================================
export interface ScraperResult {
  success: boolean;
  itemsProcessed: number;
  errors: string[];
  duration: number;
  timestamp: number;
}

export interface ScraperHealth {
  name: string;
  lastRun: number;
  lastSuccess: number;
  status: 'healthy' | 'degraded' | 'failed';
  errorRate: number;
}

// ============================================================
// API RESPONSES
// ============================================================
export interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: number;
}

export interface PaginatedResponse<T> extends APIResponse<T[]> {
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

// ============================================================
// SYSTEM
// ============================================================
export interface SystemHealth {
  overallHealth: 'healthy' | 'degraded' | 'critical';
  overallReason: string;
  markets: {
    total: number;
    active: number;
  };
  intel: {
    last24h: number;
  };
  forecasts: {
    total: number;
    last24h: number;
  };
  scrapers: ScraperHealth[];
  timestamp: number;
}

// ============================================================
// UTILITY TYPES
// ============================================================
export type Nullable<T> = T | null;
export type Optional<T> = T | undefined;
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

// Firebase timestamp helper
export interface FirebaseTimestamp {
  seconds: number;
  nanoseconds: number;
}

export function isFirebaseTimestamp(value: unknown): value is FirebaseTimestamp {
  return (
    typeof value === 'object' &&
    value !== null &&
    'seconds' in value &&
    'nanoseconds' in value
  );
}

export function toMillis(timestamp: number | FirebaseTimestamp): number {
  if (isFirebaseTimestamp(timestamp)) {
    return timestamp.seconds * 1000 + timestamp.nanoseconds / 1000000;
  }
  return timestamp;
}
