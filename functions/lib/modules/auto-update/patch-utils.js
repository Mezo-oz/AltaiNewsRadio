"use strict";
/**
 * Patch Types and Utilities for Safe JSON Updates
 * Ensures atomic, auditable, reversible changes to structured intelligence data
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
exports.getValueAtPath = getValueAtPath;
exports.setValueAtPath = setValueAtPath;
exports.deepClone = deepClone;
exports.applyPatch = applyPatch;
exports.archiveVersion = archiveVersion;
exports.getPreviousVersion = getPreviousVersion;
exports.rollbackToVersion = rollbackToVersion;
exports.logUpdate = logUpdate;
exports.getUpdateLogs = getUpdateLogs;
exports.reviewUpdate = reviewUpdate;
exports.generatePatchBatchId = generatePatchBatchId;
exports.savePendingPatchBatch = savePendingPatchBatch;
exports.getPendingPatches = getPendingPatches;
exports.resolvePatchBatch = resolvePatchBatch;
const admin = __importStar(require("firebase-admin"));
// ============================================================================
// PATH UTILITIES
// ============================================================================
/**
 * Safely get a nested value from an object using a path string
 * e.g., "leaders[0].name" or "political.regimeStability.score"
 */
function getValueAtPath(obj, pathStr) {
    const parts = pathStr.split(/\.|\[|\]/).filter(Boolean);
    let current = obj;
    for (const part of parts) {
        if (current === undefined || current === null)
            return undefined;
        current = current[part];
    }
    return current;
}
/**
 * Safely set a nested value in an object using a path string
 */
function setValueAtPath(obj, pathStr, value) {
    const parts = pathStr.split(/\.|\[|\]/).filter(Boolean);
    let current = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];
        if (current[part] === undefined) {
            // Create array or object based on next part
            const nextPart = parts[i + 1];
            current[part] = /^\d+$/.test(nextPart) ? [] : {};
        }
        current = current[part];
    }
    current[parts[parts.length - 1]] = value;
}
/**
 * Deep clone an object
 */
function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}
// ============================================================================
// PATCH APPLICATION
// ============================================================================
/**
 * Apply a single patch operation to a JSON object
 */
function applyPatch(data, patch) {
    try {
        const cloned = deepClone(data);
        switch (patch.operation) {
            case 'update': {
                const currentValue = getValueAtPath(cloned, patch.path);
                if (patch.oldValue !== undefined && JSON.stringify(currentValue) !== JSON.stringify(patch.oldValue)) {
                    return {
                        success: false,
                        error: `Current value doesn't match expected oldValue. Expected: ${JSON.stringify(patch.oldValue)}, Got: ${JSON.stringify(currentValue)}`
                    };
                }
                setValueAtPath(cloned, patch.path, patch.newValue);
                break;
            }
            case 'append': {
                const arr = getValueAtPath(cloned, patch.path);
                if (!Array.isArray(arr)) {
                    return { success: false, error: `Path ${patch.path} is not an array` };
                }
                arr.push(patch.newValue);
                break;
            }
            case 'append_event': {
                // Special handling for timeline events
                const events = getValueAtPath(cloned, 'events');
                if (!Array.isArray(events)) {
                    return { success: false, error: 'events is not an array' };
                }
                // Insert in chronological order
                const newEvent = patch.newValue;
                const insertIndex = events.findIndex((e) => e.date > newEvent.date);
                if (insertIndex === -1) {
                    events.push(newEvent);
                }
                else {
                    events.splice(insertIndex, 0, newEvent);
                }
                break;
            }
            case 'update_indicator': {
                // Special handling for indicator updates
                const indicator = getValueAtPath(cloned, patch.path);
                if (!indicator || typeof indicator !== 'object') {
                    return { success: false, error: `Indicator at ${patch.path} not found` };
                }
                Object.assign(indicator, patch.newValue);
                break;
            }
            case 'remove': {
                const parts = patch.path.split(/\.|\[|\]/).filter(Boolean);
                const parentPath = parts.slice(0, -1).join('.');
                const key = parts[parts.length - 1];
                const parent = parentPath ? getValueAtPath(cloned, parentPath) : cloned;
                if (Array.isArray(parent)) {
                    parent.splice(parseInt(key), 1);
                }
                else if (parent && typeof parent === 'object') {
                    delete parent[key];
                }
                break;
            }
            default:
                return { success: false, error: `Unknown operation: ${patch.operation}` };
        }
        // Update lastUpdated field
        if (cloned.lastUpdated) {
            cloned.lastUpdated = new Date().toISOString().split('T')[0];
        }
        // Copy back to original
        Object.keys(data).forEach(k => delete data[k]);
        Object.assign(data, cloned);
        return { success: true };
    }
    catch (error) {
        return { success: false, error: `Patch application failed: ${error}` };
    }
}
// ============================================================================
// ARCHIVE & VERSIONING
// ============================================================================
const db = admin.firestore();
/**
 * Archive the current version of a file before applying updates
 */
