"use strict";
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
exports.NeuralFlagsExtension = exports.SmoothingExtension = exports.SimulationBoundsExtension = exports.RegimeDetectionExtension = exports.BaseExtension = void 0;
exports.storeExtensionResult = storeExtensionResult;
exports.loadExtensionResults = loadExtensionResults;
exports.loadExtensionResult = loadExtensionResult;
exports.runExtensions = runExtensions;
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const types_1 = require("./types");
// ============================================================
// BASE EXTENSION CLASS
// ============================================================
/**
 * Abstract base class for forecast extensions.
 *
 * Provides common functionality and enforces the contract.
 */
class BaseExtension {
    /**
     * Build a standard result object.
     */
    buildResult(payload) {
        return {
            id: this.id,
            kind: this.kind,
            createdAt: Date.now(),
            payload,
        };
    }
}
exports.BaseExtension = BaseExtension;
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
class RegimeDetectionExtension extends BaseExtension {
    constructor() {
        super(...arguments);
        this.id = 'regime-detection';
        this.kind = 'label';
        this.description = 'Detects market regime (stable, volatile, trending)';
    }
    isAllowed(cap) {
        return cap.readiness.allowRegimeDetection;
    }
    async compute(ctx) {
        // STUB: Returns placeholder until real implementation
        // Real implementation would analyze historical probability series
        firebase_functions_1.logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
        return this.buildResult({
            regime: 'unknown',
            confidence: 0,
            reason: 'Stub implementation - awaiting full regime detection model',
        });
    }
}
exports.RegimeDetectionExtension = RegimeDetectionExtension;
/**
 * Simulation Bounds Stub
 *
 * Produces confidence intervals around the forecast.
 * Currently returns null as placeholder.
 *
 * DOES NOT modify probability.
 */
class SimulationBoundsExtension extends BaseExtension {
    constructor() {
        super(...arguments);
        this.id = 'simulation-bounds';
        this.kind = 'bounds';
        this.description = 'Computes confidence intervals via simulation';
    }
    isAllowed(cap) {
        return cap.readiness.allowSimulationBounds;
    }
    async compute(ctx) {
        // STUB: Returns null until real implementation
        // Real implementation would run Monte Carlo simulation
        firebase_functions_1.logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
        // Return null to indicate "no bounds available yet"
        // This is intentional - we don't want to show fake bounds
        return null;
    }
}
exports.SimulationBoundsExtension = SimulationBoundsExtension;
/**
 * Smoothing Stub
 *
 * Produces smoothed probability advisory (Kalman-like).
 * Currently returns null as placeholder.
 *
 * DOES NOT modify the actual probability output.
 * The smoothed value is ADVISORY ONLY.
 */
class SmoothingExtension extends BaseExtension {
    constructor() {
        super(...arguments);
        this.id = 'smoothing';
        this.kind = 'signal';
        this.description = 'Kalman-like smoothing for probability series (advisory only)';
    }
    isAllowed(cap) {
        return cap.readiness.allowSmoothing;
    }
    async compute(ctx) {
        // STUB: Returns null until real implementation
        // Real implementation would apply Kalman filter to probability history
        firebase_functions_1.logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
        // Return null to indicate "no smoothed value available yet"
        return null;
    }
}
exports.SmoothingExtension = SmoothingExtension;
/**
 * Neural Flags Stub
 *
 * Produces novelty/anomaly flags using neural embeddings.
 * Currently returns null as placeholder.
 *
 * DOES NOT modify probability.
 */
class NeuralFlagsExtension extends BaseExtension {
    constructor() {
        super(...arguments);
        this.id = 'neural-flags';
        this.kind = 'signal';
        this.description = 'Neural embedding novelty detection flags';
    }
    isAllowed(cap) {
        return cap.readiness.allowNeuralFlags;
    }
    async compute(ctx) {
        // STUB: Returns null until real implementation
        // Real implementation would use neural embeddings for novelty detection
        firebase_functions_1.logger.debug(`[Extension:${this.id}] Computing for ${ctx.region}/${ctx.marketId}`);
        // Return null to indicate "no neural flags available yet"
        return null;
    }
}
exports.NeuralFlagsExtension = NeuralFlagsExtension;
// ============================================================
// EXTENSION STORAGE
// ============================================================
/**
 * Store an extension result to Firebase.
 */
async function storeExtensionResult(result, ctx) {
    const db = admin.database();
    const path = `forecast_extensions/${ctx.region}/${ctx.marketId}/${ctx.assessmentHash}/${result.id}`;
    await db.ref(path).set(result);
    firebase_functions_1.logger.debug(`[Extension] Stored result for ${result.id} at ${path}`);
}
/**
 * Load extension results for a forecast.
 */
async function loadExtensionResults(region, marketId, assessmentHash) {
    const db = admin.database();
    const path = `forecast_extensions/${region}/${marketId}/${assessmentHash}`;
    const snapshot = await db.ref(path).once('value');
    const data = snapshot.val();
    if (!data)
        return [];
    const results = [];
    for (const extensionId of Object.keys(data)) {
        const result = data[extensionId];
        if ((0, types_1.isExtensionResult)(result)) {
            results.push(result);
        }
    }
    return results;
}
/**
 * Load a specific extension result.
 */
async function loadExtensionResult(region, marketId, assessmentHash, extensionId) {
    const db = admin.database();
    const path = `forecast_extensions/${region}/${marketId}/${assessmentHash}/${extensionId}`;
    const snapshot = await db.ref(path).once('value');
    const data = snapshot.val();
    if (!data || !(0, types_1.isExtensionResult)(data)) {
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
async function runExtensions(extensions, capabilities, ctx, store = true) {
    const results = [];
    for (const ext of extensions) {
        try {
            // Check gate
            if (!ext.isAllowed(capabilities)) {
                firebase_functions_1.logger.debug(`[Extension] ${ext.id} not allowed by capabilities`);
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
        }
        catch (error) {
            firebase_functions_1.logger.warn(`[Extension] ${ext.id} failed: ${error.message}`);
            // Continue with other extensions
        }
    }
    return results;
}
//# sourceMappingURL=extensions.js.map