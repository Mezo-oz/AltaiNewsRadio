"use strict";
/**
 * PREDICTION SNAPSHOT - Immutable Forecast Records
 *
 * A PredictionSnapshot captures the state of a forecast at a specific moment.
 * These are WRITE-ONCE records used for backtesting and calibration.
 *
 * Design principles:
 * - Immutable: Never updated after creation
 * - Deterministic: Same inputs → same snapshot
 * - Auditable: Linked to assessmentHash for proof chain
 *
 * Storage path: prediction_snapshots/{region}/{marketId}/{assessmentHash}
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
exports.CURRENT_ENGINE_VERSION = void 0;
exports.isPredictionSnapshot = isPredictionSnapshot;
exports.buildPredictionSnapshot = buildPredictionSnapshot;
exports.writePredictionSnapshot = writePredictionSnapshot;
exports.loadSnapshotsForMarket = loadSnapshotsForMarket;
exports.loadSnapshot = loadSnapshot;
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
/**
 * Current engine version for new snapshots.
 */
exports.CURRENT_ENGINE_VERSION = 'v1-core';
// ============================================================
// TYPE GUARDS
// ============================================================
function isPredictionSnapshot(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const snap = obj;
    return (snap.schemaVersion === 1 &&
        typeof snap.assessmentHash === 'string' &&
        typeof snap.marketId === 'string' &&
        typeof snap.region === 'string' &&
        typeof snap.probability === 'number' &&
        snap.probability >= 0 &&
        snap.probability <= 1 &&
        typeof snap.engineVersion === 'string' &&
        typeof snap.createdAt === 'number');
}
// ============================================================
// SNAPSHOT CREATION
// ============================================================
/**
 * Build a PredictionSnapshot from input.
 *
 * Pure function - no side effects.
 * Normalizes probability from 0-100 to 0-1.
 */
function buildPredictionSnapshot(input) {
    // Normalize probability: 0-100 → 0-1
    // Clamp to valid range to prevent scoring errors
    const normalizedProb = Math.max(0, Math.min(1, input.probabilityPercent / 100));
    return {
        schemaVersion: 1,
        assessmentHash: input.assessmentHash,
        marketId: input.marketId,
        region: input.region,
        probability: normalizedProb,
        engineVersion: exports.CURRENT_ENGINE_VERSION,
        createdAt: Date.now(),
    };
}
/**
 * Write a PredictionSnapshot to Firebase.
 *
 * This is a WRITE-ONCE operation. If a snapshot already exists
 * for this assessmentHash, the write is skipped (idempotent).
 *
 * @param snapshot - The snapshot to write
 * @returns true if written, false if already exists
 */
async function writePredictionSnapshot(snapshot) {
    try {
        const db = admin.database();
        const path = `prediction_snapshots/${snapshot.region}/${snapshot.marketId}/${snapshot.assessmentHash}`;
        // Check if snapshot already exists (idempotent)
        const existing = await db.ref(path).once('value');
        if (existing.exists()) {
            firebase_functions_1.logger.debug(`[PredictionSnapshot] Already exists: ${path}`);
            return { written: false };
        }
        // Write snapshot
        await db.ref(path).set(snapshot);
        firebase_functions_1.logger.info(`[PredictionSnapshot] Written: ${snapshot.region}/${snapshot.marketId} @ ${snapshot.assessmentHash.substring(0, 12)}...`);
        return { written: true };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PredictionSnapshot] Write failed: ${error.message}`);
        return { written: false, error: error.message };
    }
}
/**
 * Load all snapshots for a market.
 *
 * Used during scoring to find all predictions made for a resolved market.
 */
async function loadSnapshotsForMarket(region, marketId) {
    try {
        const db = admin.database();
        const path = `prediction_snapshots/${region}/${marketId}`;
        const snapshot = await db.ref(path).once('value');
        const data = snapshot.val();
        if (!data) {
            return [];
        }
        // Convert object to array, validate each
        const snapshots = [];
        for (const hash of Object.keys(data)) {
            const snap = data[hash];
            if (isPredictionSnapshot(snap)) {
                snapshots.push(snap);
            }
            else {
                firebase_functions_1.logger.warn(`[PredictionSnapshot] Invalid snapshot at ${path}/${hash}`);
            }
        }
        // Sort by createdAt (oldest first) for chronological scoring
        snapshots.sort((a, b) => a.createdAt - b.createdAt);
        return snapshots;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PredictionSnapshot] Load failed for ${region}/${marketId}: ${error.message}`);
        return [];
    }
}
/**
 * Load a single snapshot by hash.
 */
async function loadSnapshot(region, marketId, assessmentHash) {
    try {
        const db = admin.database();
        const path = `prediction_snapshots/${region}/${marketId}/${assessmentHash}`;
        const snapshot = await db.ref(path).once('value');
        const data = snapshot.val();
        if (!data || !isPredictionSnapshot(data)) {
            return null;
        }
        return data;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PredictionSnapshot] Load failed: ${error.message}`);
        return null;
    }
}
//# sourceMappingURL=prediction-snapshot.js.map