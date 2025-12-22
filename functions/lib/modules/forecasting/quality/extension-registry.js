"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllExtensions = getAllExtensions;
exports.getExtensionById = getExtensionById;
exports.getExtensionsByKind = getExtensionsByKind;
exports.getEnabledExtensions = getEnabledExtensions;
exports.getDisabledExtensions = getDisabledExtensions;
exports.isExtensionEnabled = isExtensionEnabled;
exports.getExtensionStatusSummary = getExtensionStatusSummary;
exports.getExtensionRequirements = getExtensionRequirements;
exports.recordExtensionSkipped = recordExtensionSkipped;
exports.recordAllSkippedExtensions = recordAllSkippedExtensions;
exports.loadExtensionSkipRecords = loadExtensionSkipRecords;
exports.getExtensionSkipSummary = getExtensionSkipSummary;
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const extensions_1 = require("./extensions");
// ============================================================
// REGISTRY
// ============================================================
/**
 * All registered extensions.
 *
 * Add new extensions here to make them available to the system.
 */
const REGISTERED_EXTENSIONS = [
    new extensions_1.RegimeDetectionExtension(),
    new extensions_1.SimulationBoundsExtension(),
    new extensions_1.SmoothingExtension(),
    new extensions_1.NeuralFlagsExtension(),
];
/**
 * Extension registry singleton.
 */
class ExtensionRegistry {
    constructor(extensions) {
        this.extensions = new Map();
        for (const ext of extensions) {
            if (this.extensions.has(ext.id)) {
                firebase_functions_1.logger.warn(`[ExtensionRegistry] Duplicate extension ID: ${ext.id}`);
            }
            this.extensions.set(ext.id, ext);
        }
        firebase_functions_1.logger.info(`[ExtensionRegistry] Registered ${this.extensions.size} extensions`);
    }
    /**
     * Get all registered extensions.
     */
    getAll() {
        return Array.from(this.extensions.values());
    }
    /**
     * Get extension by ID.
     */
    getById(id) {
        return this.extensions.get(id);
    }
    /**
     * Get extensions by kind.
     */
    getByKind(kind) {
        return this.getAll().filter(ext => ext.kind === kind);
    }
    /**
     * Get enabled extensions given current capabilities.
     */
    getEnabled(capabilities) {
        return this.getAll().filter(ext => ext.isAllowed(capabilities));
    }
    /**
     * Get disabled extensions given current capabilities.
     */
    getDisabled(capabilities) {
        return this.getAll().filter(ext => !ext.isAllowed(capabilities));
    }
    /**
     * Check if a specific extension is enabled.
     */
    isEnabled(id, capabilities) {
        const ext = this.extensions.get(id);
        if (!ext)
            return false;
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
function getAllExtensions() {
    return registry.getAll();
}
/**
 * Get extension by ID.
 */
function getExtensionById(id) {
    return registry.getById(id);
}
/**
 * Get extensions by kind.
 */
function getExtensionsByKind(kind) {
    return registry.getByKind(kind);
}
/**
 * Get enabled extensions given current capabilities.
 *
 * This is the main entry point for getting extensions to run.
 */
function getEnabledExtensions(capabilities) {
    const enabled = registry.getEnabled(capabilities);
    firebase_functions_1.logger.info(`[ExtensionRegistry] ${enabled.length}/${registry.getAll().length} extensions enabled`);
    return enabled;
}
/**
 * Get disabled extensions given current capabilities.
 *
 * Useful for showing what features are not yet available.
 */
function getDisabledExtensions(capabilities) {
    return registry.getDisabled(capabilities);
}
/**
 * Check if a specific extension is enabled.
 */
function isExtensionEnabled(id, capabilities) {
    return registry.isEnabled(id, capabilities);
}
/**
 * Get extension status summary.
 */
function getExtensionStatusSummary(capabilities) {
    const all = registry.getAll();
    const enabled = registry.getEnabled(capabilities);
    const enabledIds = new Set(enabled.map(e => e.id));
    const byKind = {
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
function getExtensionRequirements(capabilities) {
    const all = registry.getAll();
    const results = [];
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
                }
                else if (capabilities.resolvedPredictions < 100) {
                    reason = `Need ${100} resolved predictions (have ${capabilities.resolvedPredictions})`;
                }
                else if (capabilities.calibration.ece === null) {
                    reason = 'Need calibration data';
                }
                else {
                    reason = `Need ECE ≤ 8% (have ${(capabilities.calibration.ece * 100).toFixed(1)}%)`;
                }
                break;
            case 'simulation-bounds':
                gate = 'allowSimulationBounds';
                if (enabled) {
                    reason = 'Sufficient data and calibration quality';
                }
                else if (capabilities.resolvedPredictions < 150) {
                    reason = `Need ${150} resolved predictions (have ${capabilities.resolvedPredictions})`;
                }
                else if (capabilities.calibration.ece === null) {
                    reason = 'Need calibration data';
                }
                else {
                    reason = `Need ECE ≤ 7% (have ${(capabilities.calibration.ece * 100).toFixed(1)}%)`;
                }
                break;
            case 'neural-flags':
                gate = 'allowNeuralFlags';
                if (enabled) {
                    reason = 'Sufficient data and excellent calibration';
                }
                else if (capabilities.resolvedPredictions < 300) {
                    reason = `Need ${300} resolved predictions (have ${capabilities.resolvedPredictions})`;
                }
                else if (capabilities.calibration.ece === null) {
                    reason = 'Need calibration data';
                }
                else {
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
/**
 * Record that an extension was skipped due to gate.
 *
 * This is an AGGREGATE counter - we don't store per-market records.
 * Overwrites the record for each extensionId with updated count.
 */
async function recordExtensionSkipped(extensionId, capabilities) {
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
    let required = {};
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
    const existing = existingSnap.val();
    const previousCount = (existing === null || existing === void 0 ? void 0 : existing.count) || 0;
    const record = {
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
async function recordAllSkippedExtensions(capabilities) {
    const disabled = getDisabledExtensions(capabilities);
    for (const ext of disabled) {
        await recordExtensionSkipped(ext.id, capabilities);
    }
    if (disabled.length > 0) {
        firebase_functions_1.logger.info(`[ExtensionAudit] Recorded ${disabled.length} skipped extensions`);
    }
    return disabled.length;
}
/**
 * Load all skip records.
 */
async function loadExtensionSkipRecords() {
    const db = admin.database();
    const snapshot = await db.ref('system/forecast_extensions_skipped/latest').once('value');
    const data = snapshot.val();
    if (!data)
        return [];
    return Object.values(data);
}
/**
 * Get skip summary for diagnostics.
 */
async function getExtensionSkipSummary() {
    const records = await loadExtensionSkipRecords();
    return {
        totalSkippedExtensions: records.length,
        records,
    };
}
//# sourceMappingURL=extension-registry.js.map