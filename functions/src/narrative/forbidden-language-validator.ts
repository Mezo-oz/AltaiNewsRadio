/**
 * FORBIDDEN LANGUAGE VALIDATOR
 * 
 * Validates narrative outputs for probability language and other forbidden content.
 * Any narrative that fails validation must be rejected or flagged.
 * 
 * DESIGN PRINCIPLE: Target probabilistic implications about outcomes,
 * not generic reasoning connectives. "Therefore" is fine in explanation;
 * "therefore a ceasefire will happen" is not.
 * 
 * @version 1.1
 */

import { logger } from 'firebase-functions';

// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN PATTERNS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Probability language patterns - ABSOLUTE FORBIDDEN
 */
const PROBABILITY_PATTERNS: RegExp[] = [
  // ─────────────────────────────────────────────────────────────────────────────
  // PERCENTAGES AND NUMERIC PROBABILITY
  // ─────────────────────────────────────────────────────────────────────────────
  /\d+\s*%/g,
  /\d+\s*percent/gi,
  /probability\s*(of|is|at)/gi,
  /0\.\d+\s*(probability|chance)/gi,  // "0.35 probability"
  /\d+\/100/g,                         // "35/100"
  
  // Fractional probability
  /\b(one|two|three|four|five|six|seven|eight|nine)\s+in\s+(ten|four|three|five|twenty)\b/gi,
  /\b(two|three)\s+thirds?\b/gi,
  /\bhalf\s+(the\s+time|of\s+the\s+time)\b/gi,
  
  // ─────────────────────────────────────────────────────────────────────────────
  // LIKELIHOOD WORDS
  // ─────────────────────────────────────────────────────────────────────────────
  /\b(likely|unlikely|probable|improbable)\b/gi,
  /\b(likelihood|likeliness)\b/gi,
  /\bmore\s+(likely|probable)\b/gi,
  /\bless\s+(likely|probable)\b/gi,
  /\bhigher\s+(chance|probability|likelihood)\b/gi,
  /\blower\s+(chance|probability|likelihood)\b/gi,
  
  // ─────────────────────────────────────────────────────────────────────────────
  // CHANCE/ODDS WORDS
  // ─────────────────────────────────────────────────────────────────────────────
  /\b(chance|chances|odds)\s+(of|that|are|is)/gi,
  /\bgood\s+chance\b/gi,
  /\bslim\s+chance\b/gi,
  /\bfair\s+chance\b/gi,
  /\bodds-on\b/gi,
  /\blong\s*shot\b/gi,
  /\bcoin\s*flip\b/gi,
  /\btoss-?up\b/gi,
  
  // ─────────────────────────────────────────────────────────────────────────────
  // PROBABILITY QUANTIFIERS
  // ─────────────────────────────────────────────────────────────────────────────
  /\b(highly|very|extremely|somewhat|fairly)\s+(likely|unlikely|probable)\b/gi,
  /\bmore\s+(likely|probable)\s+than\s+not\b/gi,
  /\balmost\s+certain(ly)?\b/gi,
  /\bnear\s+certain(ty)?\b/gi,
  /\bvirtually\s+certain\b/gi,
  
  // ─────────────────────────────────────────────────────────────────────────────
  // BETTING/MARKET LANGUAGE
  // ─────────────────────────────────────────────────────────────────────────────
  /\bpriced\s+(in|at|for)\b/gi,
  /\bmarket\s+(implies|expects|prices)\b/gi,
  /\bimplied\s+probability\b/gi,
  /\bfavou?red\s+to\b/gi,
  /\bunderdog\b/gi,
  
  // ─────────────────────────────────────────────────────────────────────────────
  // FORECASTING LANGUAGE
  // ─────────────────────────────────────────────────────────────────────────────
  /\bwe\s+(assess|estimate|believe|judge)\s+that/gi,
  /\bour\s+(assessment|estimate|judgment)\s+is/gi,
  /\b(will|would|should)\s+probably\b/gi,
  /\bprobably\s+(will|would|won't|wouldn't)\b/gi,
  /\bbase\s+case\b/gi,
  
  // ─────────────────────────────────────────────────────────────────────────────
  // EXPECTATION/TRAJECTORY LANGUAGE
  // ─────────────────────────────────────────────────────────────────────────────
  /\bexpected\s+to\s+(happen|occur|succeed|fail|be)/gi,
  /\bset\s+to\s+(happen|occur|succeed|fail|be)/gi,
  /\bon\s+track\s+to\b/gi,
  /\bpoised\s+to\b/gi,
  /\bdestined\s+to\b/gi,
  
  // ─────────────────────────────────────────────────────────────────────────────
  // RISK LANGUAGE (when implying probability)
  // ─────────────────────────────────────────────────────────────────────────────
  /\brisk\s+of\s+\w+\s+(is|remains|appears)\s+(high|low|elevated|significant)/gi,
  /\b(high|low|significant|elevated)\s+risk\s+of/gi,
  /\bincreasingly\s+(likely|probable|certain)\b/gi,
  /\bdecreasing(ly)?\s+(likely|probable|certain)\b/gi
];

