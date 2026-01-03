/**
 * Narrative ↔ Probability Consistency Checker
 * 
 * Post-assessment sanity check that detects inconsistencies between
 * narrative language and numerical probability.
 * 
 * INVARIANT: Does NOT auto-fix - only flags and logs
 * INVARIANT: Fails closed on detected inconsistency
 * INVARIANT: All inconsistencies are logged with full context
 * 
 * @version 1.0
 */

import { logger } from 'firebase-functions';

// ============================================================
// TYPES
// ============================================================

export type ConsistencyStatus = 'CONSISTENT' | 'INCONSISTENT' | 'UNCERTAIN';

export interface LanguageSignal {
  pattern: string;
  matchedText: string;
  impliedProbabilityRange: [number, number];  // min, max
  confidence: number;
}

export interface ConsistencyCheckResult {
  status: ConsistencyStatus;
  probability: number;
  narrativeLanguage: LanguageSignal[];
  impliedProbabilityRange: [number, number] | null;
  inconsistencies: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  shouldBlock: boolean;
  timestamp: number;
  auditLog: string[];
}

// ============================================================
// LANGUAGE PATTERNS WITH IMPLIED PROBABILITIES
// ============================================================

interface LanguagePattern {
  regex: RegExp;
  impliedRange: [number, number];
  confidence: number;
}

