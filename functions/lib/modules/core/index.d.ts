/**
 * CORE MODULE
 *
 * Shared infrastructure: config, registry, alerting, guards.
 *
 * @version 1.1.0
 */
export { SourceTier, SourceEntry, SOURCE_REGISTRY, SOURCE_TIER_DESCRIPTIONS, getSource, getSourceTier, getSourceDisplayName, getSourcesByTier, getSourcesByCountry, getActiveSources, getTierWeight } from './source-registry';
export { AltaiConfig, DEFAULT_CONFIG, getConfig, getConfigSync, updateConfig, getEvidenceMassNormalization, getSlackWebhookUrl } from './config';
export { ActorNameParts, generateActorId, generateActorIdFromParts, isSameActor, getCanonicalActorId, registerAlias } from './actor-canonicalization';
export { PromptType, PromptVersion, PromptMetadata, createPromptVersion, activatePromptVersion, getActivePrompt, getPromptVersion, listPromptVersions, getActivePromptContent, getActivePromptVersionId, rollbackPrompt } from './prompt-versioning';
export { AlertSeverity, AlertType, Alert, sendAlert, alertStaleCountries, alertSilentSources, alertHighFallbackRate, alertPendingProposalsBacklog, alertPromotionFailed, acknowledgeAlert, getUnacknowledgedAlerts } from './alerting';
export { ThrottleConfig, canEmitProposal, recordProposalEmission, getPacketEmissionStats, canTriggerSkipRetry, recordSkipRetryTrigger, clearSkipRetryLock, detectBurst, getBurstStats } from './anti-thrash';
export { EventClass, EVENT_CLASS_MULTIPLIERS, getEffectiveTierWeight, getEffectiveTierWeightByTier, detectEventClass, computeEventAwareEvidenceMass } from './event-class-weighting';
//# sourceMappingURL=index.d.ts.map