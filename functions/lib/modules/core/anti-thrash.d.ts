/**
 * ANTI-THRASH GUARDS
 *
 * FIX #3: Debounce proposal emission and skip retries.
 * Prevents OSINT bursts from spiking costs.
 *
 * @version 1.0.0
 */
export interface ThrottleConfig {
    maxProposalsPerPacket: number;
    skipRetryDebounceMinutes: number;
    proposalEmissionDebounceSeconds: number;
}
/**
 * Check if we can emit another proposal for this packet.
 * Returns false if cap reached.
 */
export declare function canEmitProposal(packetId: string): Promise<boolean>;
/**
 * Record that a proposal was emitted for this packet.
 */
export declare function recordProposalEmission(packetId: string): void;
/**
 * Get emission stats for a packet.
 */
export declare function getPacketEmissionStats(packetId: string): {
    count: number;
    capped: boolean;
};
/**
 * Check if skip retry is allowed for this country.
 * Uses RTDB lock with TTL.
 */
export declare function canTriggerSkipRetry(country: string): Promise<boolean>;
/**
 * Record that skip retry was triggered for this country.
 */
export declare function recordSkipRetryTrigger(country: string): Promise<void>;
/**
 * Clear skip retry lock (for testing or manual override).
 */
export declare function clearSkipRetryLock(country: string): Promise<void>;
/**
 * Detect if we're in a burst for this country.
 * Warnings are rate-limited to prevent log/Slack spam.
 */
export declare function detectBurst(country: string): boolean;
/**
 * Get current burst stats.
 */
export declare function getBurstStats(): Array<{
    country: string;
    rate: number;
}>;
//# sourceMappingURL=anti-thrash.d.ts.map