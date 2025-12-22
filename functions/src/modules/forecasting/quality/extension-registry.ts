/**
 * EXTENSION REGISTRY
 * 
 * Central registry for all forecast extensions.
 * 
 * This module:
 * - Registers all available extensions
 * - Filters extensions by capability gates
 * - Provides extension lookup by ID
 * - Records audit trail for skipped extensions (C)
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import {
  ForecastCapabilitiesV1,
  ForecastExtension,
  ExtensionKind,
} from './types';
import {
  RegimeDetectionExtension,
  SimulationBoundsExtension,
  SmoothingExtension,
  NeuralFlagsExtension,
} from './extensions';

// ============================================================
// REGISTRY
// ============================================================

/**
 * All registered extensions.
 * 
 * Add new extensions here to make them available to the system.
 */
const REGISTERED_EXTENSIONS: ForecastExtension[] = [
  new RegimeDetectionExtension(),
  new SimulationBoundsExtension(),
  new SmoothingExtension(),
  new NeuralFlagsExtension(),
];

/**
 * Extension registry singleton.
 */
class ExtensionRegistry {
  private extensions: Map<string, ForecastExtension>;
  
  constructor(extensions: ForecastExtension[]) {
    this.extensions = new Map();
    for (const ext of extensions) {
      if (this.extensions.has(ext.id)) {
        logger.warn(`[ExtensionRegistry] Duplicate extension ID: ${ext.id}`);
      }
      this.extensions.set(ext.id, ext);
    }
    
    logger.info(`[ExtensionRegistry] Registered ${this.extensions.size} extensions`);
  }
  
  /**
   * Get all registered extensions.
   */
  getAll(): ForecastExtension[] {
    return Array.from(this.extensions.values());
  }
  
  /**
   * Get extension by ID.
   */
  getById(id: string): ForecastExtension | undefined {
    return this.extensions.get(id);
  }
  
  /**
   * Get extensions by kind.
   */
  getByKind(kind: ExtensionKind): ForecastExtension[] {
    return this.getAll().filter(ext => ext.kind === kind);
  }
  
  /**
   * Get enabled extensions given current capabilities.
   */
  getEnabled(capabilities: ForecastCapabilitiesV1): ForecastExtension[] {
    return this.getAll().filter(ext => ext.isAllowed(capabilities));
  }
  
  /**
   * Get disabled extensions given current capabilities.
   */
  getDisabled(capabilities: ForecastCapabilitiesV1): ForecastExtension[] {
    return this.getAll().filter(ext => !ext.isAllowed(capabilities));
  }
  
  /**
   * Check if a specific extension is enabled.
   */
  isEnabled(id: string, capabilities: ForecastCapabilitiesV1): boolean {
    const ext = this.extensions.get(id);
    if (!ext) return false;
    return ext.isAllowed(capabilities);
  }
}

// ============================================================
// SINGLETON INSTANCE
// ============================================================

/**
 * The global extension registry instance.
 */
const registry = new ExtensionRegistry(REGISTERED_EXTENSIONS);

// ============================================================
// PUBLIC API
// ============================================================

/**
 * Get all registered extensions.
 */
export function getAllExtensions(): ForecastExtension[] {
  return registry.getAll();
}

/**
 * Get extension by ID.
 */
export function getExtensionById(id: string): ForecastExtension | undefined {
  return registry.getById(id);
}

/**
 * Get extensions by kind.
 */
export function getExtensionsByKind(kind: ExtensionKind): ForecastExtension[] {
  return registry.getByKind(kind);
}

/**
 * Get enabled extensions given current capabilities.
 * 
 * This is the main entry point for getting extensions to run.
 */
export function getEnabledExtensions(
  capabilities: ForecastCapabilitiesV1
): ForecastExtension[] {
  const enabled = registry.getEnabled(capabilities);
  logger.info(`[ExtensionRegistry] ${enabled.length}/${registry.getAll().length} extensions enabled`);
  return enabled;
}

/**
 * Get disabled extensions given current capabilities.
 * 
 * Useful for showing what features are not yet available.
 */
