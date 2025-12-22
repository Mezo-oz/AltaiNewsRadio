"use strict";
/**
 * USEFULNESS INTEGRATION HOOK
 * ===========================
 *
 * Minimal integration points for the usefulness bridge.
 *
 * INTEGRATION OPTION A (RECOMMENDED):
 *   Call during normalization: raw → normalized → usefulness-attached → stored
 *
 * INTEGRATION OPTION B:
 *   Call during assessment selection: fetch intel → ensure usefulness → filter → assess
 *
 * This file provides examples for both patterns.
 * Choose ONE and delete the other.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.triggerIntegrationExample = exports.firebaseIntegrationExample = void 0;
exports.normalizeWithUsefulness = normalizeWithUsefulness;
exports.normalizeBatchWithUsefulness = normalizeBatchWithUsefulness;
exports.prepareIntelForAssessment = prepareIntelForAssessment;
exports.shouldAssessBasedOnUsefulness = shouldAssessBasedOnUsefulness;
exports.selectUsefulIntel = selectUsefulIntel;
const usefulness_bridge_1 = require("./usefulness.bridge");
const usefulness_types_1 = require("./usefulness.types");
// =============================================================================
// OPTION A: Integration at Normalization Time (RECOMMENDED)
// =============================================================================
/**
 * Example: Wrap your existing normalizeIntel function.
 *
 * BEFORE:
 *   const normalized = normalizeIntel(rawRecord);
 *   await db.ref(`normalizedRecords/${region}`).push(normalized);
 *
 * AFTER:
 *   const normalized = normalizeIntel(rawRecord);
 *   const withUsefulness = attachUsefulness(normalized);
 *   await db.ref(`normalizedRecords/${region}`).push(withUsefulness);
 */
function normalizeWithUsefulness(rawRecord, normalizeIntel) {
    // Step 1: Your existing normalization
    const normalized = normalizeIntel(rawRecord);
    // Step 2: Attach usefulness (new)
    const withUsefulness = (0, usefulness_bridge_1.attachUsefulness)(normalized);
    return withUsefulness;
}
/**
 * Example: Batch normalization with usefulness.
 */
function normalizeBatchWithUsefulness(rawRecords, normalizeIntel) {
    const normalized = rawRecords.map(normalizeIntel);
    return (0, usefulness_bridge_1.attachUsefulnessBatch)(normalized);
}
// =============================================================================
// OPTION B: Integration at Assessment Selection Time
// =============================================================================
/**
 * Example: Ensure usefulness when fetching intel for assessment.
 * Use this if you can't modify the normalization pipeline.
 *
 * BEFORE:
 *   const intel = await fetchIntelForAssessment(marketId);
 *   const context = buildAssessmentContext(intel);
 *
 * AFTER:
 *   const intel = await fetchIntelForAssessment(marketId);
 *   const withUsefulness = intel.map(ensureUsefulness);
 *   const context = buildAssessmentContext(withUsefulness);
 */
function prepareIntelForAssessment(intelRecords) {
    // Ensure all records have usefulness (backfill if missing)
    return intelRecords.map(usefulness_bridge_1.ensureUsefulness);
}
// =============================================================================
// ASSESSMENT TRIGGER GATE (OPTIONAL BUT RECOMMENDED)
// =============================================================================
/**
 * Gate function for assessment trigger.
 *
 * Add this check to your trigger logic:
 *
 * ```ts
 * // In your assessment trigger
 * if (!shouldAssessBasedOnUsefulness(intelRecords)) {
 *   return { shouldRun: false, reason: 'no-useful-intel' };
 * }
 * ```
 *
 * This prevents assessments from running when there's no
 * useful intel to inform them.
 */