// LOW probability language (implies <35%)
const LOW_PROBABILITY_PATTERNS: LanguagePattern[] = [
  { regex: /\bunlikely\b/i, impliedRange: [10, 35], confidence: 0.9 },
  { regex: /\bimprobable\b/i, impliedRange: [5, 25], confidence: 0.9 },
  { regex: /\bdoubtful\b/i, impliedRange: [10, 30], confidence: 0.85 },
  { regex: /\bremote (chance|possibility)\b/i, impliedRange: [5, 15], confidence: 0.9 },
  { regex: /\bvery unlikely\b/i, impliedRange: [2, 15], confidence: 0.95 },
  { regex: /\bhighly improbable\b/i, impliedRange: [2, 10], confidence: 0.95 },
  { regex: /\bwill (probably |likely )?not\b/i, impliedRange: [10, 35], confidence: 0.85 },
  { regex: /\bwon't\b/i, impliedRange: [10, 35], confidence: 0.8 },
  { regex: /\bno (real |serious )?prospect\b/i, impliedRange: [5, 20], confidence: 0.9 },
  { regex: /\blong shot\b/i, impliedRange: [5, 20], confidence: 0.85 },
  { regex: /\bfar-fetched\b/i, impliedRange: [5, 15], confidence: 0.85 },
];

// HIGH probability language (implies >65%)
const HIGH_PROBABILITY_PATTERNS: LanguagePattern[] = [
  { regex: /\blikely\b/i, impliedRange: [60, 80], confidence: 0.85 },
  { regex: /\bprobable\b/i, impliedRange: [55, 75], confidence: 0.85 },
  { regex: /\bexpected\b/i, impliedRange: [60, 85], confidence: 0.8 },
  { regex: /\bvery likely\b/i, impliedRange: [75, 90], confidence: 0.9 },
  { regex: /\bhighly likely\b/i, impliedRange: [80, 95], confidence: 0.95 },
  { regex: /\balmost certain\b/i, impliedRange: [85, 98], confidence: 0.95 },
  { regex: /\bwill (likely |probably )?(happen|occur)\b/i, impliedRange: [65, 85], confidence: 0.85 },
  { regex: /\binevitable\b/i, impliedRange: [90, 99], confidence: 0.9 },
  { regex: /\bcertain(ty)?\b/i, impliedRange: [85, 98], confidence: 0.85 },
  { regex: /\bconfident\b/i, impliedRange: [65, 85], confidence: 0.75 },
  { regex: /\bstrong (chance|likelihood)\b/i, impliedRange: [65, 85], confidence: 0.85 },
];

// MEDIUM/NEUTRAL probability language (implies 35-65%)
const NEUTRAL_PROBABILITY_PATTERNS: LanguagePattern[] = [
  { regex: /\bpossible\b/i, impliedRange: [25, 55], confidence: 0.7 },
  { regex: /\bmay\b/i, impliedRange: [30, 60], confidence: 0.6 },
  { regex: /\bmight\b/i, impliedRange: [25, 55], confidence: 0.6 },
  { regex: /\bcould\b/i, impliedRange: [25, 60], confidence: 0.6 },
  { regex: /\buncertain\b/i, impliedRange: [35, 65], confidence: 0.7 },
  { regex: /\b50[- ]?50\b/i, impliedRange: [45, 55], confidence: 0.95 },
  { regex: /\btoss[- ]?up\b/i, impliedRange: [40, 60], confidence: 0.9 },
  { regex: /\beither way\b/i, impliedRange: [40, 60], confidence: 0.85 },
];

// ============================================================
// CORE CHECKING LOGIC
// ============================================================

/**
 * Extract language signals from narrative text.
 */
function extractLanguageSignals(narrative: string): LanguageSignal[] {
  const signals: LanguageSignal[] = [];
  
  const allPatterns = [
    ...LOW_PROBABILITY_PATTERNS,
    ...HIGH_PROBABILITY_PATTERNS,
    ...NEUTRAL_PROBABILITY_PATTERNS
  ];
  
  for (const pattern of allPatterns) {
    const match = narrative.match(pattern.regex);
    if (match) {
      signals.push({
        pattern: pattern.regex.source,
        matchedText: match[0],
        impliedProbabilityRange: pattern.impliedRange,
        confidence: pattern.confidence
      });
    }
  }
  
  return signals;
}

/**
 * Compute the implied probability range from multiple signals.
 */
function computeImpliedRange(signals: LanguageSignal[]): [number, number] | null {
  if (signals.length === 0) return null;
  
  // Weight by confidence and find consensus range
  let weightedMin = 0;
  let weightedMax = 0;
  let totalWeight = 0;
  
  for (const signal of signals) {
    weightedMin += signal.impliedProbabilityRange[0] * signal.confidence;
    weightedMax += signal.impliedProbabilityRange[1] * signal.confidence;
    totalWeight += signal.confidence;
  }
  
  if (totalWeight === 0) return null;
  
  return [
    Math.round(weightedMin / totalWeight),
    Math.round(weightedMax / totalWeight)
  ];
}

/**
 * Check if probability is consistent with implied range.
 */
function isConsistent(probability: number, impliedRange: [number, number] | null): boolean {
  if (!impliedRange) return true;  // No range = assume consistent
  
  // Allow 10% tolerance
  const tolerance = 10;
  return probability >= (impliedRange[0] - tolerance) && 
         probability <= (impliedRange[1] + tolerance);
}

/**
 * Determine severity of inconsistency.
 */
function determineSeverity(
  probability: number, 
  impliedRange: [number, number] | null,
  signals: LanguageSignal[]
): 'low' | 'medium' | 'high' | 'critical' {
  if (!impliedRange) return 'low';
  
  const midpoint = (impliedRange[0] + impliedRange[1]) / 2;
  const distance = Math.abs(probability - midpoint);
  const avgConfidence = signals.length > 0 
    ? signals.reduce((sum, s) => sum + s.confidence, 0) / signals.length
    : 0;
  
  // Critical: probability is inverted from narrative (e.g., "unlikely" but prob > 65%)
  if ((probability > 65 && impliedRange[1] < 40) ||
      (probability < 35 && impliedRange[0] > 60)) {
    return 'critical';
  }
  
  // High: large distance with high confidence signals
  if (distance > 30 && avgConfidence > 0.8) {
    return 'high';
  }
  
  // Medium: moderate distance
  if (distance > 20) {
    return 'medium';
  }
  
  return 'low';
}

// ============================================================
// MAIN CHECK FUNCTION
// ============================================================

/**
 * Check consistency between narrative language and probability.
 * 
 * INVARIANT: Does NOT auto-fix
 * INVARIANT: Fails closed on critical inconsistency
 */
export function checkNarrativeProbabilityConsistency(
  narrative: string,
  probability: number,
  options: {
    blockOnInconsistency?: boolean;
    minSeverityToBlock?: 'low' | 'medium' | 'high' | 'critical';
  } = {}
): ConsistencyCheckResult {
  const {
    blockOnInconsistency = true,
    minSeverityToBlock = 'high'
  } = options;
  
  const timestamp = Date.now();
  const auditLog: string[] = [];
  
  auditLog.push(`Checking consistency for probability: ${probability}%`);
  
  // Extract language signals
  const signals = extractLanguageSignals(narrative);
  auditLog.push(`Found ${signals.length} language signals`);
  
  if (signals.length === 0) {
    return {
      status: 'UNCERTAIN',
      probability,
      narrativeLanguage: [],
      impliedProbabilityRange: null,
      inconsistencies: [],
      severity: 'low',
      shouldBlock: false,
      timestamp,
      auditLog: [...auditLog, 'No probability language detected - cannot check consistency']
    };
  }
  
  // Compute implied range
  const impliedRange = computeImpliedRange(signals);
  auditLog.push(`Implied probability range: ${impliedRange ? `[${impliedRange[0]}%, ${impliedRange[1]}%]` : 'unknown'}`);
  
  // Check consistency
  const consistent = isConsistent(probability, impliedRange);
  const severity = determineSeverity(probability, impliedRange, signals);
  
  // Build inconsistency messages
  const inconsistencies: string[] = [];
  
  if (!consistent && impliedRange) {
    inconsistencies.push(
      `Probability ${probability}% is outside implied range [${impliedRange[0]}%, ${impliedRange[1]}%]`
    );
    
    for (const signal of signals) {
      if (probability < signal.impliedProbabilityRange[0] - 10 ||
          probability > signal.impliedProbabilityRange[1] + 10) {
        inconsistencies.push(
          `Language "${signal.matchedText}" implies ${signal.impliedProbabilityRange[0]}-${signal.impliedProbabilityRange[1]}%, ` +
          `but probability is ${probability}%`
        );
      }
    }
  }
  
  // Determine if should block
  const severityOrder = ['low', 'medium', 'high', 'critical'];
  const shouldBlock = blockOnInconsistency && 
                      !consistent && 
                      severityOrder.indexOf(severity) >= severityOrder.indexOf(minSeverityToBlock);
  
  const status: ConsistencyStatus = consistent ? 'CONSISTENT' : 'INCONSISTENT';
  
  // Log result
  if (!consistent) {
    logger.warn('[ConsistencyChecker] INCONSISTENCY DETECTED', {
      probability,
      impliedRange,
      severity,
      shouldBlock,
      signals: signals.map(s => s.matchedText)
    });
    
    auditLog.push(`INCONSISTENCY: severity=${severity}, shouldBlock=${shouldBlock}`);
  } else {
    logger.info('[ConsistencyChecker] Consistency check passed', {
      probability,
      impliedRange
    });
    auditLog.push('Consistency check PASSED');
  }
  
  return {
    status,
    probability,
    narrativeLanguage: signals,
    impliedProbabilityRange: impliedRange,
    inconsistencies,
    severity,
    shouldBlock,
    timestamp,
    auditLog
  };
}

/**
 * Require consistency - throws if inconsistent and severe.
 * 
 * INVARIANT: Does NOT auto-fix
 * INVARIANT: Throws to fail closed
 */
export function requireNarrativeProbabilityConsistency(
  narrative: string,
  probability: number
): ConsistencyCheckResult {
  const result = checkNarrativeProbabilityConsistency(narrative, probability, {
    blockOnInconsistency: true,
    minSeverityToBlock: 'high'
  });
  
  if (result.shouldBlock) {
    const error = new Error(
      `Narrative-probability inconsistency detected (${result.severity}): ` +
      result.inconsistencies.join('; ')
    );
    (error as any).code = 'NARRATIVE_PROBABILITY_INCONSISTENT';
    (error as any).consistencyResult = result;
    
    logger.error('[ConsistencyChecker] BLOCKING due to inconsistency', {
      probability,
      severity: result.severity,
      inconsistencies: result.inconsistencies
    });
    
    throw error;
  }
  
  return result;
}

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

/**
 * Get a human-readable summary of the consistency check.
 */
export function formatConsistencyCheckSummary(result: ConsistencyCheckResult): string {
  const lines: string[] = [];
  
  lines.push(`=== CONSISTENCY CHECK: ${result.status} ===`);
  lines.push(`Probability: ${result.probability}%`);
  
  if (result.impliedProbabilityRange) {
    lines.push(`Implied Range: ${result.impliedProbabilityRange[0]}% - ${result.impliedProbabilityRange[1]}%`);
  }
  
  if (result.narrativeLanguage.length > 0) {
    lines.push(`Language Signals:`);
    for (const signal of result.narrativeLanguage) {
      lines.push(`  - "${signal.matchedText}" → ${signal.impliedProbabilityRange[0]}-${signal.impliedProbabilityRange[1]}%`);
    }
  }
  
  if (result.inconsistencies.length > 0) {
    lines.push(`Inconsistencies (${result.severity}):`);
    for (const inc of result.inconsistencies) {
      lines.push(`  ⚠️ ${inc}`);
    }
  }
  
  lines.push(`Should Block: ${result.shouldBlock}`);
  
  return lines.join('\n');
}
