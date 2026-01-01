/**
 * NARRATIVE PIPELINE ORCHESTRATOR
 * 
 * Main entry point for generating contextual narratives.
 * 
 * Pipeline Steps:
 * 1. Classify market → NarrativeEventClass
 * 2. Load blueprint for event class
 * 3. Check artifact availability
 * 4. Retrieve missing/stale artifacts
 * 5. Run critic gap-check
 * 6. Generate narrative
 * 7. Validate output (forbidden language)
 * 8. Write to RTDB
 * 
 * @version 1.0
 */

import { logger } from 'firebase-functions';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { getDb } from '../utils';
import { stripUndefinedDeep, buildAuditRecord } from './rtdb-utils';

// Event Classification
import { 
  classifyMarketEvent, 
  mapEpistemicToNarrativeClass,
  NarrativeEventClass,
  ClassificationResult 
} from './event-classifier';

// Blueprints
import { 
  getBlueprint, 
  InformationBlueprint,
  MarketContext
} from './information-blueprints';

// Artifact Management
import { 
  checkAllArtifacts, 
  getMarketArtifacts,
  AvailabilityCheckResult 
} from './artifact-availability';

import { 
  retrieveArtifacts,
  storeArtifact,
  BatchRetrievalResult 
} from './artifact-retriever';

import { BaseArtifactType, MissingArtifactType } from './artifact-schemas';

// Critic
import { 
  runFullGapCheck,
  GapCheckResult 
} from './critic-gap-check';

// Narrator
import { 
  generateContextualNarrative,
  ContextualNarrative,
  NarratorInput,
  NarratorResult 
} from './contextual-narrator';

// Validation
import { 
  validateNarrative, 
  sanitizeText,
  logValidationResult,
  ValidationResult 
} from './forbidden-language-validator';

const geminiApiKey = defineSecret('GEMINI_API_KEY');

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface PipelineInput {
  marketId: string;
  region: string;
  marketQuestion: string;
  
  // Locked assessment from upstream (DO NOT MODIFY)
  lockedAssessment: {
    probability: number;
    direction: 'YES' | 'NO';
    confidence: 'high' | 'medium' | 'low';
  };
  
  // Indicators from upstream
  observedIndicators: string[];
  notObservedIndicators: string[];
  
  // Optional: Override event class
  eventClassOverride?: NarrativeEventClass;
  
  // Optional: Skip retrieval (use only cached artifacts)
  skipRetrieval?: boolean;
  
  // Optional: Force regeneration even if narrative exists
  forceRegenerate?: boolean;
}

export interface PipelineResult {
  success: boolean;
  marketId: string;
  region: string;
  
  // Classification
  eventClass: NarrativeEventClass;
  classificationConfidence: string;
  
  // Pipeline stages
  stages: {
    classification: { success: boolean; durationMs: number };
    availability: { success: boolean; durationMs: number; available: number; missing: number };
    retrieval: { success: boolean; durationMs: number; retrieved: number; failed: number };
    gapCheck: { success: boolean; durationMs: number; gaps: number; contradictions: number };
    narrator: { success: boolean; durationMs: number };
    validation: { success: boolean; durationMs: number; violations: number };
  };
  
  // Final narrative (if successful)
  narrative?: ContextualNarrative;
  
  // Gap check results
  gapCheck?: GapCheckResult;
  
  // Validation results
  validation?: ValidationResult;
  
  // Error (if failed)
  error?: string;
  
  // Timing
  totalDurationMs: number;
  generatedAt: string;
}

export interface AuditRecord {
  marketId: string;
  region: string;
  runId: string;
  timestamp: string;
  success: boolean;
  stages: PipelineResult['stages'];
  eventClass: NarrativeEventClass;
  artifactsUsed: string[];
  gapsIdentified: string[];
  
  // Validation
  validationIssues: number;
  
  /**
   * Forbidden language violations detected in narrative output.
   * Separate from missingData (which is artifacts only).
   * Contains the actual violation matches for debugging.
   */
  narrativeViolations?: string[];
  
