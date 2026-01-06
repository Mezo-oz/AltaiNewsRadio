"use strict";
/**
 * WORLD MODEL - AUDIT LOG
 *
 * Audit logging for proposal operations.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeAuditLog = writeAuditLog;
exports.getProposalAuditLog = getProposalAuditLog;
exports.getRecentAuditEntries = getRecentAuditEntries;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
// ═══════════════════════════════════════════════════════════════════════════════
// WRITE
// ═══════════════════════════════════════════════════════════════════════════════
async function writeAuditLog(entry) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `world_model_audit_log/${entry.proposalId}/${Date.now()}`;
        await db.ref(path).set(entry);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AuditLog] Failed to write: ${error.message}`);
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// READ
// ═══════════════════════════════════════════════════════════════════════════════
async function getProposalAuditLog(proposalId) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `world_model_audit_log/${proposalId}`;
        const snapshot = await db.ref(path).orderByKey().once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const entries = [];
        snapshot.forEach((child) => {
            entries.push(child.val());
        });
        return entries;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AuditLog] Failed to get log: ${error.message}`);
        return [];
    }
}
async function getRecentAuditEntries(proposalId, limit = 10) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `world_model_audit_log/${proposalId}`;
        const snapshot = await db.ref(path)
            .orderByKey()
            .limitToLast(limit)
            .once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const entries = [];
        snapshot.forEach((child) => {
            entries.push(child.val());
        });
        return entries.reverse();
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AuditLog] Failed to get recent entries: ${error.message}`);
        return [];
    }
}
//# sourceMappingURL=audit-log.js.map