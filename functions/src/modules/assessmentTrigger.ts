/**
 * ASSESSMENT TRIGGER ENGINE
 * =========================
 * 
 * TypeScript port of Python trigger engine.
 * Decides whether a new assessment should run for a given market.
 * 
 * This is a GATING layer only:
 * - Does NOT run assessments
 * - Does NOT mutate state
 * - Does NOT use ML
 * - IS explainable
 * - IS configurable
 * 
 * Trigger conditions:
 * 1. INFORMATION VOLUME - new normalized records >= threshold
 * 2. MARKET MOVEMENT - Polymarket price moved >= threshold (absolute pp)
 * 3. DIVERGENCE - model vs market probability gap >= threshold
 * 4. TIME DECAY - too long since last assessment (fallback, open markets only)
 */

// ============================================================
// TYPES
// ============================================================

export enum TriggerType {
  INFORMATION_VOLUME = 'information_volume',
  MARKET_MOVEMENT = 'market_movement',
  DIVERGENCE = 'divergence',
  TIME_DECAY = 'time_decay',
}

export interface TriggerThresholds {
  /** INFORMATION VOLUME: new records needed to trigger */
  minNewRecords: number;
  
  /** MARKET MOVEMENT: absolute price change in percentage points (e.g., 7 = 7pp) */
  marketDeltaPp: number;
  
  /** DIVERGENCE: gap between model and market in percentage points */
  divergencePp: number;
  
  /** TIME DECAY: max days without assessment (fallback) */
  maxDaysStale: number;
  
  /** COOLDOWN: minimum hours between assessments (prevents rapid fire) */
  minHoursBetween: number;
  
  /** MARKET MOVEMENT LOOKBACK CAP: max days to look back for price comparison */
  maxLookbackDays: number;
}

export interface TriggerResult {
  triggerType: TriggerType;
  fired: boolean;
  reason: string;
  value: number | null;
  threshold: number | null;
  /** For future prioritization (no behavior change yet) */
  weight: number;
}

export interface AssessmentDecision {
  shouldRun: boolean;
  reasons: string[];
  triggersFired: TriggerType[];
  debug: Record<string, unknown>;
}

/**
 * Protocol for market data access.
 * Implementations must provide these methods.
 */
export interface MarketDataProvider {
  getLastAssessmentTimestamp(marketId: string): Promise<number | null>;
  countNewRecords(marketId: string, sinceTimestamp: number): Promise<number>;
  getCurrentMarketPrice(marketId: string): Promise<number | null>;
  getMarketPriceAt(marketId: string, timestamp: number): Promise<number | null>;
  getLastModelProbability(marketId: string): Promise<number | null>;
  isMarketOpen(marketId: string): Promise<boolean>;
}

// ============================================================
// DEFAULT CONFIGURATION
// ============================================================

export const DEFAULT_THRESHOLDS: TriggerThresholds = {
  minNewRecords: 8,
  marketDeltaPp: 7.0,
  divergencePp: 10.0,
  maxDaysStale: 7,
  minHoursBetween: 1.0,
  maxLookbackDays: 7,
};

/** Per-market threshold overrides */
const MARKET_THRESHOLDS: Record<string, Partial<TriggerThresholds>> = {
  // Example: high-stakes markets get tighter triggers
  // 'us-presidential-election-2024': {
  //   minNewRecords: 5,
  //   marketDeltaPp: 5.0,
  //   divergencePp: 8.0,
  // },
};

export function getThresholds(marketId: string): TriggerThresholds {
  const overrides = MARKET_THRESHOLDS[marketId] || {};
  return { ...DEFAULT_THRESHOLDS, ...overrides };
}

// ============================================================
// INDIVIDUAL TRIGGER EVALUATORS
// ============================================================

/**
 * TRIGGER 1: Information Volume
 * 
 * Fire if we have enough new normalized records since last assessment.
 * This indicates new information has arrived worth analyzing.
 */
