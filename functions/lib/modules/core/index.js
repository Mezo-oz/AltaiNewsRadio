"use strict";
/**
 * CORE MODULE
 *
 * Shared infrastructure: config, registry, alerting, guards.
 *
 * @version 1.1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeEventAwareEvidenceMass = exports.detectEventClass = exports.getEffectiveTierWeightByTier = exports.getEffectiveTierWeight = exports.EVENT_CLASS_MULTIPLIERS = exports.getBurstStats = exports.detectBurst = exports.clearSkipRetryLock = exports.recordSkipRetryTrigger = exports.canTriggerSkipRetry = exports.getPacketEmissionStats = exports.recordProposalEmission = exports.canEmitProposal = exports.getUnacknowledgedAlerts = exports.acknowledgeAlert = exports.alertPromotionFailed = exports.alertPendingProposalsBacklog = exports.alertHighFallbackRate = exports.alertSilentSources = exports.alertStaleCountries = exports.sendAlert = exports.rollbackPrompt = exports.getActivePromptVersionId = exports.getActivePromptContent = exports.listPromptVersions = exports.getPromptVersion = exports.getActivePrompt = exports.activatePromptVersion = exports.createPromptVersion = exports.registerAlias = exports.getCanonicalActorId = exports.isSameActor = exports.generateActorIdFromParts = exports.generateActorId = exports.getSlackWebhookUrl = exports.getEvidenceMassNormalization = exports.updateConfig = exports.getConfigSync = exports.getConfig = exports.DEFAULT_CONFIG = exports.getTierWeight = exports.getActiveSources = exports.getSourcesByCountry = exports.getSourcesByTier = exports.getSourceDisplayName = exports.getSourceTier = exports.getSource = exports.SOURCE_TIER_DESCRIPTIONS = exports.SOURCE_REGISTRY = void 0;
// Source Registry
var source_registry_1 = require("./source-registry");
Object.defineProperty(exports, "SOURCE_REGISTRY", { enumerable: true, get: function () { return source_registry_1.SOURCE_REGISTRY; } });
Object.defineProperty(exports, "SOURCE_TIER_DESCRIPTIONS", { enumerable: true, get: function () { return source_registry_1.SOURCE_TIER_DESCRIPTIONS; } });
Object.defineProperty(exports, "getSource", { enumerable: true, get: function () { return source_registry_1.getSource; } });
Object.defineProperty(exports, "getSourceTier", { enumerable: true, get: function () { return source_registry_1.getSourceTier; } });
Object.defineProperty(exports, "getSourceDisplayName", { enumerable: true, get: function () { return source_registry_1.getSourceDisplayName; } });
Object.defineProperty(exports, "getSourcesByTier", { enumerable: true, get: function () { return source_registry_1.getSourcesByTier; } });
Object.defineProperty(exports, "getSourcesByCountry", { enumerable: true, get: function () { return source_registry_1.getSourcesByCountry; } });
Object.defineProperty(exports, "getActiveSources", { enumerable: true, get: function () { return source_registry_1.getActiveSources; } });
Object.defineProperty(exports, "getTierWeight", { enumerable: true, get: function () { return source_registry_1.getTierWeight; } });
// Config
var config_1 = require("./config");
Object.defineProperty(exports, "DEFAULT_CONFIG", { enumerable: true, get: function () { return config_1.DEFAULT_CONFIG; } });
Object.defineProperty(exports, "getConfig", { enumerable: true, get: function () { return config_1.getConfig; } });
Object.defineProperty(exports, "getConfigSync", { enumerable: true, get: function () { return config_1.getConfigSync; } });
Object.defineProperty(exports, "updateConfig", { enumerable: true, get: function () { return config_1.updateConfig; } });
Object.defineProperty(exports, "getEvidenceMassNormalization", { enumerable: true, get: function () { return config_1.getEvidenceMassNormalization; } });
Object.defineProperty(exports, "getSlackWebhookUrl", { enumerable: true, get: function () { return config_1.getSlackWebhookUrl; } });
// Actor Canonicalization
var actor_canonicalization_1 = require("./actor-canonicalization");
Object.defineProperty(exports, "generateActorId", { enumerable: true, get: function () { return actor_canonicalization_1.generateActorId; } });
Object.defineProperty(exports, "generateActorIdFromParts", { enumerable: true, get: function () { return actor_canonicalization_1.generateActorIdFromParts; } });
Object.defineProperty(exports, "isSameActor", { enumerable: true, get: function () { return actor_canonicalization_1.isSameActor; } });
Object.defineProperty(exports, "getCanonicalActorId", { enumerable: true, get: function () { return actor_canonicalization_1.getCanonicalActorId; } });
Object.defineProperty(exports, "registerAlias", { enumerable: true, get: function () { return actor_canonicalization_1.registerAlias; } });
// Prompt Versioning (FIX #5: includes promptContentHash)
var prompt_versioning_1 = require("./prompt-versioning");
Object.defineProperty(exports, "createPromptVersion", { enumerable: true, get: function () { return prompt_versioning_1.createPromptVersion; } });
Object.defineProperty(exports, "activatePromptVersion", { enumerable: true, get: function () { return prompt_versioning_1.activatePromptVersion; } });
Object.defineProperty(exports, "getActivePrompt", { enumerable: true, get: function () { return prompt_versioning_1.getActivePrompt; } });
Object.defineProperty(exports, "getPromptVersion", { enumerable: true, get: function () { return prompt_versioning_1.getPromptVersion; } });
Object.defineProperty(exports, "listPromptVersions", { enumerable: true, get: function () { return prompt_versioning_1.listPromptVersions; } });
Object.defineProperty(exports, "getActivePromptContent", { enumerable: true, get: function () { return prompt_versioning_1.getActivePromptContent; } });
Object.defineProperty(exports, "getActivePromptVersionId", { enumerable: true, get: function () { return prompt_versioning_1.getActivePromptVersionId; } });
Object.defineProperty(exports, "rollbackPrompt", { enumerable: true, get: function () { return prompt_versioning_1.rollbackPrompt; } });
// Alerting
var alerting_1 = require("./alerting");
Object.defineProperty(exports, "sendAlert", { enumerable: true, get: function () { return alerting_1.sendAlert; } });
Object.defineProperty(exports, "alertStaleCountries", { enumerable: true, get: function () { return alerting_1.alertStaleCountries; } });
Object.defineProperty(exports, "alertSilentSources", { enumerable: true, get: function () { return alerting_1.alertSilentSources; } });
Object.defineProperty(exports, "alertHighFallbackRate", { enumerable: true, get: function () { return alerting_1.alertHighFallbackRate; } });
Object.defineProperty(exports, "alertPendingProposalsBacklog", { enumerable: true, get: function () { return alerting_1.alertPendingProposalsBacklog; } });
Object.defineProperty(exports, "alertPromotionFailed", { enumerable: true, get: function () { return alerting_1.alertPromotionFailed; } });
Object.defineProperty(exports, "acknowledgeAlert", { enumerable: true, get: function () { return alerting_1.acknowledgeAlert; } });
Object.defineProperty(exports, "getUnacknowledgedAlerts", { enumerable: true, get: function () { return alerting_1.getUnacknowledgedAlerts; } });
// FIX #3: Anti-Thrash Guards
var anti_thrash_1 = require("./anti-thrash");
Object.defineProperty(exports, "canEmitProposal", { enumerable: true, get: function () { return anti_thrash_1.canEmitProposal; } });
Object.defineProperty(exports, "recordProposalEmission", { enumerable: true, get: function () { return anti_thrash_1.recordProposalEmission; } });
Object.defineProperty(exports, "getPacketEmissionStats", { enumerable: true, get: function () { return anti_thrash_1.getPacketEmissionStats; } });
Object.defineProperty(exports, "canTriggerSkipRetry", { enumerable: true, get: function () { return anti_thrash_1.canTriggerSkipRetry; } });
Object.defineProperty(exports, "recordSkipRetryTrigger", { enumerable: true, get: function () { return anti_thrash_1.recordSkipRetryTrigger; } });
Object.defineProperty(exports, "clearSkipRetryLock", { enumerable: true, get: function () { return anti_thrash_1.clearSkipRetryLock; } });
Object.defineProperty(exports, "detectBurst", { enumerable: true, get: function () { return anti_thrash_1.detectBurst; } });
Object.defineProperty(exports, "getBurstStats", { enumerable: true, get: function () { return anti_thrash_1.getBurstStats; } });
// FIX #4: Event Class Weighting
var event_class_weighting_1 = require("./event-class-weighting");
Object.defineProperty(exports, "EVENT_CLASS_MULTIPLIERS", { enumerable: true, get: function () { return event_class_weighting_1.EVENT_CLASS_MULTIPLIERS; } });
Object.defineProperty(exports, "getEffectiveTierWeight", { enumerable: true, get: function () { return event_class_weighting_1.getEffectiveTierWeight; } });
Object.defineProperty(exports, "getEffectiveTierWeightByTier", { enumerable: true, get: function () { return event_class_weighting_1.getEffectiveTierWeightByTier; } });
Object.defineProperty(exports, "detectEventClass", { enumerable: true, get: function () { return event_class_weighting_1.detectEventClass; } });
Object.defineProperty(exports, "computeEventAwareEvidenceMass", { enumerable: true, get: function () { return event_class_weighting_1.computeEventAwareEvidenceMass; } });
//# sourceMappingURL=index.js.map