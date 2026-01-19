/**
 * DEVIL'S ADVOCATE — V1.1 Post-Phase1 Challenge Layer
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * Triggers ONLY when model significantly disagrees with market.
 * 
 * Constraints:
 *   - CANNOT output a probability
 *   - CANNOT invent sources
 *   - CANNOT override abstention
 *   - Runs AFTER Phase 1, BEFORE Phase 2
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { logger } from 'firebase-functions/v2';
import { DerivedOsintSignal } from '../osint-synthesis';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface DevilsAdvocateInput {
  marketId: string;
  marketQuestion: string;
  timeHorizon: string;
  modelProbability: number;
  marketProbability: number;
  iswSummary: string | null;
  derivedSignals: DerivedOsintSignal[];
  currentConfidence: 'low' | 'medium' | 'high';
  marketLiquidity?: number;
}

export interface DevilsAdvocateOutput {
  triggered: boolean;
  deviation: number;
  deviationDirection: 'model_higher' | 'model_lower';
  counterArguments: CounterArgument[];
  historicalComparisons: HistoricalComparison[];
  assumptionsToChallenge: Assumption[];
  marketRationaleHypotheses: string[];
  confidenceAdjustmentSuggested: 'lower' | 'none';
  synthesizedChallenge: string;
}

export interface CounterArgument {
  argument: string;
  strength: 'weak' | 'moderate' | 'strong';
}

export interface HistoricalComparison {
  event: string;
  similarity: string;
  outcome: string;
  lesson: string;
}

export interface Assumption {
  assumption: string;
  vulnerability: string;
}

export interface DAConfig {
  deviationThresholdPp: number;
  minMarketLiquidity: number;
}

const DEFAULT_CONFIG: DAConfig = {
  deviationThresholdPp: 30,
  minMarketLiquidity: 100000
};

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN EXPORT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Run Devil's Advocate challenge.
 * 
 * Called AFTER Phase 1 generates initial probability.
 * Output is advisory — does NOT change probability.
 */
