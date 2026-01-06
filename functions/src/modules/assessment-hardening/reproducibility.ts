/**
 * REPRODUCIBILITY BUNDLE BUILDER
 * 
 * Creates complete reproducibility bundles for assessments.
 * Given these inputs, the output can be explained.
 * 
 * @version 1.0.0
 */

import * as crypto from 'crypto';
import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import { ReproducibilityBundle } from './types-sources';

// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXT HASH
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Compute context fingerprint hash.
 * 
 * Formula: sha256(sorted(packetIds + articleIds + worldModelHash + promptVersion))
 * 
 * Use to detect "same context, different output" cases.
 */
export function computeContextHash(
  packetIds: string[],
  articleIds: string[],
  worldModelHash: string,
  promptVersion: string
): string {
  // Sort all inputs for determinism
  const sortedPackets = [...packetIds].sort();
  const sortedArticles = [...articleIds].sort();
  
  const content = JSON.stringify({
    packets: sortedPackets,
    articles: sortedArticles,
    worldModel: worldModelHash,
    prompt: promptVersion
  });
  
  return crypto.createHash('sha256').update(content).digest('hex');
}

// ═══════════════════════════════════════════════════════════════════════════════
// VERSION HASHING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Compute hash of world model for version tracking.
 */
export async function computeWorldModelHash(country: string): Promise<string> {
  try {
    const db = getDb();
    
    // Get world model components
    const actorsRef = db.ref(`world_model/actors/${country}`);
    const actorsSnap = await actorsRef.once('value');
    
    const institutionsRef = db.ref(`world_model/institutions/${country}`);
    const institutionsSnap = await institutionsRef.once('value');
    
    // Combine and hash
    const combined = JSON.stringify({
      actors: actorsSnap.val() || {},
      institutions: institutionsSnap.val() || {}
    });
    
    return crypto.createHash('sha256').update(combined).digest('hex').substring(0, 16);
    
  } catch (error: any) {
    logger.error(`[Reproducibility] Failed to compute world model hash: ${error.message}`);
    return 'unknown';
  }
}

/**
 * Get data version from metadata.
 */
async function getDataVersion(path: string): Promise<string> {
  try {
    const db = getDb();
    const metaRef = db.ref(`${path}/_meta/version`);
    const snap = await metaRef.once('value');
    
    if (snap.exists()) {
      return snap.val();
    }
    
    return 'unknown';
    
  } catch {
    return 'unknown';
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// BUNDLE BUILDER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Build a complete reproducibility bundle.
 */
export async function buildReproducibilityBundle(params: {
  country: string;
  osintPacketIds: string[];
  articleIds?: string[];
  proposalIds?: string[];
  model: string;
  promptVersion: string;
  temperature: number;
  maxTokens?: number;
  startTime: Date;
  endTime?: Date;
  additionalParams?: Record<string, any>;
}): Promise<ReproducibilityBundle> {
  
  const worldModelHash = await computeWorldModelHash(params.country);
  const actorDataVersion = await getDataVersion(`data/actors/${params.country}`);
  const indicatorDataVersion = await getDataVersion(`data/indicators/${params.country}`);
  
  const endTime = params.endTime || new Date();
  const durationMs = endTime.getTime() - params.startTime.getTime();
  
  // Compute context fingerprint for "same context, different output" detection
  const contextHash = computeContextHash(
    params.osintPacketIds,
    params.articleIds || [],
    worldModelHash,
    params.promptVersion
  );
  
  return {
    assessmentInputs: {
      osintPacketIds: params.osintPacketIds,
      articleIds: params.articleIds || [],
      contextCutoffTime: params.startTime.toISOString(),
      worldModelVersionHash: worldModelHash,
      proposalIdsReferenced: params.proposalIds || [],
      actorDataVersion,
      indicatorDataVersion
    },
    modelConfig: {
      model: params.model,
      promptVersion: params.promptVersion,
      temperature: params.temperature,
      maxTokens: params.maxTokens,
      additionalParams: params.additionalParams
    },
    timing: {
      startedAt: params.startTime.toISOString(),
      completedAt: endTime.toISOString(),
      durationMs
    },
    contextHash
  };
}

/**
 * Validate a reproducibility bundle is complete.
 */
export function validateBundle(bundle: ReproducibilityBundle): {
  valid: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  
  if (!bundle.assessmentInputs.contextCutoffTime) {
    missing.push('contextCutoffTime');
  }
  if (!bundle.assessmentInputs.worldModelVersionHash) {
    missing.push('worldModelVersionHash');
  }
  if (!bundle.modelConfig.model) {
    missing.push('model');
  }
  if (!bundle.modelConfig.promptVersion) {
    missing.push('promptVersion');
  }
  if (bundle.modelConfig.temperature === undefined) {
    missing.push('temperature');
  }
  if (!bundle.timing.startedAt) {
    missing.push('startedAt');
  }
  
  return {
    valid: missing.length === 0,
    missing
  };
}

/**
 * Format bundle for logging.
 */
export function formatBundleForLog(bundle: ReproducibilityBundle): string {
  return [
    `Model: ${bundle.modelConfig.model} (${bundle.modelConfig.promptVersion})`,
    `Temp: ${bundle.modelConfig.temperature}`,
    `Inputs: ${bundle.assessmentInputs.osintPacketIds.length} packets, ${bundle.assessmentInputs.articleIds.length} articles`,
    `World Model: ${bundle.assessmentInputs.worldModelVersionHash}`,
    `Duration: ${bundle.timing.durationMs}ms`
  ].join(' | ');
}