export function getDisabledExtensions(
  capabilities: ForecastCapabilitiesV1
): ForecastExtension[] {
  return registry.getDisabled(capabilities);
}

/**
 * Check if a specific extension is enabled.
 */
export function isExtensionEnabled(
  id: string,
  capabilities: ForecastCapabilitiesV1
): boolean {
  return registry.isEnabled(id, capabilities);
}

/**
 * Get extension status summary.
 */
export function getExtensionStatusSummary(
  capabilities: ForecastCapabilitiesV1
): {
  total: number;
  enabled: number;
  disabled: number;
  byKind: Record<ExtensionKind, { total: number; enabled: number }>;
  extensions: Array<{
    id: string;
    kind: ExtensionKind;
    description: string;
    enabled: boolean;
  }>;
} {
  const all = registry.getAll();
  const enabled = registry.getEnabled(capabilities);
  const enabledIds = new Set(enabled.map(e => e.id));
  
  const byKind: Record<ExtensionKind, { total: number; enabled: number }> = {
    label: { total: 0, enabled: 0 },
    bounds: { total: 0, enabled: 0 },
    signal: { total: 0, enabled: 0 },
  };
  
  for (const ext of all) {
    byKind[ext.kind].total++;
    if (enabledIds.has(ext.id)) {
      byKind[ext.kind].enabled++;
    }
  }
  
  return {
    total: all.length,
    enabled: enabled.length,
    disabled: all.length - enabled.length,
    byKind,
    extensions: all.map(ext => ({
      id: ext.id,
      kind: ext.kind,
      description: ext.description,
      enabled: enabledIds.has(ext.id),
    })),
  };
}

/**
 * Get detailed requirements for each extension.
 */
export function getExtensionRequirements(
  capabilities: ForecastCapabilitiesV1
): Array<{
  id: string;
  kind: ExtensionKind;
  description: string;
  enabled: boolean;
  gate: string;
  reason: string;
}> {
  const all = registry.getAll();
  const results: Array<{
    id: string;
    kind: ExtensionKind;
    description: string;
    enabled: boolean;
    gate: string;
    reason: string;
  }> = [];
  
  for (const ext of all) {
    const enabled = ext.isAllowed(capabilities);
    let gate = '';
    let reason = '';
    
    // Determine which gate controls this extension
    switch (ext.id) {
      case 'smoothing':
        gate = 'allowSmoothing';
        reason = enabled 
          ? 'Sufficient resolved predictions'
          : `Need ${50} resolved predictions (have ${capabilities.resolvedPredictions})`;
        break;
        
      case 'regime-detection':
        gate = 'allowRegimeDetection';
        if (enabled) {
          reason = 'Sufficient data and calibration quality';
        } else if (capabilities.resolvedPredictions < 100) {
          reason = `Need ${100} resolved predictions (have ${capabilities.resolvedPredictions})`;
        } else if (capabilities.calibration.ece === null) {
          reason = 'Need calibration data';
        } else {
          reason = `Need ECE ≤ 8% (have ${(capabilities.calibration.ece * 100).toFixed(1)}%)`;
        }
        break;
        
      case 'simulation-bounds':
        gate = 'allowSimulationBounds';
        if (enabled) {
          reason = 'Sufficient data and calibration quality';
        } else if (capabilities.resolvedPredictions < 150) {
          reason = `Need ${150} resolved predictions (have ${capabilities.resolvedPredictions})`;
        } else if (capabilities.calibration.ece === null) {
          reason = 'Need calibration data';
        } else {
          reason = `Need ECE ≤ 7% (have ${(capabilities.calibration.ece * 100).toFixed(1)}%)`;
        }
        break;
        
      case 'neural-flags':
        gate = 'allowNeuralFlags';
        if (enabled) {
          reason = 'Sufficient data and excellent calibration';
        } else if (capabilities.resolvedPredictions < 300) {
          reason = `Need ${300} resolved predictions (have ${capabilities.resolvedPredictions})`;
        } else if (capabilities.calibration.ece === null) {
          reason = 'Need calibration data';
        } else {
          reason = `Need ECE ≤ 6% (have ${(capabilities.calibration.ece * 100).toFixed(1)}%)`;
        }
        break;
        
      default:
        gate = 'unknown';
        reason = 'Unknown gate';
    }
    
    results.push({
      id: ext.id,
      kind: ext.kind,
      description: ext.description,
      enabled,
      gate,
      reason,
    });
  }
  
  return results;
}