/**
 * Outcome-specific implication patterns - FORBIDDEN
 * These target probabilistic implications about the market outcome specifically,
 * NOT generic reasoning words like "therefore" or "suggests"
 */
const OUTCOME_IMPLICATION_PATTERNS: RegExp[] = [
  // Implications about outcomes
  /\bthis\s+suggests\s+(it|the\s+outcome|a\s+ceasefire|war|peace|the\s+market)\s+will/gi,
  /\btherefore\s+(it|a\s+ceasefire|war|peace|the\s+outcome)\s+will/gi,
  /\bsuggests\s+the\s+outcome\b/gi,
  /\bindicates\s+(it|the\s+outcome|a\s+ceasefire|war|peace)\s+will/gi,
  /\bimplies\s+(it|the\s+outcome|a\s+ceasefire|war|peace)\s+will/gi,
  /\bpoints\s+to\s+(a|an)\s+(positive|negative|yes|no)\s+outcome/gi,
  
  // Directional judgment about forecasts
  /\b(supports|undermines|strengthens|weakens)\s+(the|our|a)\s+(assessment|forecast|prediction)/gi,
  /\bpoints\s+(toward|to|towards)\s+(a|an|the)\s+(higher|lower)\s+(probability|chance|likelihood)/gi,
  
  // Confidence assertions
  /\bwe\s+are\s+(confident|certain|sure)\s+that/gi,
  /\bhigh\s+confidence\s+that/gi,
  /\blow\s+confidence\s+that/gi
];

/**
 * New evidence introduction - FORBIDDEN
 * Narrator must only use artifacts provided
 */
const NEW_EVIDENCE_PATTERNS: RegExp[] = [
  /\brecent\s+reports\s+(suggest|indicate|show)/gi,
  /\baccording\s+to\s+sources/gi,
  /\bunconfirmed\s+reports/gi,
  /\bit\s+is\s+(reported|rumored|believed)\s+that/gi,
  /\bsources\s+say\b/gi,
  /\breportedly\b/gi
];

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface ValidationViolation {
  pattern: string;
  match: string;
  location: string; // Field where violation was found
  severity: 'critical' | 'warning';
}