async function archiveVersion(region, fileType, currentData) {
    const timestamp = new Date().toISOString();
    const archiveId = `${region}_${fileType}_${timestamp}`;
    await db.collection('data_archives').doc(archiveId).set({
        region,
        fileType,
        timestamp,
        data: currentData,
    });
    return archiveId;
}
/**
 * Get the previous version of a file
 */
async function getPreviousVersion(region, fileType) {
    const snapshot = await db.collection('data_archives')
        .where('region', '==', region)
        .where('fileType', '==', fileType)
        .orderBy('timestamp', 'desc')
        .limit(1)
        .get();
    if (snapshot.empty)
        return null;
    return snapshot.docs[0].data().data;
}
/**
 * Rollback to a previous version
 */
async function rollbackToVersion(archiveId) {
    var _a;
    const doc = await db.collection('data_archives').doc(archiveId).get();
    if (!doc.exists)
        return null;
    return (_a = doc.data()) === null || _a === void 0 ? void 0 : _a.data;
}
// ============================================================================
// UPDATE LOGGING
// ============================================================================
/**
 * Log an update for audit trail
 */
async function logUpdate(patch, region, status, error) {
    const logEntry = {
        id: `update_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date().toISOString(),
        region,
        file: patch.file,
        operation: patch.operation,
        path: patch.path,
        oldValue: patch.oldValue,
        newValue: patch.newValue,
        reason: patch.reason,
        sources: patch.sources,
        confidence: patch.confidence,
        status,
    };
    await db.collection('update_logs').doc(logEntry.id).set(Object.assign(Object.assign({}, logEntry), { error: error || null }));
    return logEntry.id;
}
/**
 * Get recent update logs for a region
 */
async function getUpdateLogs(region, limit = 50) {
    const snapshot = await db.collection('update_logs')
        .where('region', '==', region)
        .orderBy('timestamp', 'desc')
        .limit(limit)
        .get();
    return snapshot.docs.map(doc => doc.data());
}
/**
 * Mark an update as reviewed
 */
async function reviewUpdate(logId, reviewedBy, approved) {
    await db.collection('update_logs').doc(logId).update({
        status: approved ? 'applied' : 'rejected',
        reviewedBy,
        reviewedAt: new Date().toISOString(),
    });
}
// ============================================================================
// BATCH PROCESSING
// ============================================================================
/**
 * Generate a unique patch batch ID
 */
function generatePatchBatchId() {
    return `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}
/**
 * Save a pending patch batch for review
 */
async function savePendingPatchBatch(batch) {
    const batchId = generatePatchBatchId();
    await db.collection('pending_patches').doc(batchId).set(Object.assign(Object.assign({}, batch), { batchId, createdAt: new Date().toISOString(), status: 'pending' }));
    return batchId;
}
/**
 * Get all pending patch batches
 */
async function getPendingPatches() {
    const snapshot = await db.collection('pending_patches')
        .where('status', '==', 'pending')
        .orderBy('createdAt', 'desc')
        .get();
    return snapshot.docs.map(doc => doc.data());
}
/**
 * Approve or reject a pending patch batch
 */
async function resolvePatchBatch(batchId, approved, reviewedBy) {
    await db.collection('pending_patches').doc(batchId).update({
        status: approved ? 'approved' : 'rejected',
        reviewedBy,
        reviewedAt: new Date().toISOString(),
    });
}
//# sourceMappingURL=patch-utils.js.map