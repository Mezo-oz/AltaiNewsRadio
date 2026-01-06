/**
 * MARKET SIGNAL ATTRIBUTION MODULE
 * 
 * Direction-only market signal attribution for Polymarket Builders Program.
 * 
 * Altai's assessments are calibrated against historical outcomes and 
 * updated as new OSINT becomes available.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ HARD CONSTRAINTS - VIOLATIONS ARE FORBIDDEN
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * ❌ NO trade sizing
 * ❌ NO trading language (buy, sell, undervalued, overvalued, alpha, edge)
 * ❌ NO execution logic
 * ❌ NO custody
 * ❌ NO timing recommendations
 * ❌ NO portfolio optimization
 * 
 * ✅ Altai provides beliefs, not instructions
 * ✅ Direction is a display transformation, not a trading rule
 * ✅ Builder attribution records origin of influence, not execution
 * 
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type {
  AssessmentDirection,
  AltaiAssessment,
  MarketAttributionPayload,
  BuilderAttributionRecord,
  FormattedAssessment,
  ForbiddenTerm
} from './types';

export {
  BUILDER_TAG,
  DISCLAIMER_TEXT,
  SOURCE_ATTRIBUTION,
  ACTION_LABEL,
  FORBIDDEN_TERMS
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// DIRECTION MAPPING (MECHANICAL)
// ═══════════════════════════════════════════════════════════════════════════════

export {
  deriveDirection,
  deriveConfidence,
  createAssessment,
  createAssessmentFromData,
  formatAssessment,
  formatAssessmentSimple
} from './direction-mapping';

// ═══════════════════════════════════════════════════════════════════════════════
// LANGUAGE VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

export type {
  LanguageValidationResult
} from './language-validation';

export {
  containsForbiddenTerms,
  findForbiddenTerms,
  validateLanguage,
  validateRationale,
  assertValidRationale,
  getSuggestedReplacement,
  getReplacementSuggestions,
  validateMultiple,
  allValid
} from './language-validation';

// ═══════════════════════════════════════════════════════════════════════════════
// BUILDER ATTRIBUTION (BACKEND-ONLY)
// ═══════════════════════════════════════════════════════════════════════════════

export type {
  AttributionStats
} from './builder-attribution';

export {
  generateAttributionId,
  createAttributionRecord,
  writeAttributionRecord,
  recordHandoff,
  getAttributionRecord,
  getAttributionsForMarket,
  getRecentAttributions,
  getAttributionStats,
  generatePolymarketUrl
} from './builder-attribution';
