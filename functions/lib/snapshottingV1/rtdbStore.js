"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pathForSnapshot = exports.pathForRunContext = exports.RTDBSnapshottingStore = void 0;
const firebase_admin_1 = __importDefault(require("firebase-admin"));
class RTDBSnapshottingStore {
    async createIfAbsent(path, value) {
        const ref = firebase_admin_1.default.database().ref(path);
        const result = await ref.transaction((current) => {
            // Create only if missing
            if (current === null)
                return value;
            // Abort (no overwrite)
            return; // undefined => abort transaction
        }, undefined, false);
        return { created: result.committed === true };
    }
}
exports.RTDBSnapshottingStore = RTDBSnapshottingStore;
const pathForRunContext = (runContextId) => `/run_contexts/${runContextId}`;
exports.pathForRunContext = pathForRunContext;
const pathForSnapshot = (marketId, bucket, snapshotId) => `/probability_snapshots/${marketId}/${bucket}/${snapshotId}`;
exports.pathForSnapshot = pathForSnapshot;
//# sourceMappingURL=rtdbStore.js.map