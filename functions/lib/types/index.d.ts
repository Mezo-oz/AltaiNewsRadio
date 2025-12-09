/**
 * Core Type Definitions for AIE Intelligence System
 *
 * This file defines all the data structures used across the platform.
 * Import these types in any module to ensure type safety.
 */
export type Region = 'ukraine' | 'israel' | 'iran' | 'gaza' | 'china' | 'syria' | 'yemen' | 'korea' | 'venezuela' | 'middle_east' | 'india_pakistan' | 'thailand_cambodia' | 'south_korea' | 'global' | 'emerging' | string;
export declare const REGIONS: string[];
export declare const EMERGING_CONFLICT_KEYWORDS: string[];
export declare const COUNTRY_REGION_MAP: Record<string, string>;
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
    reliability: number;
    quality?: number;
    normalized?: boolean;
    sentiment?: 'positive' | 'negative' | 'neutral';
    entities?: string[];
    tags?: string[];
    embedding?: number[];
    linkedMarkets?: string[];
    isEmerging?: boolean;
    crossRegions?: string[];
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
    strength: number;
    direction: 'bullish' | 'bearish' | 'neutral';
    source: string;
    timestamp: number;
    description: string;
}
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
    probability: number;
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
export interface MarketAssessment {
    probability: number;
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
export interface LLMPrediction {
    probability: number;
    confidence: 'low' | 'medium' | 'high';
    reasoning: string;
    model: string;
}
export interface AlgorithmicPrediction {
    probability: number;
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
    ensembleProbability: number;
    rawProbability?: number;
    currentPolymarket: number;
    divergence: number;
    modelDisagreement: number;
    confidence: 'low' | 'medium' | 'high';
    models: EnsembleModels;
    weights: EnsembleWeights;
    contributions: Record<string, number>;
    timestamp: number;
    marketId: string;
}
export declare const DEFAULT_ENSEMBLE_WEIGHTS: EnsembleWeights;
export interface CalibrationBucket {
    predicted: number;
    actual: number;
    count: number;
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
export interface VelocityData {
    marketId: string;
    shortTermVelocity: number;
    mediumTermVelocity: number;
    longTermVelocity: number;
    acceleration: number;
    rSquared: number;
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
export interface CausalEdge {
    source: string;
    target: string;
    weight: number;
    lag: number;
    direction: 'positive' | 'negative';
    confidence: number;
}
export interface CausalGraph {
    nodes: string[];
    edges: CausalEdge[];
    lastUpdated: number;
}
export type AlertType = 'divergence' | 'velocity' | 'intel_surge' | 'calibration_drift' | 'model_disagreement' | 'resolution';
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
export interface TelegramChannel {
    id: string;
    username: string;
    name?: string;
    title?: string;
    region: Region;
    reliability: number;
    active: boolean;
    lastScraped?: number;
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
export type Nullable<T> = T | null;
export type Optional<T> = T | undefined;
export type DeepPartial<T> = {
    [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};
export interface FirebaseTimestamp {
    seconds: number;
    nanoseconds: number;
}
export declare function isFirebaseTimestamp(value: unknown): value is FirebaseTimestamp;
export declare function toMillis(timestamp: number | FirebaseTimestamp): number;
//# sourceMappingURL=index.d.ts.map