function evaluateInformationVolume(
  newRecordCount: number,
  threshold: number
): TriggerResult {
  const fired = newRecordCount >= threshold;
  
  return {
    triggerType: TriggerType.INFORMATION_VOLUME,
    fired,
    reason: fired
      ? `new_records=${newRecordCount} >= ${threshold}`
      : `new_records=${newRecordCount} < ${threshold}`,
    value: newRecordCount,
    threshold,
    weight: 1.0,
  };
}

/**
 * TRIGGER 2: Market Movement
 * 
 * Fire if Polymarket price has moved significantly since last assessment.
 * Uses absolute percentage points (pp), NOT percent change.
 * 
 * Example: 0.50 → 0.57 = 7pp (fires at 7pp threshold)
 */
function evaluateMarketMovement(
  currentPrice: number | null,
  previousPrice: number | null,
  thresholdPp: number
): TriggerResult {
  if (currentPrice === null || previousPrice === null) {
    return {
      triggerType: TriggerType.MARKET_MOVEMENT,
      fired: false,
      reason: 'price_data_unavailable',
      value: null,
      threshold: thresholdPp,
      weight: 1.0,
    };
  }
  
  // Calculate absolute delta in percentage points
  const deltaPp = Math.abs(currentPrice - previousPrice) * 100;
  const fired = deltaPp >= thresholdPp;
  
  return {
    triggerType: TriggerType.MARKET_MOVEMENT,
    fired,
    reason: fired
      ? `market_delta=${deltaPp.toFixed(1)}pp >= ${thresholdPp}pp`
      : `market_delta=${deltaPp.toFixed(1)}pp < ${thresholdPp}pp`,
    value: deltaPp,
    threshold: thresholdPp,
    weight: 1.0,
  };
}

/**
 * TRIGGER 3: Model-Market Divergence
 * 
 * Fire if our model's probability diverges significantly from market.
 * This suggests either:
 * - We have information the market doesn't
 * - We need to update our model
 * 
 * Either way, worth reassessing.
 */
function evaluateDivergence(
  modelProbability: number | null,
  marketProbability: number | null,
  thresholdPp: number
): TriggerResult {
  if (modelProbability === null || marketProbability === null) {
    return {
      triggerType: TriggerType.DIVERGENCE,
      fired: false,
      reason: 'probability_data_unavailable',
      value: null,
      threshold: thresholdPp,
      weight: 1.0,
    };
  }
  
  // Calculate absolute divergence in percentage points
  const divergencePp = Math.abs(modelProbability - marketProbability) * 100;
  const fired = divergencePp >= thresholdPp;
  
  return {
    triggerType: TriggerType.DIVERGENCE,
    fired,
    reason: fired
      ? `divergence=${divergencePp.toFixed(1)}pp >= ${thresholdPp}pp`
      : `divergence=${divergencePp.toFixed(1)}pp < ${thresholdPp}pp`,
    value: divergencePp,
    threshold: thresholdPp,
    weight: 1.0,
  };
}

/**
 * TRIGGER 4: Time Decay (Fallback)
 * 
 * Fire if too long since last assessment, BUT only if market is still open.
 * This is a safety net - ensures we don't go stale on open markets.
 * 
 * Should NOT fire for closed markets (no point reassessing).
 */
function evaluateTimeDecay(
  lastAssessmentTimestamp: number | null,
  currentTimestamp: number,
  maxDays: number,
  marketOpen: boolean
): TriggerResult {
  if (!marketOpen) {
    return {
      triggerType: TriggerType.TIME_DECAY,
      fired: false,
      reason: 'market_closed',
      value: null,
      threshold: maxDays,
      weight: 1.0,
    };
  }
  
  if (lastAssessmentTimestamp === null) {
    // Never assessed - definitely should run
    return {
      triggerType: TriggerType.TIME_DECAY,
      fired: true,
      reason: 'never_assessed',
      value: null,
      threshold: maxDays,
      weight: 1.0,
    };
  }
  
  // Calculate days since last assessment
  const msSince = currentTimestamp - lastAssessmentTimestamp;
  const daysSince = msSince / (1000 * 60 * 60 * 24);
  const fired = daysSince >= maxDays;
  
  return {
    triggerType: TriggerType.TIME_DECAY,
    fired,
    reason: fired
      ? `days_stale=${daysSince.toFixed(1)} >= ${maxDays}`
      : `days_stale=${daysSince.toFixed(1)} < ${maxDays}`,
    value: daysSince,
    threshold: maxDays,
    weight: 1.0,
  };
}

