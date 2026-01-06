"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.generatePolymarketUrl = exports.getAttributionStats = exports.getRecentAttributions = exports.getAttributionsForMarket = exports.getAttributionRecord = exports.recordHandoff = exports.writeAttributionRecord = exports.createAttributionRecord = exports.generateAttributionId = exports.allValid = exports.validateMultiple = exports.getReplacementSuggestions = exports.getSuggestedReplacement = exports.assertValidRationale = exports.validateRationale = exports.validateLanguage = exports.findForbiddenTerms = exports.containsForbiddenTerms = exports.formatAssessmentSimple = exports.formatAssessment = exports.createAssessmentFromData = exports.createAssessment = exports.deriveConfidence = exports.deriveDirection = exports.FORBIDDEN_TERMS = exports.ACTION_LABEL = exports.SOURCE_ATTRIBUTION = exports.DISCLAIMER_TEXT = exports.BUILDER_TAG = void 0;
var types_1 = require("./types");
Object.defineProperty(exports, "BUILDER_TAG", { enumerable: true, get: function () { return types_1.BUILDER_TAG; } });
Object.defineProperty(exports, "DISCLAIMER_TEXT", { enumerable: true, get: function () { return types_1.DISCLAIMER_TEXT; } });
Object.defineProperty(exports, "SOURCE_ATTRIBUTION", { enumerable: true, get: function () { return types_1.SOURCE_ATTRIBUTION; } });
Object.defineProperty(exports, "ACTION_LABEL", { enumerable: true, get: function () { return types_1.ACTION_LABEL; } });
Object.defineProperty(exports, "FORBIDDEN_TERMS", { enumerable: true, get: function () { return types_1.FORBIDDEN_TERMS; } });
// ═══════════════════════════════════════════════════════════════════════════════
// DIRECTION MAPPING (MECHANICAL)
// ═══════════════════════════════════════════════════════════════════════════════
var direction_mapping_1 = require("./direction-mapping");
Object.defineProperty(exports, "deriveDirection", { enumerable: true, get: function () { return direction_mapping_1.deriveDirection; } });
Object.defineProperty(exports, "deriveConfidence", { enumerable: true, get: function () { return direction_mapping_1.deriveConfidence; } });
Object.defineProperty(exports, "createAssessment", { enumerable: true, get: function () { return direction_mapping_1.createAssessment; } });
Object.defineProperty(exports, "createAssessmentFromData", { enumerable: true, get: function () { return direction_mapping_1.createAssessmentFromData; } });
Object.defineProperty(exports, "formatAssessment", { enumerable: true, get: function () { return direction_mapping_1.formatAssessment; } });
Object.defineProperty(exports, "formatAssessmentSimple", { enumerable: true, get: function () { return direction_mapping_1.formatAssessmentSimple; } });
var language_validation_1 = require("./language-validation");
Object.defineProperty(exports, "containsForbiddenTerms", { enumerable: true, get: function () { return language_validation_1.containsForbiddenTerms; } });
Object.defineProperty(exports, "findForbiddenTerms", { enumerable: true, get: function () { return language_validation_1.findForbiddenTerms; } });
Object.defineProperty(exports, "validateLanguage", { enumerable: true, get: function () { return language_validation_1.validateLanguage; } });
Object.defineProperty(exports, "validateRationale", { enumerable: true, get: function () { return language_validation_1.validateRationale; } });
Object.defineProperty(exports, "assertValidRationale", { enumerable: true, get: function () { return language_validation_1.assertValidRationale; } });
Object.defineProperty(exports, "getSuggestedReplacement", { enumerable: true, get: function () { return language_validation_1.getSuggestedReplacement; } });
Object.defineProperty(exports, "getReplacementSuggestions", { enumerable: true, get: function () { return language_validation_1.getReplacementSuggestions; } });
Object.defineProperty(exports, "validateMultiple", { enumerable: true, get: function () { return language_validation_1.validateMultiple; } });
Object.defineProperty(exports, "allValid", { enumerable: true, get: function () { return language_validation_1.allValid; } });
var builder_attribution_1 = require("./builder-attribution");
Object.defineProperty(exports, "generateAttributionId", { enumerable: true, get: function () { return builder_attribution_1.generateAttributionId; } });
Object.defineProperty(exports, "createAttributionRecord", { enumerable: true, get: function () { return builder_attribution_1.createAttributionRecord; } });
Object.defineProperty(exports, "writeAttributionRecord", { enumerable: true, get: function () { return builder_attribution_1.writeAttributionRecord; } });
Object.defineProperty(exports, "recordHandoff", { enumerable: true, get: function () { return builder_attribution_1.recordHandoff; } });
Object.defineProperty(exports, "getAttributionRecord", { enumerable: true, get: function () { return builder_attribution_1.getAttributionRecord; } });
Object.defineProperty(exports, "getAttributionsForMarket", { enumerable: true, get: function () { return builder_attribution_1.getAttributionsForMarket; } });
Object.defineProperty(exports, "getRecentAttributions", { enumerable: true, get: function () { return builder_attribution_1.getRecentAttributions; } });
Object.defineProperty(exports, "getAttributionStats", { enumerable: true, get: function () { return builder_attribution_1.getAttributionStats; } });
Object.defineProperty(exports, "generatePolymarketUrl", { enumerable: true, get: function () { return builder_attribution_1.generatePolymarketUrl; } });
//# sourceMappingURL=index.js.map