/**
 * PRE-ASSESSMENT ABSTENTION GATE
 * 
 * CRITICAL: This runs BEFORE any LLM invocation, archetype logic, or probability.
 * If this returns decision: "ABSTAIN", the assessment MUST NOT proceed.
 * 
 * @version 4.4
 */

import { logger } from 'firebase-functions';
import { HARD_ABSTENTION_THRESHOLDS } from '../hardening/assessment-outcome';
import type { AssessmentContext } from '../assessment-data';

// ═══════════════════════════════════════════════════════════════════════════════
// KINETIC MARKET DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

const KINETIC_MARKET_KEYWORDS = [
  'invasion', 'invade', 'invaded',
  'attack', 'attacked', 'attacking',
  'military', 'troops', 'soldiers',
  'strike', 'strikes', 'struck',
  'war', 'warfare',
  'offensive', 'assault',
  'bomb', 'bombing', 'bombardment',
  'deploy', 'deployment',
  'mobilize', 'mobilization'
];

export function isKineticMarket(question: string): boolean {
  if (!question) return false;
  const q = question.toLowerCase();
  return KINETIC_MARKET_KEYWORDS.some(kw => q.includes(kw));
}

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE CREDIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

const KNOWN_SOURCE_PATTERNS = [
  // Wire services
  'reuters', 'associated press', 'afp', 'ap news', 'interfax', 'interfaxonline',
  // Western mainstream
  'new york times', 'washington post', 'wall street journal', 'guardian',
  'bbc', 'cnn', 'nbc', 'abc', 'cbs', 'fox news',
  'al jazeera', 'france 24', 'dw', 'dwglavnoe', 'the economist', 'financial times',
  // Regional/Ukrainian
  'kyiv independent', 'ukraine pravda', 'novaya gazeta', 'novaya_europe',
  'butusov', 'butusovplus',
  // Think tanks
  'institute for the study of war', 'isw', 'csis', 'rand', 'iiss',
  'janes', 'defense one', 'war on the rocks',
  // Government/Official
  'pentagon', 'state department', 'ministry of defence', 'mod', 'mod_russia',
  'white house', 'kremlin', 'nato',
  // Telegram channels (credible OSINT and news)
  'meduza', 'meduzalive', 'tvrain', 'tv rain', 'theins', 'theins_ru', 'the_insider',
  'mediazona', 'mediazzzona', 'kommersant', 'rbc', 'rbc_news',
  'bbc_russian', 'bbcrussian', 'moscowtimes', 'istories', 'istories_media',
  'deepstate', 'deepstateua', 'deepstatemap', 'cit', 'citeam',
  'tass', 'tass_agency', 'ria', 'rian_ru', 'ria_novosti',
  'rferl', 'radiosvoboda', 'rybar', 'wargonzo',
  // Telegram prefixed
  'telegram:meduza', 'telegram:tass', 'telegram:deepstate',
  'telegram:butusovplus', 'telegram:rybar', 'telegram:kommersant'
];

export function isKnownSource(source: string): boolean {
  if (!source) return false;
  const s = source.toLowerCase();
  return KNOWN_SOURCE_PATTERNS.some(pattern => s.includes(pattern));
}

// ═══════════════════════════════════════════════════════════════════════════════
// KINETIC INDICATORS
// ═══════════════════════════════════════════════════════════════════════════════

const KINETIC_INDICATOR_PATTERNS = [
  'troop movement', 'troop buildup', 'troop concentration',
  'mobilization', 'mobilizing', 'mobilized',
  'deployed', 'deploying', 'deployment',
  'military exercises', 'war games',
  'strike preparation', 'offensive preparation',
  'artillery', 'tanks', 'armored vehicles',
  'air strikes', 'bombing runs', 'sorties',
  'invasion force', 'amphibious', 'landing craft'
];

