"use strict";
// functions/src/bridge/persistBridgeStatus.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistBridgeStatus = persistBridgeStatus;
const database_1 = require("firebase-admin/database");
/**
 * Persist bridge evaluation status for a region.
 *
 * Rules:
 * - Overwrites previous status
 * - No side effects beyond writing status
 * - Must never mutate intelligence or learning paths
 */
async function persistBridgeStatus(evaluation) {
    const db = (0, database_1.getDatabase)();
    const ref = db.ref(`/bridge/status/${evaluation.region}`);
    await ref.set(Object.assign(Object.assign({}, evaluation), { persistedAt: new Date().toISOString() }));
}
//# sourceMappingURL=persistBridgeStatus.js.map