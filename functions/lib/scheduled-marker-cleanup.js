"use strict";
/**
 * SCHEDULED MARKER CLEANUP
 *
 * Runs daily to delete markers older than 7 days from RTDB /features.
 * This enforces the same TTL concept used client-side in useMarkers.ts.
 *
 * Schedule: Every day at 00:00 UTC
 *
 * @module functions/scheduled-marker-cleanup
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
exports.scheduledMarkerCleanup = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
// Initialize Firebase Admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// TTL: 7 days in milliseconds (matches editor-react/src/lib/config.ts)
const MARKER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * Daily cleanup of expired markers from RTDB /features
 * Runs at midnight UTC every day
 */
exports.scheduledMarkerCleanup = (0, scheduler_1.onSchedule)({
    schedule: '0 0 * * *', // Every day at 00:00 UTC
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60,
}, async () => {
    var _a, _b;
    const db = admin.database();
    const now = Date.now();
    const cutoff = now - MARKER_TTL_MS;
    firebase_functions_1.logger.info('[MarkerCleanup] Starting cleanup', {
        cutoffDate: new Date(cutoff).toISOString(),
        ttlDays: 7,
    });
    try {
        const snapshot = await db.ref('features').once('value');
        const features = snapshot.val() || {};
        let total = 0;
        let deletedCount = 0;
        const toDelete = [];
        for (const [id, feature] of Object.entries(features)) {
            total++;
            const f = feature;
            const createdAt = ((_a = f.properties) === null || _a === void 0 ? void 0 : _a.createdAt) ||
                ((_b = f.properties) === null || _b === void 0 ? void 0 : _b.timestamp) ||
                f.updatedAt ||
                0;
            if (createdAt < cutoff) {
                toDelete.push(id);
                const ageInDays = Math.floor((now - createdAt) / (24 * 60 * 60 * 1000));
                firebase_functions_1.logger.info('[MarkerCleanup] Marking for deletion', { id, ageInDays });
            }
        }
        if (toDelete.length > 0) {
            const updates = {};
            for (const id of toDelete) {
                updates[id] = null;
            }
            await db.ref('features').update(updates);
            deletedCount = toDelete.length;
            firebase_functions_1.logger.info('[MarkerCleanup] Deleted expired markers', { deletedCount });
        }
        firebase_functions_1.logger.info('[MarkerCleanup] Cleanup complete', {
            totalMarkers: total,
            deletedMarkers: deletedCount,
            remainingMarkers: total - deletedCount,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[MarkerCleanup] Error during cleanup', {
            message: error.message,
        });
        throw error;
    }
});
//# sourceMappingURL=scheduled-marker-cleanup.js.map