// ============================================================
// COOLDOWN CHECK
// ============================================================

/**
 * Check if enough time has passed since last assessment.
 * 
 * Returns true if we're past cooldown (assessment allowed).
 * Returns false if too recent (assessment blocked).
 * 
 * This prevents rapid-fire assessments even if triggers fire.
 */
function checkCooldown(
  lastAssessmentTimestamp: number | null,
  currentTimestamp: number,
  minHours: number
): boolean {
  if (lastAssessmentTimestamp === null) {
    return true; // Never assessed, no cooldown
  }
  
  const msSince = currentTimestamp - lastAssessmentTimestamp;
  const hoursSince = msSince / (1000 * 60 * 60);
  
  return hoursSince >= minHours;
}

// ============================================================
// MAIN FUNCTION
// ============================================================

/**
 * Decide whether a new assessment should run for a market.
 * 
 * This is the main entry point for the trigger engine.
 * 
 * @param marketId - Market identifier
 * @param dataProvider - Implementation of MarketDataProvider interface
 * @param thresholds - Optional custom thresholds (defaults to market or global)
 * @param currentTimestamp - Optional timestamp for testing (defaults to now)
 * 
 * @returns AssessmentDecision with shouldRun, reasons, and debug info
 * 
 * Logic:
 *   1. Check cooldown (blocks all if too recent)
 *   2. Evaluate all triggers
 *   3. Fire if ANY trigger fires
 *   4. Return full explanation
 */
