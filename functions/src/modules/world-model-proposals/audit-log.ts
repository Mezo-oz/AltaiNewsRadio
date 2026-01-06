/**
 * WORLD MODEL - AUDIT LOG
 * 
 * Audit logging for proposal operations.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import { ProposalAuditLogEntry } from './types-proposal';

// ═══════════════════════════════════════════════════════════════════════════════
// WRITE
// ═══════════════════════════════════════════════════════════════════════════════

export async function writeAuditLog(entry: ProposalAuditLogEntry): Promise<void> {
  try {
    const db = getDb();
    const path = `world_model_audit_log/${entry.proposalId}/${Date.now()}`;
    await db.ref(path).set(entry);
  } catch (error: any) {
    logger.error(`[AuditLog] Failed to write: ${error.message}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// READ
// ═══════════════════════════════════════════════════════════════════════════════

export async function getProposalAuditLog(proposalId: string): Promise<ProposalAuditLogEntry[]> {
  try {
    const db = getDb();
    const path = `world_model_audit_log/${proposalId}`;
    
    const snapshot = await db.ref(path).orderByKey().once('value');
    if (!snapshot.exists()) {
      return [];
    }
    
    const entries: ProposalAuditLogEntry[] = [];
    snapshot.forEach((child: any) => {
      entries.push(child.val());
    });
    
    return entries;
    
  } catch (error: any) {
    logger.error(`[AuditLog] Failed to get log: ${error.message}`);
    return [];
  }
}

export async function getRecentAuditEntries(
  proposalId: string,
  limit: number = 10
): Promise<ProposalAuditLogEntry[]> {
  try {
    const db = getDb();
    const path = `world_model_audit_log/${proposalId}`;
    
    const snapshot = await db.ref(path)
      .orderByKey()
      .limitToLast(limit)
      .once('value');
    
    if (!snapshot.exists()) {
      return [];
    }
    
    const entries: ProposalAuditLogEntry[] = [];
    snapshot.forEach((child: any) => {
      entries.push(child.val());
    });
    
    return entries.reverse();
    
  } catch (error: any) {
    logger.error(`[AuditLog] Failed to get recent entries: ${error.message}`);
    return [];
  }
}
