/**
 * OSINT SIGNAL SYNTHESIS — V1.1 Pre-Prompt Layer
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * Structures raw OSINT into derived signals BEFORE the LLM sees them.
 *
 * Key constraints:
 *   - NO LLMs used here (deterministic only)
 *   - Max 3 derived signals per market
 *   - Never "high" confidence without ISW
 *   - Does not change probability
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export interface OsintPacket {
    id: string;
    source: string;
    sourceType: 'telegram' | 'twitter' | 'milblog' | 'local_media' | 'other';
    timestamp: number;
    region: string;
    text: string;
    actor?: string;
    claimType?: ClaimType;
    sentiment?: 'escalation' | 'de-escalation' | 'neutral' | 'uncertain';
    sourceBias?: string;
}
export type ClaimType = 'kinetic' | 'territorial' | 'mobilization' | 'diplomatic' | 'logistical' | 'signaling' | 'humanitarian' | 'other';
export type SignalDirection = 'escalation' | 'de-escalation' | 'negotiation_prep' | 'mobilization' | 'stalemate' | 'uncertainty';
export interface DerivedOsintSignal {
    id: string;
    signalType: SignalDirection;
    direction: SignalDirection;
    confidence: 'low' | 'medium';
    supportingSources: number;
    packetCount: number;
    independenceScore: number;
    timeWindowHours: number;
    region: string;
    actors: string[];
    implication: string;
    caveats: string[];
    createdAt: number;
}
export interface SynthesisConfig {
    timeWindowHours: number;
    minDistinctSources: number;
    minPacketCount: number;
    minIndependenceScore: number;
    maxSignalsPerMarket: number;
}
export interface SynthesisResult {
    signals: DerivedOsintSignal[];
    packetsProcessed: number;
    clustersFormed: number;
    clustersPromoted: number;
}
/**
 * Synthesize raw OSINT packets into derived signals.
 *
 * Called BEFORE Phase 1 prompt generation.
 * NO LLMs used — purely deterministic.
 */
export declare function synthesizeOsintSignals(packets: OsintPacket[], region: string, marketId: string, config?: Partial<SynthesisConfig>): SynthesisResult;
/**
 * Format derived signals for injection into Phase 1 prompt.
 */
export declare function formatSignalsForPrompt(signals: DerivedOsintSignal[]): string;
//# sourceMappingURL=index.d.ts.map