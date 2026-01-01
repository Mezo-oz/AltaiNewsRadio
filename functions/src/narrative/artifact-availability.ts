/**
 * ARTIFACT AVAILABILITY V2 — TTL and Global Bucket Support
 * 
 * Checks artifact availability with:
 * - TTL-based freshness checking
 * - Global bucket support (daily/weekly/monthly)
 * - MissingArtifact record generation with whyItMatters
 * 
 * @version 2.0
 */

import { logger } from 'firebase-functions';
import { getDb } from '../utils';
import { 
  ArtifactEnvelopeType, 
  MissingArtifactType,
  KnowledgeStateType,
  isArtifactStaleV2,
  getArtifactKey,
  ArtifactScopeType 
} from './artifact-schemas';
import { 
  RetrievalTask, 
  MarketContext,
  getBlueprintV2 
} from './information-blueprints';
import { NarrativeEventClass } from './event-classifier';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface ArtifactAvailabilityResultV2 {
  artifactType: string;
  scope: ArtifactScopeType;
  status: KnowledgeStateType;
  artifact?: ArtifactEnvelopeType;
  missing?: MissingArtifactType;
  
  // Details
  retrievedAt?: string;
  asOf?: string;
  ttlDays: number | null;
  daysOld?: number;
  requiresRetrieval: boolean;
}

export interface AvailabilityCheckResultV2 {
  marketContext: MarketContext;
  eventClass: NarrativeEventClass;
  
  // Results by status
  available: ArtifactAvailabilityResultV2[];
  stale: ArtifactAvailabilityResultV2[];
  missing: ArtifactAvailabilityResultV2[];
  
  // Summary
  summary: {
    total: number;
    available: number;
    stale: number;
    missing: number;
    requiresRetrieval: number;
  };
  
