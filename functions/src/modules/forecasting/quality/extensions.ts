/**
 * FORECAST EXTENSIONS
 * 
 * Gated extension framework for advanced forecast features.
 * 
 * CRITICAL: Extensions produce OPTIONAL METADATA only.
 * They do NOT modify the core probability output.
 * 
 * Extension kinds:
 * - 'label': Categorical classification (e.g., regime type)
 * - 'bounds': Confidence intervals or ranges
 * - 'signal': Numeric indicator or flag
 * 
 * Storage:
 * - forecast_extensions/{region}/{marketId}/{assessmentHash}/{extensionId}
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import {
  ForecastCapabilitiesV1,
  ForecastContext,
  ExtensionResult,
  ForecastExtension,
  ExtensionKind,
  isExtensionResult,
} from './types';

// ============================================================
// BASE EXTENSION CLASS
// ============================================================

/**
 * Abstract base class for forecast extensions.
 * 
 * Provides common functionality and enforces the contract.
 */
export abstract class BaseExtension implements ForecastExtension {
  abstract readonly id: string;
  abstract readonly kind: ExtensionKind;
  abstract readonly description: string;
  
  /**
   * Check if this extension is allowed given current capabilities.
   * 
   * Override this in subclasses to implement custom gates.
   */
  abstract isAllowed(cap: ForecastCapabilitiesV1): boolean;
  
  /**
   * Compute extension result for a forecast context.
   * 
   * Override this in subclasses to implement custom logic.
   */
  abstract compute(ctx: ForecastContext): Promise<ExtensionResult | null>;
  
  /**
   * Build a standard result object.
   */
  protected buildResult(payload: Record<string, unknown>): ExtensionResult {
    return {
      id: this.id,
      kind: this.kind,
      createdAt: Date.now(),
      payload,
    };
  }
}

// ============================================================
// STUB EXTENSIONS
// ============================================================

/**
 * Regime Detection Stub
 * 
 * Produces labels like "unknown", "stable", "volatile", "trending"
 * when enabled. Currently returns "unknown" as placeholder.
 * 
 * DOES NOT modify probability.
 */
export class RegimeDetectionExtension extends BaseExtension {
  readonly id = 'regime-detection';
  readonly kind: ExtensionKind = 'label';
  readonly description = 'Detects market regime (stable, volatile, trending)';
  
  isAllowed(cap: ForecastCapabilitiesV1): boolean {
    return cap.readiness.allowRegimeDetection;
  }
  
  async compute(ctx: ForecastContext): Promise<ExtensionResult | null> {
    // STUB: Returns placeholder until real implementation
    // Real implementation would analyze historical probability series
    
    logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
    
    return this.buildResult({
      regime: 'unknown',
      confidence: 0,
      reason: 'Stub implementation - awaiting full regime detection model',
    });
  }
}

/**
 * Simulation Bounds Stub
 * 
 * Produces confidence intervals around the forecast.
 * Currently returns null as placeholder.
 * 
 * DOES NOT modify probability.
 */
export class SimulationBoundsExtension extends BaseExtension {
  readonly id = 'simulation-bounds';
  readonly kind: ExtensionKind = 'bounds';
  readonly description = 'Computes confidence intervals via simulation';
  
  isAllowed(cap: ForecastCapabilitiesV1): boolean {
    return cap.readiness.allowSimulationBounds;
  }
  
  async compute(ctx: ForecastContext): Promise<ExtensionResult | null> {
    // STUB: Returns null until real implementation
    // Real implementation would run Monte Carlo simulation
    
    logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
    
    // Return null to indicate "no bounds available yet"
    // This is intentional - we don't want to show fake bounds
    return null;
  }
}

/**
 * Smoothing Stub
 * 
 * Produces smoothed probability advisory (Kalman-like).
 * Currently returns null as placeholder.
 * 
 * DOES NOT modify the actual probability output.
 * The smoothed value is ADVISORY ONLY.
 */
export class SmoothingExtension extends BaseExtension {
  readonly id = 'smoothing';
  readonly kind: ExtensionKind = 'signal';
  readonly description = 'Kalman-like smoothing for probability series (advisory only)';
  