// ============================================================
// EXTENSION GATE AUDIT (C)
// 
// Storage: system/forecast_extensions_skipped/latest/{extensionId}
// Aggregate counters for why extensions are being skipped.
// ============================================================

/**
 * Record of a skipped extension (aggregate).
 */
export interface ExtensionSkipRecord {
  extensionId: string;
  lastSkippedAt: number;
  count: number;
  reason: string;
  required: {
    minResolvedPredictions?: number;
    maxECE?: number;
  };
  actual: {
    resolvedPredictions: number;
    ece: number | null;
  };
}

/**
 * Record that an extension was skipped due to gate.
 * 
 * This is an AGGREGATE counter - we don't store per-market records.
 * Overwrites the record for each extensionId with updated count.
 */
export async function recordExtensionSkipped(
  extensionId: string,
  capabilities: ForecastCapabilitiesV1
): Promise<void> {
  const db = admin.database();
  const path = `system/forecast_extensions_skipped/latest/${extensionId}`;
  
  // Get extension requirements
  const requirements = getExtensionRequirements(capabilities);
  const extReq = requirements.find(r => r.id === extensionId);
  
  if (!extReq || extReq.enabled) {
    // Extension is enabled or not found, nothing to record
    return;
  }
  
  // Determine required thresholds based on extension
  let required: { minResolvedPredictions?: number; maxECE?: number } = {};
  
  switch (extensionId) {
    case 'smoothing':
      required = { minResolvedPredictions: 50 };
      break;
    case 'regime-detection':
      required = { minResolvedPredictions: 100, maxECE: 0.08 };
      break;
    case 'simulation-bounds':
      required = { minResolvedPredictions: 150, maxECE: 0.07 };
      break;
    case 'neural-flags':
      required = { minResolvedPredictions: 300, maxECE: 0.06 };
      break;
  }
  
  // Load existing record to increment count
  const existingSnap = await db.ref(path).once('value');
  const existing = existingSnap.val() as ExtensionSkipRecord | null;
  const previousCount = existing?.count || 0;
  
  const record: ExtensionSkipRecord = {
    extensionId,
    lastSkippedAt: Date.now(),
    count: previousCount + 1,
    reason: extReq.reason,
    required,
    actual: {
      resolvedPredictions: capabilities.resolvedPredictions,
      ece: capabilities.calibration.ece,
    },
  };
  
  await db.ref(path).set(record);
}

/**
 * Record all skipped extensions for current capabilities.
 * 
 * Called during scheduled quality report.
 */
export async function recordAllSkippedExtensions(
  capabilities: ForecastCapabilitiesV1
): Promise<number> {
  const disabled = getDisabledExtensions(capabilities);
  
  for (const ext of disabled) {
    await recordExtensionSkipped(ext.id, capabilities);
  }
  
  if (disabled.length > 0) {
    logger.info(`[ExtensionAudit] Recorded ${disabled.length} skipped extensions`);
  }
  
  return disabled.length;
}

/**
 * Load all skip records.
 */
export async function loadExtensionSkipRecords(): Promise<ExtensionSkipRecord[]> {
  const db = admin.database();
  const snapshot = await db.ref('system/forecast_extensions_skipped/latest').once('value');
  const data = snapshot.val();
  
  if (!data) return [];
  
  return Object.values(data) as ExtensionSkipRecord[];
}

/**
 * Get skip summary for diagnostics.
 */
export async function getExtensionSkipSummary(): Promise<{
  totalSkippedExtensions: number;
  records: ExtensionSkipRecord[];
}> {
  const records = await loadExtensionSkipRecords();
  
  return {
    totalSkippedExtensions: records.length,
    records,
  };
}
