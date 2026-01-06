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

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import { WorldModelProposal } from './types-proposal';
import { ProposalStatus, isValidStatusTransition } from './types-enums';
import { writeAuditLog } from './audit-log';

// ═══════════════════════════════════════════════════════════════════════════════
// PATH HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

export function getProposalStoragePath(country: string, createdAt: string, proposalId: string): string {
  const date = new Date(createdAt);
  const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  return `world_model_proposals/${country}/${yearMonth}/${proposalId}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// WRITE OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

export async function writeProposal(proposal: WorldModelProposal): Promise<{
  success: boolean;
  path?: string;
  error?: string;
}> {
  try {
    const db = getDb();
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
    
    await writeAuditLog({
      proposalId: proposal.proposalId,
      timestamp: new Date().toISOString(),
      action: 'created',
      newStatus: 'proposed',
      notes: `Created from ${proposal.sourcePackets.length} source packet(s)`
    });
    
    logger.info(`[ProposalStorage] Created ${proposal.proposalId}`);
    return { success: true, path };
    
  } catch (error: any) {
    logger.error(`[ProposalStorage] Write failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

export async function updateProposalStatus(
  proposalPath: string,
  newStatus: ProposalStatus,
  changedBy: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const db = getDb();
    
    const snapshot = await db.ref(proposalPath).once('value');
    if (!snapshot.exists()) {
      return { success: false, error: `Proposal not found at ${proposalPath}` };
    }
    
    const proposal = snapshot.val() as WorldModelProposal;
    const currentStatus = proposal.status;
    
    if (proposal.locked) {
      return { success: false, error: `Proposal is locked (${proposal.lockedAt})` };
    }
    
    if (!isValidStatusTransition(currentStatus, newStatus)) {
      return { success: false, error: `Invalid transition: ${currentStatus} → ${newStatus}` };
    }
    
    const now = new Date().toISOString();
    await db.ref(proposalPath).update({
      status: newStatus,
      statusUpdatedAt: now,
      statusUpdatedBy: changedBy
    });
    
    await writeAuditLog({
      proposalId: proposal.proposalId,
      timestamp: now,
      action: 'status_changed',
      previousStatus: currentStatus,
      newStatus,
      changedBy,
      notes: `Status changed by ${changedBy}`
    });
    
    logger.info(`[ProposalStorage] ${proposal.proposalId}: ${currentStatus} → ${newStatus}`);
    return { success: true };
    
  } catch (error: any) {
    logger.error(`[ProposalStorage] Status update failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// READ OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getProposal(path: string): Promise<WorldModelProposal | null> {
  try {
    const db = getDb();
    const snapshot = await db.ref(path).once('value');
    return snapshot.exists() ? snapshot.val() as WorldModelProposal : null;
  } catch (error: any) {
    logger.error(`[ProposalStorage] Get failed: ${error.message}`);
    return null;
  }
}

export async function getProposalsByCountry(
  country: string,
  options: { limit?: number; status?: ProposalStatus } = {}
): Promise<WorldModelProposal[]> {
  try {
    const db = getDb();
    const basePath = `world_model_proposals/${country}`;
    
    const snapshot = await db.ref(basePath).once('value');
    if (!snapshot.exists()) return [];
    
    const proposals: WorldModelProposal[] = [];
    
    const processSnapshot = (snap: any) => {
      if (snap.hasChild('proposalId')) {
        const proposal = snap.val() as WorldModelProposal;
        if (!options.status || proposal.status === options.status) {
          proposals.push(proposal);
        }
      } else {
        snap.forEach((child: any) => processSnapshot(child));
      }
    };
    
    processSnapshot(snapshot);
    proposals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    return options.limit ? proposals.slice(0, options.limit) : proposals;
    
  } catch (error: any) {
    logger.error(`[ProposalStorage] Query failed: ${error.message}`);
    return [];
  }
}

export async function getPendingProposals(country?: string): Promise<WorldModelProposal[]> {
  try {
    const db = getDb();
    const basePath = country ? `world_model_proposals/${country}` : 'world_model_proposals';
    
    const snapshot = await db.ref(basePath).once('value');
    if (!snapshot.exists()) return [];
    
    const proposals: WorldModelProposal[] = [];
    
    const processSnapshot = (snap: any) => {
      if (snap.hasChild('proposalId')) {
        const proposal = snap.val() as WorldModelProposal;
        if (proposal.status === 'proposed' || proposal.status === 'approved') {
          proposals.push(proposal);
        }
      } else {
        snap.forEach((child: any) => processSnapshot(child));
      }
    };
    
    processSnapshot(snapshot);
    proposals.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    
    return proposals;
    
  } catch (error: any) {
    logger.error(`[ProposalStorage] Get pending failed: ${error.message}`);
    return [];
  }
}

export async function checkDuplicateProposal(country: string, contentHash: string): Promise<boolean> {
  try {
    const recentProposals = await getProposalsByCountry(country, { limit: 100 });
    return recentProposals.some(p => p.contentHash === contentHash);
  } catch {
    return false;
  }
}
