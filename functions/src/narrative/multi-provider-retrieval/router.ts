/**
 * Provider routing logic
 * @module narrative/multi-provider-retrieval/router
 */

import { logger } from 'firebase-functions';
import type { RetrievalProvider, RouterResult, BatchRouterResult, RetrievalTask, MarketContext, MissingArtifactType, GlobalFullSetArtifactTypeEnum } from './types';
import { PROVIDER_MAP, VALYU_FORBIDDEN_ARTIFACTS } from './config';
import { validateArtifactV2 } from '../artifact-schemas';
import { getBlueprintV2 } from '../information-blueprints';
import { storeArtifact, getCachedArtifact, logProviderAttempt } from './storage';
import {
  DirectDataProvider,
  GovernmentFeedProvider,
  ISWProvider,
  HumanitarianProvider,
  ExaProvider,
  NewsProvider,
  ValyuProvider,
  LLMFallbackProvider
} from './providers';

// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER REGISTRY (8 CLASSES - NO BING)
// ═══════════════════════════════════════════════════════════════════════════════

export const PROVIDERS: Record<string, RetrievalProvider> = {
  DirectDataProvider: new DirectDataProvider(),
  GovernmentFeedProvider: new GovernmentFeedProvider(),
  ISWProvider: new ISWProvider(),
  HumanitarianProvider: new HumanitarianProvider(),
  ExaProvider: new ExaProvider(),
  NewsProvider: new NewsProvider(),
  ValyuProvider: new ValyuProvider(),
  LLMFallbackProvider: new LLMFallbackProvider()
};

// ═══════════════════════════════════════════════════════════════════════════════
// SINGLE TASK ROUTER
// ═══════════════════════════════════════════════════════════════════════════════

export async function routeToProvider(task: RetrievalTask, context: MarketContext): Promise<RouterResult> {
  const startTime = Date.now();
  const artifactType = task.artifactType as GlobalFullSetArtifactTypeEnum;
  const providerChain = PROVIDER_MAP[artifactType];
  
  if (!providerChain?.length) {
    return {
      success: false,
      missing: createMissingArtifact(task, context, 'No providers configured'),
      providersAttempted: [],
      errors: [`No providers for ${artifactType}`],
      durationMs: Date.now() - startTime
    };
  }
  
  const providersAttempted: string[] = [];
  const errors: string[] = [];
  let tierASucceeded = false;
  
  for (const { providerName, required } of providerChain) {
    const provider = PROVIDERS[providerName];
    if (!provider) { errors.push(`${providerName} not found`); continue; }
    
    // HARD ASSERTION: Valyu forbidden list
    if (providerName === 'ValyuProvider' && VALYU_FORBIDDEN_ARTIFACTS.includes(artifactType)) {
      const errorMsg = `CRITICAL: Valyu forbidden for artifact ${artifactType}. This is a configuration error.`;
      logger.error('[Router]', errorMsg);
      throw new Error(errorMsg);
    }
    
    // HARD ASSERTION: LLM fallback only for general_context
    if (providerName === 'LLMFallbackProvider' && artifactType !== 'general_context') {
      const errorMsg = `CRITICAL: LLM fallback only permitted for general_context, not ${artifactType}. This is a configuration error.`;
      logger.error('[Router]', errorMsg);
      throw new Error(errorMsg);
    }
    
    // RULE: If Tier A succeeded, skip Tier B/C
    if (tierASucceeded && provider.tier !== 'A') continue;
    
    if (!provider.isAvailable()) { errors.push(`${providerName}: unavailable`); continue; }
    
    providersAttempted.push(providerName);
    const result = await provider.retrieve(task, context);
    await logProviderAttempt(context, task, providerName, result);
    
    if (result.success && result.artifact) {
      const validation = validateArtifactV2(artifactType, result.artifact);
      if (!validation.valid) { errors.push(`${providerName}: validation failed`); continue; }
      
      if (provider.tier === 'A') tierASucceeded = true;
      
      return { success: true, artifact: result.artifact, providersAttempted, providerUsed: providerName, errors, durationMs: Date.now() - startTime };
    }
    
    errors.push(`${providerName}: ${result.error}`);
    if (required) break;
  }
  
  return {
    success: false,
    missing: createMissingArtifact(task, context, errors.join('; ')),
    providersAttempted,
    errors,
    durationMs: Date.now() - startTime
  };
}

function createMissingArtifact(task: RetrievalTask, context: MarketContext, reason: string): MissingArtifactType {
  const missing: Record<string, unknown> = {
    artifactType: task.artifactType,
    scope: task.scope,
    status: 'UNRETRIEVABLE',
    required: task.required,
    reason,
    whyItMatters: task.whyItMatters,
    lastAttemptedAt: new Date().toISOString()
  };
  
  if (task.scope !== 'global') {
    missing.region = context.region;
    if (task.scope === 'market') missing.marketId = context.marketId;
  }
  
  return missing as MissingArtifactType;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BATCH RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════

export async function executeAllTasksWithRouting(
  context: MarketContext,
  options: { skipCached?: boolean; requiredOnly?: boolean } = {}
): Promise<BatchRouterResult> {
  const { skipCached = true, requiredOnly = false } = options;
  const startTime = Date.now();
  const blueprint = getBlueprintV2(context.eventClass);
  
  let tasks = blueprint.retrievalTasks;
  if (requiredOnly) tasks = tasks.filter(t => t.required);
  
  const results: RouterResult[] = [];
  const artifacts: Record<string, any> = {};
  const missingArtifacts: MissingArtifactType[] = [];
  const providersUsed = new Set<string>();
  const providerCounts: Record<string, number> = {};
  
  for (const task of tasks) {
    if (skipCached) {
      const cached = await getCachedArtifact(task, context);
      if (cached) {
        artifacts[task.artifactType] = cached;
        results.push({ success: true, artifact: cached, providersAttempted: [], providerUsed: 'cache', errors: [], durationMs: 0 });
        providerCounts['cache'] = (providerCounts['cache'] || 0) + 1;
        continue;
      }
    }
    
    const result = await routeToProvider(task, context);
    results.push(result);
    
    if (result.success && result.artifact) {
      artifacts[task.artifactType] = result.artifact;
      if (result.providerUsed) {
        providersUsed.add(result.providerUsed);
        providerCounts[result.providerUsed] = (providerCounts[result.providerUsed] || 0) + 1;
      }
      await storeArtifact(result.artifact, context);
    } else if (result.missing) {
      missingArtifacts.push(result.missing);
    }
    
    await new Promise(r => setTimeout(r, 300));
  }
  
  return {
    marketContext: context,
    results,
    artifacts,
    missingArtifacts,
    summary: {
      total: tasks.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      providersUsed: Array.from(providersUsed),
      providerCounts
    },
    durationMs: Date.now() - startTime
  };
}
