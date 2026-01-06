"use strict";
/**
 * DEEP ASSESSMENT V4 MODULE
 *
 * Two-Phase Intelligence Architecture.
 * Phase 1: Analytical Core (probability computation)
 * Phase 2: Senior Intelligence Brief (narrative)
 *
 * @version 4.4
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getApplicablePrior = exports.getActorArchetype = exports.NON_STATE_ARCHETYPES = exports.STATE_ARCHETYPES = exports.ACTOR_ARCHETYPE_MAP = exports.MODEL_CONFIG = exports.parsePhase2Response = exports.parsePhase1Response = exports.callGemini = exports.buildPhase2Prompt = exports.buildPhase1Prompt = exports.PHASE2_SYSTEM_PROMPT = exports.PHASE1_SYSTEM_PROMPT = exports.dampenGreatPowerConfidence = exports.isGreatPowerConflictMarket = exports.inferDominantOutcome = exports.clampProbability = exports.scrubNonFiniteNumbers = exports.inferActorFromRegion = exports.extractPrimaryActor = exports.inferMarketType = exports.generateFallbackForecast = exports.countKineticIndicators = exports.isKnownSource = exports.isKineticMarket = exports.checkPreAssessmentAbstention = exports.batchDeepAssessV4 = exports.deepAssessV4 = exports.runV4Assessment = void 0;
// Main runner
var assessment_runner_1 = require("./assessment-runner");
Object.defineProperty(exports, "runV4Assessment", { enumerable: true, get: function () { return assessment_runner_1.runV4Assessment; } });
// HTTP endpoints
var endpoints_1 = require("./endpoints");
Object.defineProperty(exports, "deepAssessV4", { enumerable: true, get: function () { return endpoints_1.deepAssessV4; } });
Object.defineProperty(exports, "batchDeepAssessV4", { enumerable: true, get: function () { return endpoints_1.batchDeepAssessV4; } });
// Abstention gate
var abstention_gate_1 = require("./abstention-gate");
Object.defineProperty(exports, "checkPreAssessmentAbstention", { enumerable: true, get: function () { return abstention_gate_1.checkPreAssessmentAbstention; } });
Object.defineProperty(exports, "isKineticMarket", { enumerable: true, get: function () { return abstention_gate_1.isKineticMarket; } });
Object.defineProperty(exports, "isKnownSource", { enumerable: true, get: function () { return abstention_gate_1.isKnownSource; } });
Object.defineProperty(exports, "countKineticIndicators", { enumerable: true, get: function () { return abstention_gate_1.countKineticIndicators; } });
// Fallback generator
var fallback_generator_1 = require("./fallback-generator");
Object.defineProperty(exports, "generateFallbackForecast", { enumerable: true, get: function () { return fallback_generator_1.generateFallbackForecast; } });
// Market utilities
var market_utils_1 = require("./market-utils");
Object.defineProperty(exports, "inferMarketType", { enumerable: true, get: function () { return market_utils_1.inferMarketType; } });
Object.defineProperty(exports, "extractPrimaryActor", { enumerable: true, get: function () { return market_utils_1.extractPrimaryActor; } });
Object.defineProperty(exports, "inferActorFromRegion", { enumerable: true, get: function () { return market_utils_1.inferActorFromRegion; } });
Object.defineProperty(exports, "scrubNonFiniteNumbers", { enumerable: true, get: function () { return market_utils_1.scrubNonFiniteNumbers; } });
// Probability processing
var probability_processing_1 = require("./probability-processing");
Object.defineProperty(exports, "clampProbability", { enumerable: true, get: function () { return probability_processing_1.clampProbability; } });
Object.defineProperty(exports, "inferDominantOutcome", { enumerable: true, get: function () { return probability_processing_1.inferDominantOutcome; } });
Object.defineProperty(exports, "isGreatPowerConflictMarket", { enumerable: true, get: function () { return probability_processing_1.isGreatPowerConflictMarket; } });
Object.defineProperty(exports, "dampenGreatPowerConfidence", { enumerable: true, get: function () { return probability_processing_1.dampenGreatPowerConfidence; } });
// Prompts
var prompts_1 = require("./prompts");
Object.defineProperty(exports, "PHASE1_SYSTEM_PROMPT", { enumerable: true, get: function () { return prompts_1.PHASE1_SYSTEM_PROMPT; } });
Object.defineProperty(exports, "PHASE2_SYSTEM_PROMPT", { enumerable: true, get: function () { return prompts_1.PHASE2_SYSTEM_PROMPT; } });
Object.defineProperty(exports, "buildPhase1Prompt", { enumerable: true, get: function () { return prompts_1.buildPhase1Prompt; } });
Object.defineProperty(exports, "buildPhase2Prompt", { enumerable: true, get: function () { return prompts_1.buildPhase2Prompt; } });
// Gemini client
var gemini_client_1 = require("./gemini-client");
Object.defineProperty(exports, "callGemini", { enumerable: true, get: function () { return gemini_client_1.callGemini; } });
Object.defineProperty(exports, "parsePhase1Response", { enumerable: true, get: function () { return gemini_client_1.parsePhase1Response; } });
Object.defineProperty(exports, "parsePhase2Response", { enumerable: true, get: function () { return gemini_client_1.parsePhase2Response; } });
Object.defineProperty(exports, "MODEL_CONFIG", { enumerable: true, get: function () { return gemini_client_1.MODEL_CONFIG; } });
// Archetypes (re-export)
var archetypes_1 = require("./archetypes");
Object.defineProperty(exports, "ACTOR_ARCHETYPE_MAP", { enumerable: true, get: function () { return archetypes_1.ACTOR_ARCHETYPE_MAP; } });
Object.defineProperty(exports, "STATE_ARCHETYPES", { enumerable: true, get: function () { return archetypes_1.STATE_ARCHETYPES; } });
Object.defineProperty(exports, "NON_STATE_ARCHETYPES", { enumerable: true, get: function () { return archetypes_1.NON_STATE_ARCHETYPES; } });
Object.defineProperty(exports, "getActorArchetype", { enumerable: true, get: function () { return archetypes_1.getActorArchetype; } });
Object.defineProperty(exports, "getApplicablePrior", { enumerable: true, get: function () { return archetypes_1.getApplicablePrior; } });
//# sourceMappingURL=index.js.map