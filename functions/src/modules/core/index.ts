/**
 * CORE MODULE
 * 
 * Shared infrastructure: config, registry, alerting, guards.
 * 
 * @version 1.1.0
 */

// Source Registry
export {
  SourceTier,
  SourceEntry,
  SOURCE_REGISTRY,
  SOURCE_TIER_DESCRIPTIONS,
  getSource,
  getSourceTier,
  getSourceDisplayName,
  getSourcesByTier,
  getSourcesByCountry,
  getActiveSources,
  getTierWeight
} from './source-registry';

// Config
export {
  AltaiConfig,
  DEFAULT_CONFIG,
  getConfig,
  getConfigSync,
  updateConfig,
  getEvidenceMassNormalization,
  getSlackWebhookUrl
} from './config';

// Actor Canonicalization
export {
  ActorNameParts,
  generateActorId,
  generateActorIdFromParts,
  isSameActor,
  getCanonicalActorId,
  registerAlias
} from './actor-canonicalization';

// Prompt Versioning (FIX #5: includes promptContentHash)
export {
  PromptType,
  PromptVersion,
  PromptMetadata,
  createPromptVersion,
  activatePromptVersion,
  getActivePrompt,
  getPromptVersion,
  listPromptVersions,
  getActivePromptContent,
  getActivePromptVersionId,
  rollbackPrompt
} from './prompt-versioning';

// Alerting
export {
  AlertSeverity,
  AlertType,
  Alert,
  sendAlert,
  alertStaleCountries,
  alertSilentSources,
  alertHighFallbackRate,
  alertPendingProposalsBacklog,
  alertPromotionFailed,
  acknowledgeAlert,
  getUnacknowledgedAlerts
} from './alerting';

// FIX #3: Anti-Thrash Guards
export {
  ThrottleConfig,
  canEmitProposal,
  recordProposalEmission,
  getPacketEmissionStats,
  canTriggerSkipRetry,
  recordSkipRetryTrigger,
  clearSkipRetryLock,
  detectBurst,
  getBurstStats
} from './anti-thrash';

// FIX #4: Event Class Weighting
export {
  EventClass,
  EVENT_CLASS_MULTIPLIERS,
  getEffectiveTierWeight,
  getEffectiveTierWeightByTier,
  detectEventClass,
  computeEventAwareEvidenceMass
} from './event-class-weighting';