  isAllowed(cap: ForecastCapabilitiesV1): boolean {
    return cap.readiness.allowSmoothing;
  }
  
  async compute(ctx: ForecastContext): Promise<ExtensionResult | null> {
    // STUB: Returns null until real implementation
    // Real implementation would apply Kalman filter to probability history
    
    logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
    
    // Return null to indicate "no smoothed value available yet"
    return null;
  }
}

/**
 * Neural Flags Stub
 * 
 * Produces novelty/anomaly flags using neural embeddings.
 * Currently returns null as placeholder.
 * 
 * DOES NOT modify probability.
 */
export class NeuralFlagsExtension extends BaseExtension {
  readonly id = 'neural-flags';
  readonly kind: ExtensionKind = 'signal';
  readonly description = 'Neural embedding novelty detection flags';
  
  isAllowed(cap: ForecastCapabilitiesV1): boolean {
    return cap.readiness.allowNeuralFlags;
  }
  
  async compute(ctx: ForecastContext): Promise<ExtensionResult | null> {
    // STUB: Returns null until real implementation
    // Real implementation would use neural embeddings for novelty detection
    
    logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
    
    // Return null to indicate "no neural flags available yet"
    return null;
  }
}

// ============================================================
// EXTENSION STORAGE
// ============================================================

/**
 * Store an extension result to Firebase.
 */
export async function storeExtensionResult(
  result: ExtensionResult,
  ctx: ForecastContext
): Promise<void> {
  const db = admin.database();
  const path = `forecast_extensions/${ctx.region}/${ctx.marketId}/${ctx.assessmentHash}/${result.id}`;
  
  await db.ref(path).set(result);
  
  logger.debug(`[Extension] Stored result for ${result.id} at ${path}`);
}

/**
 * Load extension results for a forecast.
 */
export async function loadExtensionResults(
  region: string,
  marketId: string,
  assessmentHash: string
): Promise<ExtensionResult[]> {
  const db = admin.database();
  const path = `forecast_extensions/${region}/${marketId}/${assessmentHash}`;
  
  const snapshot = await db.ref(path).once('value');
  const data = snapshot.val();
  
  if (!data) return [];
  
  const results: ExtensionResult[] = [];
  for (const extensionId of Object.keys(data)) {
    const result = data[extensionId];
    if (isExtensionResult(result)) {
      results.push(result);
    }
  }
  
  return results;
}

/**
 * Load a specific extension result.
 */
export async function loadExtensionResult(
  region: string,
  marketId: string,
  assessmentHash: string,
  extensionId: string
): Promise<ExtensionResult | null> {
  const db = admin.database();
  const path = `forecast_extensions/${region}/${marketId}/${assessmentHash}/${extensionId}`;
  
  const snapshot = await db.ref(path).once('value');
  const data = snapshot.val();
  
  if (!data || !isExtensionResult(data)) {
    return null;
  }
  
  return data;
}

// ============================================================
// EXTENSION EXECUTION
// ============================================================

/**
 * Run all allowed extensions for a forecast context.
 * 
 * @param extensions - List of extensions to try
 * @param capabilities - Current system capabilities
 * @param ctx - Forecast context
 * @param store - Whether to store results (default true)
 * @returns Array of results (excludes null results)
 */
export async function runExtensions(
  extensions: ForecastExtension[],
  capabilities: ForecastCapabilitiesV1,
  ctx: ForecastContext,
  store: boolean = true
): Promise<ExtensionResult[]> {
  const results: ExtensionResult[] = [];
  
  for (const ext of extensions) {
    try {
      // Check gate
      if (!ext.isAllowed(capabilities)) {
        logger.debug(`[Extension] ${ext.id} not allowed by capabilities`);
        continue;
      }
      
      // Compute
      const result = await ext.compute(ctx);
      
      if (result) {
        results.push(result);
        
        // Store if requested
        if (store) {
          await storeExtensionResult(result, ctx);
        }
      }
      
    } catch (error: any) {
      logger.warn(`[Extension] ${ext.id} failed: ${error.message}`);
      // Continue with other extensions
    }
  }
  
  return results;
}
