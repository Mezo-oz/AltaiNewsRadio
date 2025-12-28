/**
 * V1 Probability Engine
 *
 * This is the ONLY place where market probability is mutated.
 *
 * V1 RULES:
 * - No learning
 * - No inference
 * - No recomputation
 * - Probability remains unchanged
 *
 * Purpose:
 * - Establish a canonical mutation boundary
 * - Enable deterministic pre/post snapshotting
 */
export declare function updateMarketProbability(params: {
    region: string;
    marketId: string;
    evidencePacketIds: string[];
    indicatorIds?: string[];
    runContextId: string;
    systemVersion: string;
}): Promise<{
    previousProbability: number;
    newProbability: number;
}>;
//# sourceMappingURL=updateMarketProbability.d.ts.map