export async function shouldAssess(
  marketId: string,
  dataProvider: MarketDataProvider,
  thresholds?: TriggerThresholds,
  currentTimestamp?: number
): Promise<AssessmentDecision> {
  // Get configuration
  const effectiveThresholds = thresholds ?? getThresholds(marketId);
  const now = currentTimestamp ?? Date.now();
  
  // Gather data
  const lastAssessmentTs = await dataProvider.getLastAssessmentTimestamp(marketId);
  const marketOpen = await dataProvider.isMarketOpen(marketId);
  
  // Initialize debug info
  const debug: Record<string, unknown> = {
    marketId,
    timestamp: now,
    lastAssessment: lastAssessmentTs,
    marketOpen,
    thresholds: effectiveThresholds,
    triggers: {},
  };
  
  // ========================================
  // COOLDOWN CHECK (blocks everything)
  // ========================================
  
  const pastCooldown = checkCooldown(
    lastAssessmentTs,
    now,
    effectiveThresholds.minHoursBetween
  );
  
  if (!pastCooldown) {
    let hoursSince = 0;
    if (lastAssessmentTs !== null) {
      hoursSince = (now - lastAssessmentTs) / (1000 * 60 * 60);
    }
    
    (debug as Record<string, unknown>)['cooldownBlocked'] = true;
    (debug as Record<string, unknown>)['hoursSinceLastAssessment'] = Math.round(hoursSince * 100) / 100;
    
    return {
      shouldRun: false,
      reasons: [`cooldown: ${hoursSince.toFixed(1)}h < ${effectiveThresholds.minHoursBetween}h`],
      triggersFired: [],
      debug,
    };
  }
  
  // ========================================
  // GATHER DATA FOR TRIGGERS
  // ========================================
  
  // Count new records since last assessment
  const sinceTs = lastAssessmentTs ?? 0;
  const newRecordCount = await dataProvider.countNewRecords(marketId, sinceTs);
  
  // Get prices
  // For market movement: cap lookback to prevent artificial deltas from old assessments
  const maxLookbackMs = effectiveThresholds.maxLookbackDays * 24 * 60 * 60 * 1000;
  const priceLookbackTs = Math.max(sinceTs, now - maxLookbackMs);
  
  const currentPrice = await dataProvider.getCurrentMarketPrice(marketId);
  const previousPrice = lastAssessmentTs !== null
    ? await dataProvider.getMarketPriceAt(marketId, priceLookbackTs)
    : null;
  
  // Get model probability
  const modelProb = await dataProvider.getLastModelProbability(marketId);
  
  (debug as Record<string, unknown>)['data'] = {
    newRecordCount,
    currentPrice,
    previousPrice,
    modelProbability: modelProb,
    priceLookbackTs,
  };
  
  // ========================================
  // EVALUATE ALL TRIGGERS
  // ========================================
  
  const triggerResults: TriggerResult[] = [];
  const triggersDebug: Record<string, unknown> = {};
  
  // 1. Information Volume
  const infoTrigger = evaluateInformationVolume(
    newRecordCount,
    effectiveThresholds.minNewRecords
  );
  triggerResults.push(infoTrigger);
  triggersDebug['information_volume'] = {
    fired: infoTrigger.fired,
    value: infoTrigger.value,
    threshold: infoTrigger.threshold,
    weight: infoTrigger.weight,
  };
  
  // 2. Market Movement
  const marketTrigger = evaluateMarketMovement(
    currentPrice,
    previousPrice,
    effectiveThresholds.marketDeltaPp
  );
  triggerResults.push(marketTrigger);
  triggersDebug['market_movement'] = {
    fired: marketTrigger.fired,
    value: marketTrigger.value,
    threshold: marketTrigger.threshold,
    weight: marketTrigger.weight,
  };
  
  // 3. Divergence
  const divergenceTrigger = evaluateDivergence(
    modelProb,
    currentPrice,
    effectiveThresholds.divergencePp
  );
  triggerResults.push(divergenceTrigger);
  triggersDebug['divergence'] = {
    fired: divergenceTrigger.fired,
    value: divergenceTrigger.value,
    threshold: divergenceTrigger.threshold,
    weight: divergenceTrigger.weight,
  };
  
  // 4. Time Decay (fallback)
  const timeTrigger = evaluateTimeDecay(
    lastAssessmentTs,
    now,
    effectiveThresholds.maxDaysStale,
    marketOpen
  );
  triggerResults.push(timeTrigger);
  triggersDebug['time_decay'] = {
    fired: timeTrigger.fired,
    value: timeTrigger.value,
    threshold: timeTrigger.threshold,
    weight: timeTrigger.weight,
  };
  
  (debug as Record<string, unknown>)['triggers'] = triggersDebug;
  
  // ========================================
  // AGGREGATE RESULTS
  // ========================================
  
  const firedTriggers = triggerResults.filter(t => t.fired);
  
  const shouldRun = firedTriggers.length > 0;
  const reasons = firedTriggers.map(t => t.reason);
  const triggersFired = firedTriggers.map(t => t.triggerType);
  
  return {
    shouldRun,
    reasons,
    triggersFired,
    debug,
  };
}

// ============================================================
// STUB DATA PROVIDER (for testing)
// ============================================================

export class StubMarketDataProvider implements MarketDataProvider {
  constructor(
    private lastAssessmentTs: number | null = null,
    private newRecordCount: number = 0,
    private currentPrice: number | null = null,
    private previousPrice: number | null = null,
    private modelProbability: number | null = null,
    private marketOpen: boolean = true
  ) {}
  
  async getLastAssessmentTimestamp(_marketId: string): Promise<number | null> {
    return this.lastAssessmentTs;
  }
  
  async countNewRecords(_marketId: string, _sinceTimestamp: number): Promise<number> {
    return this.newRecordCount;
  }
  
  async getCurrentMarketPrice(_marketId: string): Promise<number | null> {
    return this.currentPrice;
  }
  
  async getMarketPriceAt(_marketId: string, _timestamp: number): Promise<number | null> {
    return this.previousPrice;
  }
  
  async getLastModelProbability(_marketId: string): Promise<number | null> {
    return this.modelProbability;
  }
  
  async isMarketOpen(_marketId: string): Promise<boolean> {
    return this.marketOpen;
  }
}