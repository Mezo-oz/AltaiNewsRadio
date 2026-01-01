/**
 * ARCHETYPE PRIORS — Structural Models for Geopolitical Actors
 *
 * State and non-state actor behavioral templates with confidence bands.
 *
 * @version 4.0
 */
export interface ConfidenceBand {
    baseline: [number, number];
    withMinorOsint?: [number, number];
    requiresBreakToExit: boolean;
    highVariance?: boolean;
    sensitiveToShocks?: boolean;
    wideUncertainty?: boolean;
}
export interface StateArchetype {
    volatility: 'very_low' | 'low' | 'medium' | 'medium_high' | 'high';
    leadershipSurvival?: {
        '1y': number;
        '2y': number;
    };
    incumbentSurvival?: {
        electionYear: number;
        nonElectionYear: number;
    };
    ceasefireDurability?: {
        shortTerm: number;
        longTerm: number;
    };
    defaultBehavior: string;
    breakConditions: string[];
    confidenceBand: ConfidenceBand;
}
export interface NonStateArchetype {
    volatility: 'medium' | 'high' | 'very_high';
    violenceIncentive: string;
    ceasefireReliability?: number;
    leadershipTurnover?: string;
    attackClaimProbability?: string;
    organizationalCohesion?: string;
    confidenceBand: ConfidenceBand;
    breakConditions: string[];
}
export declare const STATE_ARCHETYPES: Record<string, StateArchetype>;
export declare const NON_STATE_ARCHETYPES: Record<string, NonStateArchetype>;
export declare const ACTOR_ARCHETYPE_MAP: Record<string, string>;
export declare function getActorArchetype(actor: string | null): {
    found: boolean;
    archetype: string | null;
    source: 'state' | 'non_state' | 'mapped' | 'unknown';
    data: StateArchetype | NonStateArchetype | null;
};
export declare function getApplicablePrior(archetypeData: StateArchetype | NonStateArchetype | null, marketType: string): number | null;
//# sourceMappingURL=archetype-priors.d.ts.map