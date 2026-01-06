"use strict";
/**
 * WORLD MODEL - PROPOSAL STORAGE
 *
 * Handles persistence of proposals to Firebase RTDB.
 *
 * STORAGE RULES:
 * - Proposals are IMMUTABLE once written (except status)
 * - No overwrites, no deletions
 * - Full audit trail maintained
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProposalStoragePath = getProposalStoragePath;
exports.writeProposal = writeProposal;
exports.updateProposalStatus = updateProposalStatus;
exports.getProposal = getProposal;
exports.getProposalsByCountry = getProposalsByCountry;
exports.getPendingProposals = getPendingProposals;
exports.checkDuplicateProposal = checkDuplicateProposal;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const types_enums_1 = require("./types-enums");
const audit_log_1 = require("./audit-log");
// ═══════════════════════════════════════════════════════════════════════════════
// PATH HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
function getProposalStoragePath(country, createdAt, proposalId) {
    const date = new Date(createdAt);
    const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    return `world_model_proposals/${country}/${yearMonth}/${proposalId}`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// WRITE OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════
async function writeProposal(proposal) {
    try {
        const db = (0, utils_1.getDb)();
        const path = getProposalStoragePath(proposal.country, proposal.createdAt, proposal.proposalId);
        const existingSnapshot = await db.ref(path).once('value');
        if (existingSnapshot.exists()) {
            return { success: false, error: `Proposal ${proposal.proposalId} already exists` };
        }
        if (proposal.status !== 'proposed') {
            return { success: false, error: 'New proposals must have status "proposed"' };
        }
        if (!proposal.preparedActions || proposal.preparedActions.length === 0) {
            return { success: false, error: 'Proposals must have at least one prepared action' };
        }
        await db.ref(path).set(proposal);
        await (0, audit_log_1.writeAuditLog)({
            proposalId: proposal.proposalId,
            timestamp: new Date().toISOString(),
            action: 'created',
            newStatus: 'proposed',
            notes: `Created from ${proposal.sourcePackets.length} source packet(s)`
        });
        firebase_functions_1.logger.info(`[ProposalStorage] Created ${proposal.proposalId}`);
        return { success: true, path };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ProposalStorage] Write failed: ${error.message}`);
        return { success: false, error: error.message };
    }
}
async function updateProposalStatus(proposalPath, newStatus, changedBy) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(proposalPath).once('value');
        if (!snapshot.exists()) {
            return { success: false, error: `Proposal not found at ${proposalPath}` };
        }
        const proposal = snapshot.val();
        const currentStatus = proposal.status;
        if (proposal.locked) {
            return { success: false, error: `Proposal is locked (${proposal.lockedAt})` };
        }
        if (!(0, types_enums_1.isValidStatusTransition)(currentStatus, newStatus)) {
            return { success: false, error: `Invalid transition: ${currentStatus} → ${newStatus}` };
        }
        const now = new Date().toISOString();
        await db.ref(proposalPath).update({
            status: newStatus,
            statusUpdatedAt: now,
            statusUpdatedBy: changedBy
        });
        await (0, audit_log_1.writeAuditLog)({
            proposalId: proposal.proposalId,
            timestamp: now,
            action: 'status_changed',
            previousStatus: currentStatus,
            newStatus,
            changedBy,
            notes: `Status changed by ${changedBy}`
        });
        firebase_functions_1.logger.info(`[ProposalStorage] ${proposal.proposalId}: ${currentStatus} → ${newStatus}`);
        return { success: true };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ProposalStorage] Status update failed: ${error.message}`);
        return { success: false, error: error.message };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// READ OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════
async function getProposal(path) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(path).once('value');
        return snapshot.exists() ? snapshot.val() : null;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ProposalStorage] Get failed: ${error.message}`);
        return null;
    }
}
async function getProposalsByCountry(country, options = {}) {
    try {
        const db = (0, utils_1.getDb)();
        const basePath = `world_model_proposals/${country}`;
        const snapshot = await db.ref(basePath).once('value');
        if (!snapshot.exists())
            return [];
        const proposals = [];
        const processSnapshot = (snap) => {
            if (snap.hasChild('proposalId')) {
                const proposal = snap.val();
                if (!options.status || proposal.status === options.status) {
                    proposals.push(proposal);
                }
            }
            else {
                snap.forEach((child) => processSnapshot(child));
            }
        };
        processSnapshot(snapshot);
        proposals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return options.limit ? proposals.slice(0, options.limit) : proposals;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ProposalStorage] Query failed: ${error.message}`);
        return [];
    }
}
async function getPendingProposals(country) {
    try {
        const db = (0, utils_1.getDb)();
        const basePath = country ? `world_model_proposals/${country}` : 'world_model_proposals';
        const snapshot = await db.ref(basePath).once('value');
        if (!snapshot.exists())
            return [];
        const proposals = [];
        const processSnapshot = (snap) => {
            if (snap.hasChild('proposalId')) {
                const proposal = snap.val();
                if (proposal.status === 'proposed' || proposal.status === 'approved') {
                    proposals.push(proposal);
                }
            }
            else {
                snap.forEach((child) => processSnapshot(child));
            }
        };
        processSnapshot(snapshot);
        proposals.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        return proposals;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ProposalStorage] Get pending failed: ${error.message}`);
        return [];
    }
}
async function checkDuplicateProposal(country, contentHash) {
    try {
        const recentProposals = await getProposalsByCountry(country, { limit: 100 });
        return recentProposals.some(p => p.contentHash === contentHash);
    }
    catch (_a) {
        return false;
    }
}
//# sourceMappingURL=proposal-storage.js.map