  // Quick access
  artifacts: Record<string, ArtifactEnvelopeType>;
  missingArtifacts: MissingArtifactType[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// CORE AVAILABILITY CHECK
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check availability of a single artifact
 */
export async function checkArtifactAvailabilityV2(
  task: RetrievalTask,
  context: MarketContext
): Promise<ArtifactAvailabilityResultV2> {
  const db = getDb();
  
  // Determine path based on scope
  let artifact: ArtifactEnvelopeType | null = null;
  
  if (task.scope === 'global') {
    // Check global buckets (daily first, then weekly, then monthly)
    artifact = await checkGlobalBuckets(task.artifactType, ['daily', 'weekly', 'monthly']);
  } else if (task.scope === 'region') {
    const path = getArtifactKey(task.artifactType, 'region', context.region);
    const snapshot = await db.ref(path).once('value');
    if (snapshot.exists()) {
      artifact = snapshot.val();
    }
  } else {
    const path = getArtifactKey(task.artifactType, 'market', context.region, context.marketId);
    const snapshot = await db.ref(path).once('value');
    if (snapshot.exists()) {
      artifact = snapshot.val();
    }
  }
  
  // Not found
  if (!artifact) {
    return {
      artifactType: task.artifactType,
      scope: task.scope,
      status: 'MISSING',
      ttlDays: task.ttlDays,
      requiresRetrieval: true,
      missing: {
        artifactType: task.artifactType,
        scope: task.scope,
        region: context.region,
        marketId: context.marketId,
        status: 'MISSING',
        required: task.required,
        reason: 'Not found in database',
        whyItMatters: task.whyItMatters
      }
    };
  }
  
  // Check freshness
  const asOf = artifact.asOf;
  const daysOld = calculateDaysOld(asOf);
  const isStale = task.ttlDays !== null && daysOld > task.ttlDays;
  
  if (isStale) {
    return {
      artifactType: task.artifactType,
      scope: task.scope,
      status: 'STALE',
      artifact,
      ttlDays: task.ttlDays,
      retrievedAt: artifact.retrievedAt,
      asOf: artifact.asOf,
      daysOld,
      requiresRetrieval: true,
      missing: {
        artifactType: task.artifactType,
        scope: task.scope,
        region: context.region,
        marketId: context.marketId,
        status: 'STALE',
        required: task.required,
        reason: `Data is ${Math.round(daysOld)} days old (TTL: ${task.ttlDays} days)`,
        whyItMatters: task.whyItMatters,
        staleData: artifact
      }
    };
  }
  
  // Available and fresh
  return {
    artifactType: task.artifactType,
    scope: task.scope,
    status: 'AVAILABLE',
    artifact,
    ttlDays: task.ttlDays,
    retrievedAt: artifact.retrievedAt,
    asOf: artifact.asOf,
    daysOld,
    requiresRetrieval: false
  };
}

/**
 * Check all artifacts for an event class
 */
export async function checkAllArtifactsV2(
  context: MarketContext
): Promise<AvailabilityCheckResultV2> {
  const blueprint = getBlueprintV2(context.eventClass);
  
  const available: ArtifactAvailabilityResultV2[] = [];
  const stale: ArtifactAvailabilityResultV2[] = [];
  const missing: ArtifactAvailabilityResultV2[] = [];
  
  const artifacts: Record<string, ArtifactEnvelopeType> = {};
  const missingArtifacts: MissingArtifactType[] = [];
  
  for (const task of blueprint.retrievalTasks) {
    const result = await checkArtifactAvailabilityV2(task, context);
    
    switch (result.status) {
      case 'AVAILABLE':
        available.push(result);
        if (result.artifact) {
          artifacts[task.artifactType] = result.artifact;
        }
        break;
      case 'STALE':
        stale.push(result);
        if (result.artifact) {
          artifacts[task.artifactType] = result.artifact; // Include stale data
        }
        if (result.missing) {
          missingArtifacts.push(result.missing);
        }
        break;
      case 'MISSING':
      case 'UNRETRIEVABLE':
        missing.push(result);
        if (result.missing) {
          missingArtifacts.push(result.missing);
        }
        break;
    }
  }
  
  const requiresRetrieval = [...stale, ...missing].filter(r => r.requiresRetrieval).length;
  
  return {
    marketContext: context,
    eventClass: context.eventClass,
    available,
    stale,
    missing,
    summary: {
      total: blueprint.retrievalTasks.length,
      available: available.length,
      stale: stale.length,
      missing: missing.length,
      requiresRetrieval
    },
    artifacts,
    missingArtifacts
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// GLOBAL BUCKET HANDLING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check global buckets for freshest artifact
 */
export async function checkGlobalBuckets(
  artifactType: string,
  buckets: ('daily' | 'weekly' | 'monthly')[]
): Promise<ArtifactEnvelopeType | null> {
  const db = getDb();
  
  for (const bucket of buckets) {
    // Get most recent entry in bucket
    const bucketPath = `narratives/artifacts/global/${artifactType}/${bucket}`;
    const snapshot = await db.ref(bucketPath)
      .orderByKey()
      .limitToLast(1)
      .once('value');
    
    if (snapshot.exists()) {
      const entries = snapshot.val();
      const keys = Object.keys(entries);
      if (keys.length > 0) {
        return entries[keys[0]];
      }
    }
  }
  
  // Also check legacy path without bucket
  const legacyPath = `narratives/artifacts/global/${artifactType}`;
  const legacySnapshot = await db.ref(legacyPath).once('value');
  if (legacySnapshot.exists()) {
    const val = legacySnapshot.val();
    // Check if it's an artifact (has artifactType) vs a bucket container
    if (val.artifactType) {
      return val;
    }
  }
  
  return null;
}

/**
 * Get artifact from specific bucket and date
 */
export async function getGlobalArtifact(
  artifactType: string,
  bucket: 'daily' | 'weekly' | 'monthly',
  date: string
): Promise<ArtifactEnvelopeType | null> {
  const db = getDb();
  const path = getArtifactKey(artifactType, 'global', undefined, undefined, bucket, date);
  
  const snapshot = await db.ref(path).once('value');
  return snapshot.exists() ? snapshot.val() : null;
}

/**
 * Get latest global artifact
 */
export async function getLatestGlobalArtifact(
  artifactType: string
): Promise<ArtifactEnvelopeType | null> {
  return checkGlobalBuckets(artifactType, ['daily', 'weekly', 'monthly']);
}

/**
 * Get global artifact history (for trends)
 */
export async function getGlobalArtifactHistory(
  artifactType: string,
  bucket: 'daily' | 'weekly' | 'monthly',
  limit: number = 30
): Promise<ArtifactEnvelopeType[]> {
  const db = getDb();
  const bucketPath = `narratives/artifacts/global/${artifactType}/${bucket}`;
  
  const snapshot = await db.ref(bucketPath)
    .orderByKey()
    .limitToLast(limit)
    .once('value');
  
  if (!snapshot.exists()) {
    return [];
  }
  
  const entries = snapshot.val();
  return Object.values(entries) as ArtifactEnvelopeType[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calculate days since asOf date
 */
function calculateDaysOld(asOf: string): number {
  const asOfDate = new Date(asOf);
  const now = new Date();
  return (now.getTime() - asOfDate.getTime()) / (1000 * 60 * 60 * 24);
}

/**
 * Format missing artifacts for narrative missingData field
 */
export function formatMissingDataForNarrative(
  missingArtifacts: MissingArtifactType[]
): string[] {
  return missingArtifacts.map(m => {
    if (m.status === 'STALE') {
      return `${m.artifactType}: ${m.reason} — ${m.whyItMatters}`;
    }
    return `${m.artifactType}: Not available — ${m.whyItMatters}`;
  });
}

/**
 * Get all market artifacts (fresh + stale)
 */
export async function getMarketArtifactsV2(
  region: string,
  marketId: string
): Promise<Record<string, ArtifactEnvelopeType>> {
  const db = getDb();
  const path = `narratives/artifacts/${region}/${marketId}`;
  
  const snapshot = await db.ref(path).once('value');
  if (!snapshot.exists()) {
    return {};
  }
  
  return snapshot.val();
}

/**
 * Clear market artifacts (for testing)
 */
export async function clearMarketArtifactsV2(
  region: string,
  marketId: string
): Promise<void> {
  const db = getDb();
  const path = `narratives/artifacts/${region}/${marketId}`;
  await db.ref(path).remove();
}

// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

/** @deprecated Use checkAllArtifactsV2 instead */
export const checkAllArtifacts = checkAllArtifactsV2;

/** @deprecated Use getMarketArtifactsV2 instead */
export const getMarketArtifacts = getMarketArtifactsV2;

/** @deprecated Use AvailabilityCheckResultV2 instead */
export type AvailabilityCheckResult = AvailabilityCheckResultV2;

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (all items exported inline above)
// ═══════════════════════════════════════════════════════════════════════════════
