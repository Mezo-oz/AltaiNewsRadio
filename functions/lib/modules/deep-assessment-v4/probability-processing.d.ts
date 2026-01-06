/**
 * PROBABILITY PROCESSING
 *
 * Clamping, dampening, and outcome inference.
 *
 * @version 4.4
 */
export declare function clampProbability(rawProbability: number, confidenceBand: [number, number] | null, breakConditionsMet: string[]): {
    clamped: number;
    wasApplied: boolean;
};
export declare function inferDominantOutcome(_bluf: string, probability: number, marketQuestion: string): 'YES' | 'NO';
export interface GreatPowerConflictInfo {
    isGreatPower: boolean;
    conflictType: 'nato_russia' | 'us_china' | 'nuclear' | 'general_great_power' | null;
    baseRateCap: number;
}
export declare function isGreatPowerConflictMarket(question: string): GreatPowerConflictInfo;
export interface DampeningResult {
    dampened: number;
    wasApplied: boolean;
    explanation: string;
}
export declare function dampenGreatPowerConfidence(rawProbability: number, conflictInfo: GreatPowerConflictInfo): DampeningResult;
//# sourceMappingURL=probability-processing.d.ts.map