export function runDevilsAdvocate(
  input: DevilsAdvocateInput,
  config: Partial<DAConfig> = {}
): DevilsAdvocateOutput {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  
  const deviation = Math.abs(input.modelProbability - input.marketProbability) * 100;
  const direction = input.modelProbability > input.marketProbability ? 'model_higher' : 'model_lower';
  
  // Check trigger conditions
  if (!shouldTrigger(input, deviation, cfg)) {
    logger.info('[DevilsAdvocate] Not triggered', {
      marketId: input.marketId,
      deviation: deviation.toFixed(1),
      reason: 'Below threshold or insufficient liquidity'
    });
    
    return {
      triggered: false,
      deviation,
      deviationDirection: direction,
      counterArguments: [],
      historicalComparisons: [],
      assumptionsToChallenge: [],
      marketRationaleHypotheses: [],
      confidenceAdjustmentSuggested: 'none',
      synthesizedChallenge: ''
    };
  }
  
  logger.info('[DevilsAdvocate] Triggered', {
    marketId: input.marketId,
    deviation: deviation.toFixed(1),
    direction
  });
  
  // Generate challenge content
  const counterArguments = generateCounterArguments(input, direction);
  const historicalComparisons = generateHistoricalComparisons(input);
  const assumptionsToChallenge = generateAssumptions(direction);
  const marketRationaleHypotheses = generateMarketRationale(input, direction);
  
  // Determine confidence adjustment suggestion
  const confidenceAdjustment = determineConfidenceAdjustment(
    deviation, 
    counterArguments, 
    input.currentConfidence
  );
  
  // Synthesize for prompt
  const synthesizedChallenge = synthesize(
    deviation, 
    direction, 
    counterArguments, 
    confidenceAdjustment
  );
  
  return {
    triggered: true,
    deviation,
    deviationDirection: direction,
    counterArguments,
    historicalComparisons,
    assumptionsToChallenge,
    marketRationaleHypotheses,
    confidenceAdjustmentSuggested: confidenceAdjustment,
    synthesizedChallenge
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// TRIGGER LOGIC
// ═══════════════════════════════════════════════════════════════════════════════

function shouldTrigger(input: DevilsAdvocateInput, deviation: number, cfg: DAConfig): boolean {
  // Must exceed deviation threshold
  if (deviation < cfg.deviationThresholdPp) return false;
  
  // Must have sufficient liquidity (if provided)
  if (input.marketLiquidity !== undefined && input.marketLiquidity < cfg.minMarketLiquidity) {
    return false;
  }
  
  // High confidence with symmetric evidence doesn't trigger
  if (input.currentConfidence === 'high' && !hasAsymmetricEvidence(input)) {
    return false;
  }
  
  return true;
}

function hasAsymmetricEvidence(input: DevilsAdvocateInput): boolean {
  // Asymmetric if ISW says one thing and OSINT says another
  if (!input.iswSummary || input.derivedSignals.length === 0) return false;
  
  const iswLower = input.iswSummary.toLowerCase();
  const iswEscalation = /escala|intensif|threat|offensive/i.test(iswLower);
  const iswDeescalation = /de.?escala|stabiliz|pause|negotiat/i.test(iswLower);
  
  const osintEscalation = input.derivedSignals.some(s => 
    s.direction === 'escalation' || s.direction === 'mobilization'
  );
  const osintDeescalation = input.derivedSignals.some(s => 
    s.direction === 'de-escalation' || s.direction === 'negotiation_prep'
  );
  
  return (iswEscalation && osintDeescalation) || (iswDeescalation && osintEscalation);
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONTENT GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

function generateCounterArguments(
  input: DevilsAdvocateInput, 
  direction: 'model_higher' | 'model_lower'
): CounterArgument[] {
  const args: CounterArgument[] = [];
  
  if (direction === 'model_higher') {
    args.push({
      argument: 'Market participants may have information not captured in public OSINT',
      strength: 'moderate'
    });
    args.push({
      argument: 'Historical base rates for similar events typically lower than current signals suggest',
      strength: 'moderate'
    });
    if (input.derivedSignals.length > 0) {
      args.push({
        argument: 'OSINT signals may be amplified by selection bias in monitored channels',
        strength: 'weak'
      });
    }
  } else {
    args.push({
      argument: 'Market may be pricing in tail risks not fully captured by indicators',
      strength: 'moderate'
    });
    args.push({
      argument: 'Recent developments may have shifted priors faster than tier-1 analysis updates',
      strength: 'moderate'
    });
    if (input.iswSummary) {
      args.push({
        argument: 'Tier-1 sources may have publication lag missing rapid developments',
        strength: 'weak'
      });
    }
  }
  
  // Evidence-specific
  if (!input.iswSummary) {
    args.push({
      argument: 'No recent tier-1 analytic coverage — assessment relies primarily on OSINT',
      strength: 'moderate'
    });
  }
  
  if (input.derivedSignals.length === 0) {
    args.push({
      argument: 'No convergent OSINT signals — assessment relies on tier-1 analysis only',
      strength: 'weak'
    });
  }
  
  return args;
}

function generateHistoricalComparisons(input: DevilsAdvocateInput): HistoricalComparison[] {
  const comps: HistoricalComparison[] = [];
  const q = input.marketQuestion.toLowerCase();
  
  if (q.includes('nuclear')) {
    comps.push({
      event: 'Cuban Missile Crisis (1962)',
      similarity: 'Nuclear brinkmanship with stated red lines',
      outcome: 'De-escalation despite extreme tension',
      lesson: 'Public posturing often exceeds actual intent'
    });
  }
  
  if (q.includes('nato') || q.includes('alliance') || q.includes('join')) {
    comps.push({
      event: 'Finland/Sweden NATO accession (2022-2023)',
      similarity: 'Rapid alliance shift due to security crisis',
      outcome: 'Completed despite objections',
      lesson: 'Consensus can form faster than expected under pressure'
    });
  }
  
  if (q.includes('ceasefire') || q.includes('peace') || q.includes('negotiat')) {
    comps.push({
      event: 'Minsk Agreements (2014-2015)',
      similarity: 'Negotiated pause in active conflict',
      outcome: 'Temporary stabilization, eventual collapse',
      lesson: 'Ceasefires can hold longer than expected but rarely resolve underlying issues'
    });
  }
  
  if (q.includes('territorial') || q.includes('capture') || q.includes('control')) {
    comps.push({
      event: 'Kherson withdrawal (Nov 2022)',
      similarity: 'Major territorial shift after prolonged stalemate',
      outcome: 'Orderly withdrawal when position became untenable',
      lesson: 'Territorial changes often come suddenly after long periods of apparent stability'
    });
  }
  
  return comps;
}

function generateAssumptions(direction: 'model_higher' | 'model_lower'): Assumption[] {
  const assumptions: Assumption[] = [
    {
      assumption: 'Current trend continues',
      vulnerability: 'Discontinuous events (coups, accidents, deaths) can shift trajectories'
    },
    {
      assumption: 'Actors behave according to stated interests',
      vulnerability: 'Domestic political pressures may force irrational actions'
    }
  ];
  
  if (direction === 'model_higher') {
    assumptions.push({
      assumption: 'Signals indicate genuine intent',
      vulnerability: 'May be posturing or deception'
    });
  } else {
    assumptions.push({
      assumption: 'Absence of signals indicates stability',
      vulnerability: 'Preparations may be hidden or misclassified'
    });
  }
  
  return assumptions;
}

function generateMarketRationale(
  input: DevilsAdvocateInput, 
  direction: 'model_higher' | 'model_lower'
): string[] {
  const hypotheses: string[] = [];
  
  if (direction === 'model_higher') {
    hypotheses.push('Market may have longer memory of similar non-events');
    hypotheses.push('Large traders may have private information suggesting lower probability');
    hypotheses.push('Market may discount rhetoric as performative');
  } else {
    hypotheses.push('Market may price scenarios our indicators do not track');
    hypotheses.push('Sentiment may have shifted faster than tier-1 analysis');
    hypotheses.push('Retail traders may over-weight salient recent events');
  }
  
  if (input.marketLiquidity && input.marketLiquidity < 500000) {
    hypotheses.push('Lower liquidity may mean price is less informationally efficient');
  }
  
  return hypotheses;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIDENCE ADJUSTMENT
// ═══════════════════════════════════════════════════════════════════════════════

function determineConfidenceAdjustment(
  deviation: number,
  counterArgs: CounterArgument[],
  currentConfidence: 'low' | 'medium' | 'high'
): 'lower' | 'none' {
  // Count strong/moderate arguments
  const strong = counterArgs.filter(a => a.strength === 'strong').length;
  const moderate = counterArgs.filter(a => a.strength === 'moderate').length;
  
  // Large deviation with moderate+ counter-arguments → suggest lower
  if (deviation >= 30 && (strong >= 1 || moderate >= 2)) {
    return 'lower';
  }
  
  // Extreme deviation always suggests lower (unless already low)
  if (deviation >= 50 && currentConfidence !== 'low') {
    return 'lower';
  }
  
  return 'none';
}

// ═══════════════════════════════════════════════════════════════════════════════
// SYNTHESIS
// ═══════════════════════════════════════════════════════════════════════════════

function synthesize(
  deviation: number,
  direction: 'model_higher' | 'model_lower',
  counterArgs: CounterArgument[],
  confidenceAdj: 'lower' | 'none'
): string {
  const dirText = direction === 'model_higher' ? 'higher than' : 'lower than';
  
  const strongArgs = counterArgs
    .filter(a => a.strength !== 'weak')
    .map(a => a.argument)
    .slice(0, 2);
  
  let text = `Model assessment is ${deviation.toFixed(0)}pp ${dirText} market consensus.`;
  
  if (strongArgs.length > 0) {
    text += ` Key considerations: ${strongArgs.join('; ')}.`;
  }
  
  if (confidenceAdj === 'lower') {
    text += ' Confidence reduced due to significant market disagreement.';
  }
  
  return text;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT FORMATTER (for Phase 2 injection)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Format DA output for injection into Phase 2 prompt.
 */
export function formatDAForPrompt(da: DevilsAdvocateOutput): string {
  if (!da.triggered) return '';
  
  const lines: string[] = [
    '## Devil\'s Advocate Challenge',
    '',
    da.synthesizedChallenge,
    ''
  ];
  
  if (da.counterArguments.length > 0) {
    lines.push('Counter-arguments to address:');
    da.counterArguments
      .filter(a => a.strength !== 'weak')
      .forEach(a => lines.push(`- [${a.strength.toUpperCase()}] ${a.argument}`));
    lines.push('');
  }
  
  if (da.historicalComparisons.length > 0) {
    lines.push('Historical context:');
    da.historicalComparisons.forEach(h => 
      lines.push(`- ${h.event}: ${h.lesson}`)
    );
    lines.push('');
  }
  
  lines.push('The narrative should acknowledge this market disagreement and explain the model\'s reasoning.');
  
  return lines.join('\n');
}