function shouldAssessBasedOnUsefulness(intelRecords, minScore = usefulness_types_1.USEFULNESS_THRESHOLDS.MIN_ASSESSMENT_SCORE) {
    if (intelRecords.length === 0) {
        console.log('[usefulness] gate: SKIP - no intel records');
        return false;
    }
    const hasUseful = (0, usefulness_bridge_1.hasUsefulIntel)(intelRecords, minScore);
    if (!hasUseful) {
        const stats = (0, usefulness_bridge_1.getUsefulnessStats)(intelRecords);
        console.log(`[usefulness] gate: SKIP - no intel meets threshold`, {
            total: stats.total,
            maxScore: Math.max(...intelRecords.map(r => r.usefulness.score)),
            threshold: minScore,
        });
        return false;
    }
    console.log(`[usefulness] gate: PASS - useful intel found`);
    return true;
}
/**
 * Select only useful intel for assessment context.
 * Use this to build a filtered context.
 */
function selectUsefulIntel(intelRecords, minScore = usefulness_types_1.USEFULNESS_THRESHOLDS.MIN_ASSESSMENT_SCORE, maxRecords = 20) {
    // Filter by usefulness
    const useful = (0, usefulness_bridge_1.filterByUsefulness)(intelRecords, minScore);
    // Sort by score (highest first)
    const sorted = [...useful].sort((a, b) => b.usefulness.score - a.usefulness.score);
    // Take top N
    const selected = sorted.slice(0, maxRecords);
    console.log(`[usefulness] selected | input=${intelRecords.length} | useful=${useful.length} | selected=${selected.length}`);
    return selected;
}
// =============================================================================
// FIREBASE INTEGRATION EXAMPLE
// =============================================================================
/**
 * Example Firebase integration for Option A.
 *
 * This shows exactly where to add the bridge in your existing pipeline.
 * Adapt to your actual Firebase structure.
 */
exports.firebaseIntegrationExample = `
// ================================================================
// BEFORE (in your existing normalization code):
// ================================================================

import { ref, push } from 'firebase/database';
import { db } from './firebase';

async function ingestAndNormalize(rawRecord: RawRecord, region: string) {
  const normalized = normalizeIntel(rawRecord);
  await push(ref(db, \`normalizedRecords/\${region}\`), normalized);
}

// ================================================================
// AFTER (with usefulness bridge):
// ================================================================

import { ref, push } from 'firebase/database';
import { db } from './firebase';
import { attachUsefulness } from './usefulness.bridge';

async function ingestAndNormalize(rawRecord: RawRecord, region: string) {
  const normalized = normalizeIntel(rawRecord);
  
  // NEW: Attach usefulness metadata
  const withUsefulness = attachUsefulness(normalized);
  
  await push(ref(db, \`normalizedRecords/\${region}\`), withUsefulness);
}

// ================================================================
// That's it. One line added. No behavior changes.
// ================================================================
`;
// =============================================================================
// TRIGGER INTEGRATION EXAMPLE
// =============================================================================
/**
 * Example trigger integration.
 *
 * Shows how to add the optional usefulness gate to your assessment trigger.
 */
exports.triggerIntegrationExample = `
// ================================================================
// In your assessment trigger (assessmentTrigger.ts):
// ================================================================

import { shouldAssessBasedOnUsefulness, prepareIntelForAssessment } from './usefulness.integration';

export async function shouldAssess(
  marketId: string,
  dataProvider: MarketDataProvider,
  // ... other params
): Promise<AssessmentDecision> {

  // ... existing trigger checks (cooldown, market movement, etc.)
  
  // NEW: Optional usefulness gate
  if (USEFULNESS_GATE_ENABLED) {
    const rawIntel = await dataProvider.getRecentIntel(marketId);
    const intel = prepareIntelForAssessment(rawIntel);
    
    if (!shouldAssessBasedOnUsefulness(intel)) {
      return {
        shouldRun: false,
        blockedBy: 'usefulness_gate',
        reasons: [],
        debug: 'No intel meets usefulness threshold (0.6)',
      };
    }
  }
  
  // ... rest of existing trigger logic
}
`;
//# sourceMappingURL=usefulness.integration.js.map