  error?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RTDB PATHS
// ═══════════════════════════════════════════════════════════════════════════════

const PATHS = {
  context: (region: string, marketId: string) => 
    `narratives/context/${region}/${marketId}`,
  audit: (region: string, marketId: string, runId: string) => 
    `narratives/audit/${region}/${marketId}/${runId}`,
  artifacts: (region: string, marketId: string) => 
    `narratives/artifacts/${region}/${marketId}`,
  /**
   * Global artifacts with time bucket for trend analysis
   * Buckets: daily, weekly, monthly
   * Example: /narratives/artifacts/global/oil_prices/daily/2026-01-01
   */
  globalArtifacts: (artifactType: string, bucket?: string, date?: string) => {
    if (bucket && date) {
      return `narratives/artifacts/global/${artifactType}/${bucket}/${date}`;
    }
    return `narratives/artifacts/global/${artifactType}`;
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PIPELINE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Run the full narrative generation pipeline
 */
export async function generateNarrativePipeline(
  input: PipelineInput
): Promise<PipelineResult> {
  const startTime = Date.now();
  const runId = `run_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const db = getDb();
  
  const result: PipelineResult = {
    success: false,
    marketId: input.marketId,
    region: input.region,
    eventClass: 'GENERAL_GEOPOLITICS',
    classificationConfidence: 'LOW',
    stages: {
      classification: { success: false, durationMs: 0 },
      availability: { success: false, durationMs: 0, available: 0, missing: 0 },
      retrieval: { success: false, durationMs: 0, retrieved: 0, failed: 0 },
      gapCheck: { success: false, durationMs: 0, gaps: 0, contradictions: 0 },
      narrator: { success: false, durationMs: 0 },
      validation: { success: false, durationMs: 0, violations: 0 }
    },
    totalDurationMs: 0,
    generatedAt: new Date().toISOString()
  };
  
  try {
    logger.info(`[NarrativePipeline] Starting pipeline for ${input.region}/${input.marketId}`);
    
    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 1: CLASSIFICATION
    // ─────────────────────────────────────────────────────────────────────────
    
    let stageStart = Date.now();
    
    let classification: ClassificationResult;
    if (input.eventClassOverride) {
      classification = {
        eventClass: input.eventClassOverride,
        confidence: 'HIGH',
        matchedPatterns: [],
        matchedKeywords: ['override']
      };
    } else {
      classification = classifyMarketEvent(input.marketQuestion);
    }
    
    result.eventClass = classification.eventClass;
    result.classificationConfidence = classification.confidence;
    result.stages.classification = {
      success: true,
      durationMs: Date.now() - stageStart
    };
    
    logger.info(`[NarrativePipeline] Classified as ${classification.eventClass} (${classification.confidence})`);
    
    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 2: CHECK ARTIFACT AVAILABILITY
    // ─────────────────────────────────────────────────────────────────────────
    
    stageStart = Date.now();
    
    const blueprint = getBlueprint(classification.eventClass);
    
    // Create full context with eventClass
    const fullContext: MarketContext = {
      marketId: input.marketId,
      marketQuestion: input.marketQuestion,
      region: input.region,
      eventClass: classification.eventClass
    };
    
    const availability = await checkAllArtifacts(fullContext);
    
    result.stages.availability = {
      success: true,
      durationMs: Date.now() - stageStart,
      available: availability.summary.available,
      missing: availability.summary.missing + availability.summary.stale
    };
    
    logger.info(`[NarrativePipeline] Availability: ${availability.summary.available} available, ${availability.summary.missing} missing, ${availability.summary.stale} stale`);
    
    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 3: RETRIEVE MISSING ARTIFACTS
    // ─────────────────────────────────────────────────────────────────────────
    
    stageStart = Date.now();
    
    let retrievalResult: BatchRetrievalResult | null = null;
    
    if (!input.skipRetrieval && availability.summary.requiresRetrieval > 0) {
      // Retrieve using new API
      retrievalResult = await retrieveArtifacts(fullContext, { skipCached: true });
      
      result.stages.retrieval = {
        success: true,
        durationMs: Date.now() - stageStart,
        retrieved: retrievalResult.summary.successful,
        failed: retrievalResult.summary.failed
      };
      
      logger.info(`[NarrativePipeline] Retrieved ${retrievalResult.summary.successful} artifacts`);
    } else {
      result.stages.retrieval = { 
        success: true, 
        durationMs: Date.now() - stageStart, 
        retrieved: 0, 
        failed: 0 
      };
      logger.info('[NarrativePipeline] Skipping retrieval (disabled or no missing artifacts)');
    }
    
    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 4: RUN CRITIC GAP-CHECK
    // ─────────────────────────────────────────────────────────────────────────
    
    stageStart = Date.now();
    
    // Reload artifacts after retrieval
    const currentArtifacts = await getMarketArtifacts(input.region, input.marketId);
    
    // Re-check availability
    const updatedAvailability = await checkAllArtifacts(fullContext);
    
    const gapCheck = await runFullGapCheck(
      input.marketId,
      classification.eventClass,
      updatedAvailability,
      currentArtifacts,
      input.observedIndicators
    );
    
    result.gapCheck = gapCheck;
    result.stages.gapCheck = {
      success: true,
      durationMs: Date.now() - stageStart,
      gaps: gapCheck.missingArtifacts.length + gapCheck.staleArtifacts.length,
      contradictions: gapCheck.contradictions.length
    };
    
    logger.info(`[NarrativePipeline] Gap check: ${gapCheck.overallCoverage} coverage, ${gapCheck.contradictions.length} contradictions`);
    
    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 5: GENERATE NARRATIVE
    // ─────────────────────────────────────────────────────────────────────────
    
    stageStart = Date.now();
    
    // Build missing artifacts list for narrator
    const missingArtifacts: MissingArtifactType[] = [
      ...gapCheck.missingArtifacts.map(g => ({
        artifactType: g.artifactType,
        status: 'MISSING' as const,
        required: g.required,
        reason: g.reason
      })),
      ...gapCheck.staleArtifacts.map(g => ({
        artifactType: g.artifactType,
        status: 'STALE' as const,
        required: g.required,
        reason: g.reason
      }))
    ];
    
    const narratorInput: NarratorInput = {
      marketId: input.marketId,
      marketQuestion: input.marketQuestion,
      region: input.region,
      eventClass: classification.eventClass,
      lockedProbability: input.lockedAssessment.probability,
      dominantOutcome: input.lockedAssessment.direction,
      confidence: input.lockedAssessment.confidence,
      indicators: {
        observed: input.observedIndicators,
        notObserved: input.notObservedIndicators
      },
      availableArtifacts: currentArtifacts,
      missingArtifacts
    };
    
    const narratorResult = await generateContextualNarrative(narratorInput);
    
    result.stages.narrator = {
      success: narratorResult.success,
      durationMs: Date.now() - stageStart
    };
    
    if (!narratorResult.success) {
      throw new Error(`Narrator failed: ${narratorResult.error}`);
    }
    
    logger.info('[NarrativePipeline] Narrative generated');
    
    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 6: VALIDATE OUTPUT
    // ─────────────────────────────────────────────────────────────────────────
    
    stageStart = Date.now();
    
    const validation = validateNarrative(narratorResult.narrative!);
    logValidationResult(input.marketId, validation);
    
    result.validation = validation;
    result.stages.validation = {
      success: validation.valid,
      durationMs: Date.now() - stageStart,
      violations: validation.criticalCount
    };
    
    if (!validation.valid) {
      logger.warn(`[NarrativePipeline] Validation failed with ${validation.criticalCount} critical violations`);
      
      // Try to sanitize if validation failed
      if (narratorResult.narrative) {
        narratorResult.narrative.bluf = sanitizeText(narratorResult.narrative.bluf);
        // Sanitize deep assessment sections
        const da = narratorResult.narrative.deepAssessment;
        da.whereHaveWeSeenThisBefore = sanitizeText(da.whereHaveWeSeenThisBefore);
        da.whatsHappeningNow = sanitizeText(da.whatsHappeningNow);
        da.whyDoTheseIndicatorsMatter = sanitizeText(da.whyDoTheseIndicatorsMatter);
        da.thingsThatCouldAlterThisAssessment = sanitizeText(da.thingsThatCouldAlterThisAssessment);
        da.whatWereWatching = sanitizeText(da.whatWereWatching);
        
        logger.info('[NarrativePipeline] Applied sanitization to narrative');
      }
    }
    
    // ─────────────────────────────────────────────────────────────────────────
    // STAGE 7: WRITE TO RTDB
    // ─────────────────────────────────────────────────────────────────────────
    
    if (narratorResult.narrative) {
      // CRITICAL: Strip undefined values before RTDB write
      await db.ref(PATHS.context(input.region, input.marketId)).set(stripUndefinedDeep({
        ...narratorResult.narrative,
        updatedAt: new Date().toISOString(),
        runId
      }));
      
      logger.info(`[NarrativePipeline] Wrote narrative to ${PATHS.context(input.region, input.marketId)}`);
    }
    
    // Build audit record with safe defaults (no undefined values)
    const auditRecord: Record<string, unknown> = {
      marketId: input.marketId,
      region: input.region,
      runId,
      timestamp: new Date().toISOString(),
      success: true,
      stages: result.stages,
      eventClass: classification.eventClass,
      artifactsUsed: Object.keys(currentArtifacts),
      gapsIdentified: gapCheck.missingArtifacts.map(g => g.artifactType),
      validationIssues: validation.criticalCount + validation.warningCount,
      // Safe defaults for optional fields
      narrativeViolations: validation.violations.length > 0 
        ? validation.violations.slice(0, 10).map(v => `${v.location}: ${v.match}`)
        : []
    };
    
    // CRITICAL: Strip undefined values before RTDB write
    await db.ref(PATHS.audit(input.region, input.marketId, runId)).set(stripUndefinedDeep(auditRecord));
    
    // Set result
    result.success = true;
    result.narrative = narratorResult.narrative;
    result.totalDurationMs = Date.now() - startTime;
    
    logger.info(`[NarrativePipeline] Pipeline complete in ${result.totalDurationMs}ms`);
    
    return result;
    
  } catch (error: any) {
    logger.error(`[NarrativePipeline] Pipeline failed:`, error.message);
    
    result.error = error.message;
    result.totalDurationMs = Date.now() - startTime;
    
    // Build failed audit record with safe defaults (no undefined values)
    const auditRecord: Record<string, unknown> = {
      marketId: input.marketId,
      region: input.region,
      runId,
      timestamp: new Date().toISOString(),
      success: false,
      stages: result.stages,
      eventClass: result.eventClass || 'unknown',
      artifactsUsed: [],
      gapsIdentified: [],
      validationIssues: 0,
      narrativeViolations: [],
      error: error.message
    };
    
    // CRITICAL: Strip undefined values before RTDB write
    await db.ref(PATHS.audit(input.region, input.marketId, runId)).set(stripUndefinedDeep(auditRecord));
    
    return result;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CALLABLE FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * HTTP Callable function for triggering narrative generation
 */
export const generateNarrative = onCall(
  { 
    secrets: [geminiApiKey],
    timeoutSeconds: 300,
    memory: '1GiB'
  },
  async (request) => {
    const { marketId, region, forceRegenerate } = request.data;
    
    if (!marketId || !region) {
      throw new HttpsError('invalid-argument', 'marketId and region are required');
    }
    
    // Load market data from RTDB
    const db = getDb();
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    
    if (!marketSnap.exists()) {
      throw new HttpsError('not-found', `Market ${marketId} not found in ${region}`);
    }
    
    const market = marketSnap.val();
    
    // Check if narrative already exists
    if (!forceRegenerate) {
      const existingNarrative = await db.ref(PATHS.context(region, marketId)).once('value');
      if (existingNarrative.exists()) {
        return {
          success: true,
          cached: true,
          narrative: existingNarrative.val()
        };
      }
    }
    
    // Build pipeline input
    const assessment = market.deepAssessment || market.assessment || {};
    
    const input: PipelineInput = {
      marketId,
      region,
      marketQuestion: market.question || market.title || '',
      lockedAssessment: {
        probability: assessment.probability || assessment.clampedProbability || 50,
        direction: assessment.dominantOutcome || (assessment.probability > 50 ? 'YES' : 'NO'),
        confidence: assessment.confidence || 'medium'
      },
      observedIndicators: assessment.keyDrivers?.map((d: any) => d.driver || d) || [],
      notObservedIndicators: assessment.keyRisks?.map((r: any) => r.risk || r) || [],
      forceRegenerate
    };
    
    const result = await generateNarrativePipeline(input);
    
    return result;
  }
);

// ═══════════════════════════════════════════════════════════════════════════════
// BATCH FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate narratives for all markets in a region
 */
export async function generateNarrativesForRegion(
  region: string,
  options: { 
    limit?: number; 
    skipExisting?: boolean;
    skipRetrieval?: boolean;
  } = {}
): Promise<{ success: number; failed: number; skipped: number }> {
  const { limit = 50, skipExisting = true, skipRetrieval = false } = options;
  const db = getDb();
  
  const marketsSnap = await db.ref(`polymarketMarkets/${region}`)
    .orderByKey()
    .limitToFirst(limit)
    .once('value');
  
  if (!marketsSnap.exists()) {
    return { success: 0, failed: 0, skipped: 0 };
  }
  
  const markets = marketsSnap.val();
  let success = 0;
  let failed = 0;
  let skipped = 0;
  
  for (const [marketId, market] of Object.entries(markets) as [string, any][]) {
    try {
      // Check if narrative exists
      if (skipExisting) {
        const existing = await db.ref(PATHS.context(region, marketId)).once('value');
        if (existing.exists()) {
          skipped++;
          continue;
        }
      }
      
      const assessment = market.deepAssessment || market.assessment || {};
      
      const input: PipelineInput = {
        marketId,
        region,
        marketQuestion: market.question || market.title || '',
        lockedAssessment: {
          probability: assessment.probability || assessment.clampedProbability || 50,
          direction: assessment.dominantOutcome || 'NO',
          confidence: assessment.confidence || 'medium'
        },
        observedIndicators: assessment.keyDrivers?.map((d: any) => d.driver || d) || [],
        notObservedIndicators: assessment.keyRisks?.map((r: any) => r.risk || r) || [],
        skipRetrieval
      };
      
      const result = await generateNarrativePipeline(input);
      
      if (result.success) {
        success++;
      } else {
        failed++;
      }
      
      // Rate limit between markets
      await new Promise(resolve => setTimeout(resolve, 1000));
      
    } catch (error) {
      logger.error(`[NarrativePipeline] Failed for ${marketId}:`, error);
      failed++;
    }
  }
  
  return { success, failed, skipped };
}