export function countKineticIndicators(text: string): number {
  if (!text) return 0;
  const t = text.toLowerCase();
  return KINETIC_INDICATOR_PATTERNS.filter(pattern => t.includes(pattern)).length;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface ContextStats {
  articles: number;
  words: number;
  sourcesObserved: number;
  knownSources: number;
  credibleSources: number;
  packets24h: number;
  packets7d: number;
  kineticIndicators: number;
  isKineticMarket: boolean;
}

export interface PreAssessmentAbstentionResult {
  decision: 'ASSESS' | 'ABSTAIN';
  abstentionCode?: string;
  reason?: string;
  negativeIndicators?: string[];
  contextStats?: ContextStats;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN GATE FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

export function checkPreAssessmentAbstention(
  marketId: string,
  region: string,
  marketQuestion: string,
  context: AssessmentContext,
  hoursUntilResolution: number | null
): PreAssessmentAbstentionResult {
  const T = HARD_ABSTENTION_THRESHOLDS;
  const negativeIndicators: string[] = [];
  
  // Compute evidence stats
  const contextStats = computeContextStats(context, marketQuestion);
  
  logger.info('[PreAssessmentGate] Context stats computed', { marketId, ...contextStats });
  
  // Run threshold checks
  const abstention = runThresholdChecks(marketId, region, contextStats, T, negativeIndicators);
  if (abstention) return { ...abstention, contextStats };
  
  // Recency check
  const recencyAbstention = checkRecency(
    marketId, region, contextStats, T, 
    hoursUntilResolution, negativeIndicators
  );
  if (recencyAbstention) return { ...recencyAbstention, contextStats };
  
  // Kinetic market checks
  if (contextStats.isKineticMarket) {
    const kineticAbstention = checkKineticRequirements(
      marketId, region, marketQuestion, contextStats, T, negativeIndicators
    );
    if (kineticAbstention) return { ...kineticAbstention, contextStats };
  }
  
  // All checks passed
  logger.info('[PreAssessmentGate] All checks passed, proceeding', { marketId, region });
  return { decision: 'ASSESS', contextStats };
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

function computeContextStats(context: AssessmentContext, question: string): ContextStats {
  const allArticles = [
    ...(context.tier1Articles || []),
    ...(context.tier2Articles || []),
    ...(context.tier3Articles || [])
  ];
  
  const sourceSet = new Set<string>();
  let knownSources = 0;
  
  for (const article of allArticles) {
    const source = article.source || 'unknown';
    sourceSet.add(source.toLowerCase());
    if (isKnownSource(source)) knownSources++;
  }
  
  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  
  let packets24h = 0, packets7d = 0;
  for (const article of allArticles) {
    const publishedAt = article.publishedAt || 0;
    if (publishedAt > oneDayAgo) packets24h++;
    if (publishedAt > sevenDaysAgo) packets7d++;
  }
  
  const allContent = allArticles.map(a => a.fullText || a.title || '').join(' ');
  
  return {
    articles: allArticles.length,
    words: context.totalWords || 0,
    sourcesObserved: sourceSet.size,
    knownSources,
    credibleSources: knownSources,
    packets24h,
    packets7d,
    kineticIndicators: countKineticIndicators(allContent),
    isKineticMarket: isKineticMarket(question)
  };
}

function runThresholdChecks(
  marketId: string, region: string, 
  stats: ContextStats, T: typeof HARD_ABSTENTION_THRESHOLDS,
  negativeIndicators: string[]
): Omit<PreAssessmentAbstentionResult, 'contextStats'> | null {
  
  if (stats.articles < T.MIN_ARTICLES) {
    negativeIndicators.push(`Only ${stats.articles} articles (min ${T.MIN_ARTICLES})`);
    return { decision: 'ABSTAIN', abstentionCode: 'INSUFFICIENT_ARTICLES',
      reason: `Only ${stats.articles} articles; min ${T.MIN_ARTICLES} required`, negativeIndicators };
  }
  
  if (stats.words < T.MIN_WORDS) {
    negativeIndicators.push(`Only ${stats.words} words (min ${T.MIN_WORDS})`);
    return { decision: 'ABSTAIN', abstentionCode: 'INSUFFICIENT_WORDS',
      reason: `Only ${stats.words} words; min ${T.MIN_WORDS} required`, negativeIndicators };
  }
  
  if (stats.sourcesObserved < T.MIN_SOURCES_OBSERVED) {
    negativeIndicators.push(`Only ${stats.sourcesObserved} sources (min ${T.MIN_SOURCES_OBSERVED})`);
    return { decision: 'ABSTAIN', abstentionCode: 'INSUFFICIENT_SOURCES',
      reason: `Only ${stats.sourcesObserved} sources; min ${T.MIN_SOURCES_OBSERVED} required`, negativeIndicators };
  }
  
  if (stats.knownSources < T.MIN_KNOWN_SOURCES) {
    negativeIndicators.push(`No known/credible sources (min ${T.MIN_KNOWN_SOURCES})`);
    return { decision: 'ABSTAIN', abstentionCode: 'NO_KNOWN_SOURCES',
      reason: `No known sources; min ${T.MIN_KNOWN_SOURCES} required`, negativeIndicators };
  }
  
  return null;
}

function checkRecency(
  marketId: string, region: string,
  stats: ContextStats, T: typeof HARD_ABSTENTION_THRESHOLDS,
  hoursUntilResolution: number | null,
  negativeIndicators: string[]
): Omit<PreAssessmentAbstentionResult, 'contextStats'> | null {
  
  const isNearResolution = hoursUntilResolution !== null && 
                           hoursUntilResolution < T.NEAR_RESOLUTION_HOURS;
  const hasRecentPackets = stats.packets24h > 0;
  
  const precursorBaselineEligible =
    stats.packets7d >= 2 &&
    stats.articles >= T.MIN_ARTICLES &&
    (stats.sourcesObserved >= 2 || stats.credibleSources >= 1);
  
  if (!hasRecentPackets && !precursorBaselineEligible && !isNearResolution) {
    negativeIndicators.push('No packets in last 24 hours');
    negativeIndicators.push('Insufficient 7-day evidence for precursor');
    return { decision: 'ABSTAIN', abstentionCode: 'NO_RECENT_PACKETS',
      reason: 'No recent packets and insufficient precursor evidence', negativeIndicators };
  }
  
  return null;
}

function checkKineticRequirements(
  marketId: string, region: string, question: string,
  stats: ContextStats, T: typeof HARD_ABSTENTION_THRESHOLDS,
  negativeIndicators: string[]
): Omit<PreAssessmentAbstentionResult, 'contextStats'> | null {
  
  logger.info('[PreAssessmentGate] Kinetic market, stricter thresholds', { marketId });
  
  if (stats.credibleSources < T.KINETIC_MIN_CREDIBLE_SOURCES) {
    negativeIndicators.push(`Kinetic requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources`);
    return { decision: 'ABSTAIN', abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
      reason: `Kinetic market requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources`, negativeIndicators };
  }
  
  if (stats.kineticIndicators < T.KINETIC_MIN_INDICATORS) {
    negativeIndicators.push('No kinetic indicators detected');
    return { decision: 'ABSTAIN', abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
      reason: `Kinetic market requires ${T.KINETIC_MIN_INDICATORS} kinetic indicators`, negativeIndicators };
  }
  
  if (stats.words < T.KINETIC_MIN_WORDS) {
    negativeIndicators.push(`Kinetic requires ${T.KINETIC_MIN_WORDS} words`);
    return { decision: 'ABSTAIN', abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
      reason: `Kinetic market requires ${T.KINETIC_MIN_WORDS} words`, negativeIndicators };
  }
  
  return null;
}
