/**
 * WORLD MODEL - AUDIT LOG
 *
 * Audit logging for proposal operations.
 *
 * @version 1.0.0
 */
import { ProposalAuditLogEntry } from './types-proposal';
export declare function writeAuditLog(entry: ProposalAuditLogEntry): Promise<void>;
export declare function getProposalAuditLog(proposalId: string): Promise<ProposalAuditLogEntry[]>;
export declare function getRecentAuditEntries(proposalId: string, limit?: number): Promise<ProposalAuditLogEntry[]>;
//# sourceMappingURL=audit-log.d.ts.map