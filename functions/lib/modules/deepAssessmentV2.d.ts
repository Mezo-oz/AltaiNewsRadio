/**
 * Deep Assessment V2 - Gemini Pro Multi-Model Pipeline
 *
 * Upgraded assessment using Gemini Pro for reasoning + synthesis
 * with validation layer for quality control.
 *
 * Add to: functions/src/modules/deepAssessmentV2.ts
 */
import { onRequest } from 'firebase-functions/v2/https';
/**
 * Generate deep assessment using Gemini Pro multi-layer pipeline
 *
 * Layers:
 * 1. Reasoning (Gemini Pro) - Structured causal analysis
 * 2. Synthesis (Gemini Pro) - Professional intelligence writing
 * 3. Validation (Gemini Flash) - Quality control checks
 */
export declare const getDeepAssessmentV2: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Batch run V2 assessments for a region
 */
export declare const batchDeepAssessV2: ReturnType<typeof onRequest>;
//# sourceMappingURL=deepAssessmentV2.d.ts.map