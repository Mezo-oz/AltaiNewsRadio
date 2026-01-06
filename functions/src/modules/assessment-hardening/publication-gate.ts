/**
 * PUBLICATION STATUS
 * 
 * FIX #7: Publishing gate for UI vs internal assessments.
 * Some assessments exist internally but don't surface to users.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type PublicationStatus = 'published' | 'internal' | 'skipped';

export interface PublicationDecision {
  status: PublicationStatus;
  reason: string;
  decidedAt: string;
  // Paper cut #3: Freeze decision inputs for forensics
  inputs?: {
    rulesetVersion: string;
    evidenceMass: number;
    sourceCount: number;
    hasTier1Source: boolean;
    ageHours: number;
    assessmentLevel: string;
  };
}

export interface PublishableAssessment {
  marketId: string;
  assessmentId: string;
  publicationStatus: PublicationStatus;
  publicationReason?: string;
  publishedAt?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PUBLICATION RULES
// ═══════════════════════════════════════════════════════════════════════════════

export interface PublicationRules {
  minEvidenceMassForPublish: number;
  minSourcesForPublish: number;
  requireTier1Source: boolean;
  maxAgeHoursForPublish: number;
  allowTriagePublish: boolean;
  allowFallbackPublish: boolean;
}

const DEFAULT_PUBLICATION_RULES: PublicationRules = {
  minEvidenceMassForPublish: 0.3,
  minSourcesForPublish: 2,
  requireTier1Source: false,
  maxAgeHoursForPublish: 48,
  allowTriagePublish: false,
  allowFallbackPublish: false
};

// ═══════════════════════════════════════════════════════════════════════════════
// DECISION LOGIC
// ═══════════════════════════════════════════════════════════════════════════════

export interface AssessmentContext {
  evidenceMass: number;
  sourceCount: number;
  hasTier1Source: boolean;
  ageHours: number;
  assessmentLevel: 'deep' | 'triage' | 'fallback';
  wasSkipped: boolean;
}

const RULESET_VERSION = 'v1';

/**
 * Decide publication status for an assessment.
 */
export function decidePublicationStatus(
  context: AssessmentContext,
  rules: PublicationRules = DEFAULT_PUBLICATION_RULES
): PublicationDecision {
  const now = new Date().toISOString();
  
  // Freeze inputs for forensics
  const inputs = {
    rulesetVersion: RULESET_VERSION,
    evidenceMass: context.evidenceMass,
    sourceCount: context.sourceCount,
    hasTier1Source: context.hasTier1Source,
    ageHours: context.ageHours,
    assessmentLevel: context.assessmentLevel
  };
  
  // Already skipped
  if (context.wasSkipped) {
    return {
      status: 'skipped',
      reason: 'Assessment was skipped due to eligibility',
      decidedAt: now,
      inputs
    };
  }
  
  // Fallback assessments
  if (context.assessmentLevel === 'fallback' && !rules.allowFallbackPublish) {
    return {
      status: 'internal',
      reason: 'Fallback assessments are internal-only',
      decidedAt: now,
      inputs
    };
  }
  
  // Triage assessments
  if (context.assessmentLevel === 'triage' && !rules.allowTriagePublish) {
    return {
      status: 'internal',
      reason: 'Triage assessments are internal-only',
      decidedAt: now,
      inputs
    };
  }
  
  // Evidence mass check
  if (context.evidenceMass < rules.minEvidenceMassForPublish) {
    return {
      status: 'internal',
      reason: `Evidence mass ${context.evidenceMass.toFixed(2)} below threshold ${rules.minEvidenceMassForPublish}`,
      decidedAt: now,
      inputs
    };
  }
  
  // Source count check
  if (context.sourceCount < rules.minSourcesForPublish) {
    return {
      status: 'internal',
      reason: `Source count ${context.sourceCount} below threshold ${rules.minSourcesForPublish}`,
      decidedAt: now,
      inputs
    };
  }
  
  // Tier 1 requirement
  if (rules.requireTier1Source && !context.hasTier1Source) {
    return {
      status: 'internal',
      reason: 'No Tier 1 source available',
      decidedAt: now,
      inputs
    };
  }
  
  // Age check
  if (context.ageHours > rules.maxAgeHoursForPublish) {
    return {
      status: 'internal',
      reason: `Assessment age ${context.ageHours.toFixed(0)}h exceeds max ${rules.maxAgeHoursForPublish}h`,
      decidedAt: now,
      inputs
    };
  }
  
  // All checks passed
  return {
    status: 'published',
    reason: 'Meets all publication criteria',
    decidedAt: now,
    inputs
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Update publication status for an assessment.
 */
export async function setPublicationStatus(
  marketId: string,
  assessmentId: string,
  decision: PublicationDecision
): Promise<void> {
  const db = getDb();
  
  try {
    await db.ref(`assessments/${marketId}/${assessmentId}/publication`).set({
      status: decision.status,
      reason: decision.reason,
      decidedAt: decision.decidedAt,
      publishedAt: decision.status === 'published' ? decision.decidedAt : null,
      // Paper cut #3: Freeze decision inputs
      inputs: decision.inputs || null
    });
    
    logger.info(`[Publication] ${marketId}/${assessmentId} → ${decision.status}`);
    
  } catch (error: any) {
    logger.error(`[Publication] Failed to set status: ${error.message}`);
  }
}

/**
 * Get assessments by publication status.
 */
async function getAssessmentsByStatus(
  status: PublicationStatus,
  marketId?: string
): Promise<PublishableAssessment[]> {
  const db = getDb();
  const results: PublishableAssessment[] = [];
  
  try {
    const query = marketId ? db.ref(`assessments/${marketId}`) : db.ref('assessments');
    const snap = await query.once('value');
    if (!snap.exists()) return results;
    
    const process = (aSnap: any, mktId: string) => {
      const pub = aSnap.val()?.publication;
      if (pub?.status === status) {
        results.push({
          marketId: mktId,
          assessmentId: aSnap.key,
          publicationStatus: status,
          publicationReason: pub.reason,
          publishedAt: pub.publishedAt
        });
      }
    };
    
    if (marketId) {
      snap.forEach((a: any) => process(a, marketId));
    } else {
      snap.forEach((m: any) => m.forEach((a: any) => process(a, m.key)));
    }
  } catch (error: any) {
    logger.error(`[Publication] Query failed: ${error.message}`);
  }
  
  return results;
}

export async function getPublishedAssessments(marketId?: string): Promise<PublishableAssessment[]> {
  return getAssessmentsByStatus('published', marketId);
}

export async function getInternalAssessments(marketId?: string): Promise<PublishableAssessment[]> {
  return getAssessmentsByStatus('internal', marketId);
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATS
// ═══════════════════════════════════════════════════════════════════════════════

export interface PublicationStats {
  published: number;
  internal: number;
  skipped: number;
  total: number;
}

export async function getPublicationStats(): Promise<PublicationStats> {
  const db = getDb();
  const stats: PublicationStats = { published: 0, internal: 0, skipped: 0, total: 0 };
  
  try {
    const snap = await db.ref('assessments').once('value');
    if (!snap.exists()) return stats;
    
    snap.forEach((marketSnap: any) => {
      marketSnap.forEach((assessmentSnap: any) => {
        const publication = assessmentSnap.val()?.publication;
        stats.total++;
        
        if (publication?.status === 'published') stats.published++;
        else if (publication?.status === 'internal') stats.internal++;
        else if (publication?.status === 'skipped') stats.skipped++;
      });
    });
    
  } catch (error: any) {
    logger.error(`[Publication] Stats failed: ${error.message}`);
  }
  
  return stats;
}
