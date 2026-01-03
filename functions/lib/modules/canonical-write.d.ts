/**
 * Canonical OSINT Write Wrapper (MINIMAL)
 *
 * Purpose: Ensure packets go to osint_packets/{country}/{packetId}
 *
 * NOT included (out of scope):
 * - New schema requirements
 * - Content hashing / dedup
 * - Versioning
 * - New indexes
 *
 * @version 1.1.0 - Added source normalization at write time
 */
export interface WriteResult {
    success: boolean;
    path: string;
    error?: string;
}
/**
 * Write a packet to the canonical path: osint_packets/{country}/{packetId}
 *
 * Does NOT:
 * - Enforce schema (pass whatever fields you already have)
 * - Deduplicate (caller's responsibility)
 * - Add indexes
 *
 * DOES:
 * - Ensure timestamp exists (adds ts if missing)
 * - Coerce country to valid value
 * - Write to correct path
 */
export declare function writeCanonicalPacket(country: string, packetId: string, packet: Record<string, any>): Promise<WriteResult>;
/**
 * Check if a path is a known bad sink. Returns warning message if so.
 *
 * Known bad sinks:
 * - osint_packets/{region}/packets/{id}  (extra /packets/)
 * - osint_packets/telegram/{id}  (source used as country)
 */
export declare function checkForBadPath(path: string): string | null;
/**
 * Log warning if attempting to write to a known bad path.
 * Does NOT throw - just warns loudly.
 */
export declare function warnIfBadPath(path: string): void;
//# sourceMappingURL=canonical-write.d.ts.map