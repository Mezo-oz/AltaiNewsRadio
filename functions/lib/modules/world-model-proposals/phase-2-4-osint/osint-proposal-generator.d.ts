/**
 * PHASE 2.4 - OSINT PROPOSAL GENERATOR
 *
 * Generates world model proposals from synthetic structural OSINT packets.
 *
 * ⚠️ HARD CONSTRAINTS (ENFORCED):
 * - ONLY processes synthetic packets (packet.synthetic === true)
 * - ONLY processes STRUCTURAL_EVENT classification
 * - ONLY emits proposals to designated storage path
 * - NEVER triggers assessments
 * - NEVER mutates world models
 * - NEVER auto-applies proposals
 *
 * @version 2.4.0
 * @phase 2.4
 */
import { Phase24OsintPacket, Phase24GenerationResult } from './types';
/**
 * Generate unique proposal ID.
 * Format: "wm_prop_<timestamp>_<random>"
 */
export declare function generateProposalId(): string;
/**
 * Generate world model proposal from synthetic OSINT packet.
 *
 * ALL THREE GATES MUST PASS:
 * 1. packet.synthetic === true
 * 2. packet.classification === 'STRUCTURAL_EVENT'
 * 3. headline contains allow-listed keyword
 *
 * If any gate fails → returns silently (no error, no log spam)
 *
 * @param packet - Synthetic OSINT packet
 * @returns Generation result with proposal or skip reason
 */
export declare function generateWorldModelProposalFromOsint(packet: Phase24OsintPacket): Phase24GenerationResult;
/**
 * Validate packet structure before processing.
 * Returns error message or null if valid.
 */
export declare function validatePacket(packet: unknown): string | null;
//# sourceMappingURL=osint-proposal-generator.d.ts.map