export interface ValidationResult {
  valid: boolean;
  violations: ValidationViolation[];
  criticalCount: number;
  warningCount: number;
  summary: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check text against a pattern set
 */
function checkPatterns(
  text: string,
  patterns: RegExp[],
  location: string,
  severity: 'critical' | 'warning'
): ValidationViolation[] {
  const violations: ValidationViolation[] = [];
  
  for (const pattern of patterns) {
    // Reset regex lastIndex for global patterns
    pattern.lastIndex = 0;
    
    let match;
    while ((match = pattern.exec(text)) !== null) {
      violations.push({
        pattern: pattern.source,
        match: match[0],
        location,
        severity
      });
    }
  }
  
  return violations;
}

/**
 * Validate a single text field
 */
export function validateTextField(
  text: string,
  fieldName: string
): ValidationViolation[] {
  const violations: ValidationViolation[] = [];
  
  // Critical: Probability language (absolute ban)
  violations.push(...checkPatterns(text, PROBABILITY_PATTERNS, fieldName, 'critical'));
  
  // Critical: Outcome-specific implications (absolute ban)
  violations.push(...checkPatterns(text, OUTCOME_IMPLICATION_PATTERNS, fieldName, 'critical'));
  
  // Warning: New evidence introduction
  violations.push(...checkPatterns(text, NEW_EVIDENCE_PATTERNS, fieldName, 'warning'));
  
  return violations;
}

/**
 * Validate full narrative output
 */
export function validateNarrative(narrative: {
  bluf?: string;
  deepAssessment?: {
    whereHaveWeSeenThisBefore?: string;
    whatsHappeningNow?: string;
    whyDoTheseIndicatorsMatter?: string;
    thingsThatCouldAlterThisAssessment?: string;
    whatWereWatching?: string;
  };
  missingData?: string[];
}): ValidationResult {
  const allViolations: ValidationViolation[] = [];
  
  // Validate BLUF
  if (narrative.bluf) {
    allViolations.push(...validateTextField(narrative.bluf, 'bluf'));
  }
  
  // Validate deep assessment sections
  if (narrative.deepAssessment) {
    const sections = [
      { field: 'whereHaveWeSeenThisBefore', value: narrative.deepAssessment.whereHaveWeSeenThisBefore },
      { field: 'whatsHappeningNow', value: narrative.deepAssessment.whatsHappeningNow },
      { field: 'whyDoTheseIndicatorsMatter', value: narrative.deepAssessment.whyDoTheseIndicatorsMatter },
      { field: 'thingsThatCouldAlterThisAssessment', value: narrative.deepAssessment.thingsThatCouldAlterThisAssessment },
      { field: 'whatWereWatching', value: narrative.deepAssessment.whatWereWatching }
    ];
    
    for (const section of sections) {
      if (section.value) {
        allViolations.push(...validateTextField(section.value, `deepAssessment.${section.field}`));
      }
    }
  }
  
  // Validate missing data entries (shouldn't have probability language)
  if (narrative.missingData) {
    for (let i = 0; i < narrative.missingData.length; i++) {
      allViolations.push(...validateTextField(narrative.missingData[i], `missingData[${i}]`));
    }
  }
  
  const criticalCount = allViolations.filter(v => v.severity === 'critical').length;
  const warningCount = allViolations.filter(v => v.severity === 'warning').length;
  
  const valid = criticalCount === 0;
  
  let summary: string;
  if (valid && warningCount === 0) {
    summary = 'Narrative passed all validation checks';
  } else if (valid) {
    summary = `Narrative valid with ${warningCount} warning(s)`;
  } else {
    summary = `Narrative FAILED: ${criticalCount} critical violation(s), ${warningCount} warning(s)`;
  }
  
  return {
    valid,
    violations: allViolations,
    criticalCount,
    warningCount,
    summary
  };
}

/**
 * Quick check if text contains any forbidden content (for use in retriever)
 */
export function containsForbiddenContent(text: string): { forbidden: boolean; violations: string[] } {
  const violations: string[] = [];
  
  for (const pattern of PROBABILITY_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      violations.push(`Probability language detected: ${pattern.source}`);
    }
  }
  
  for (const pattern of OUTCOME_IMPLICATION_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      violations.push(`Outcome implication detected: ${pattern.source}`);
    }
  }
  
  return {
    forbidden: violations.length > 0,
    violations
  };
}

/**
 * Sanitize text by removing forbidden patterns (last resort)
 * Use only when regeneration has failed
 */
export function sanitizeText(text: string): string {
  let sanitized = text;
  
  // Replace percentage patterns
  sanitized = sanitized.replace(/\d+\s*%/g, '[REDACTED]');
  
  // Replace likelihood words with neutral alternatives
  const replacements: [RegExp, string][] = [
    [/\blikely\b/gi, 'possible'],
    [/\bunlikely\b/gi, 'uncertain'],
    [/\bprobable\b/gi, 'potential'],
    [/\bimprobable\b/gi, 'uncertain'],
    [/\bchance\b/gi, 'possibility'],
    [/\bodds\b/gi, 'situation']
  ];
  
  for (const [pattern, replacement] of replacements) {
    sanitized = sanitized.replace(pattern, replacement);
  }
  
  return sanitized;
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOGGING & AUDIT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Log validation result for audit
 */
export function logValidationResult(
  marketId: string,
  result: ValidationResult
): void {
  if (!result.valid) {
    logger.error(`[ForbiddenLanguage] Validation FAILED for ${marketId}:`, {
      criticalCount: result.criticalCount,
      warningCount: result.warningCount,
      violations: result.violations.slice(0, 10) // Limit logged violations
    });
  } else if (result.warningCount > 0) {
    logger.warn(`[ForbiddenLanguage] Validation passed with warnings for ${marketId}:`, {
      warningCount: result.warningCount,
      warnings: result.violations.filter(v => v.severity === 'warning').slice(0, 5)
    });
  } else {
    logger.info(`[ForbiddenLanguage] Validation passed for ${marketId}`);
  }
}
