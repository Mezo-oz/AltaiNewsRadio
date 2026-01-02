/**
 * Artifact storage and logging utilities
 * @module narrative/multi-provider-retrieval/storage
 */

import type { ArtifactEnvelopeType, RetrievalTask, MarketContext, ProviderResult } from './types';
import { getDb } from '../../utils';
import { stripUndefinedDeep } from '../rtdb-utils';
import { getArtifactKey } from '../artifact-schemas';

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT STORAGE
// ═══════════════════════════════════════════════════════════════════════════════

export async function storeArtifact(artifact: ArtifactEnvelopeType, context: MarketContext): Promise<void> {
  const db = getDb();
  const date = new Date().toISOString().split('T')[0];
  const path = artifact.scope === 'global'
    ? getArtifactKey(artifact.artifactType, 'global', undefined, undefined, 'daily', date)
    : artifact.scope === 'region'
    ? getArtifactKey(artifact.artifactType, 'region', context.region)
    : getArtifactKey(artifact.artifactType, 'market', context.region, context.marketId);
  
  // CRITICAL: Strip undefined values before RTDB write
  await db.ref(path).set(stripUndefinedDeep(artifact));
}

// ═══════════════════════════════════════════════════════════════════════════════
// CACHE RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════

export async function getCachedArtifact(task: RetrievalTask, context: MarketContext): Promise<ArtifactEnvelopeType | null> {
  const db = getDb();
  const date = new Date().toISOString().split('T')[0];
  const path = task.scope === 'global'
    ? getArtifactKey(task.artifactType, 'global', undefined, undefined, 'daily', date)
    : task.scope === 'region'
    ? getArtifactKey(task.artifactType, 'region', context.region)
    : getArtifactKey(task.artifactType, 'market', context.region, context.marketId);
  
  const snapshot = await db.ref(path).once('value');
  if (!snapshot.exists()) return null;
  
  const artifact = snapshot.val() as ArtifactEnvelopeType;
  if (task.ttlDays !== null) {
    const daysDiff = (Date.now() - new Date(artifact.asOf).getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff > task.ttlDays) return null;
  }
  return artifact;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER ATTEMPT LOGGING
// ═══════════════════════════════════════════════════════════════════════════════

export async function logProviderAttempt(context: MarketContext, task: RetrievalTask, providerName: string, result: ProviderResult): Promise<void> {
  const db = getDb();
  const runId = `attempt_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  
  const logEntry: Record<string, unknown> = {
    runId,
    timestamp: new Date().toISOString(),
    marketId: context.marketId,
    region: context.region,
    artifactType: task.artifactType,
    provider: providerName,
    success: result.success,
    durationMs: result.durationMs
  };
  if (result.error) logEntry.error = result.error;
  
  await db.ref(`narratives/retrieval_logs/${context.region}/${context.marketId}/${runId}`).set(stripUndefinedDeep(logEntry));
}
