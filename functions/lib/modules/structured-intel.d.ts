/**
 * Structured Intelligence Data Loader
 *
 * Loads and formats actors, indicators, timelines, and scenarios
 * for injection into deep assessment prompts.
 */
export interface Actor {
    name: string;
    role: string;
    faction?: string;
    influence: 'supreme' | 'very_high' | 'high' | 'moderate' | 'low' | 'diminished';
    status?: string;
    loyaltyToPutin?: string;
    notes?: string;
}
export interface Faction {
    name: string;
    description: string;
    keyMembers: string[];
    influence: string;
    stance: string;
}
export interface Institution {
    name: string;
    fullName: string;
    role: string;
    head: string;
    influence: string;
    notes?: string;
}
export interface ActorData {
    region: string;
    lastUpdated: string;
    leaders: Actor[];
    elites: Actor[];
    factions: Faction[];
    institutions: Institution[];
    externalActors: any[];
    deceasedOrRemoved: any[];
}
export interface Indicator {
    score: number;
    trend: 'stable' | 'increasing' | 'decreasing' | 'volatile';
    description: string;
    factors?: string[];
}
export interface IndicatorData {
    region: string;
    lastUpdated: string;
    political: Record<string, Indicator>;
    economic: Record<string, Indicator>;
    military: Record<string, Indicator>;
    security: Record<string, Indicator>;
    composite: Record<string, Indicator & {
        calculation?: string;
        timeframe?: string;
    }>;
}
export interface TimelineEvent {
    date: string;
    event: string;
    category: string;
    impact: 'critical' | 'high' | 'medium' | 'low';
    outcome?: string;
    ongoing?: boolean;
    tags?: string[];
}
export interface TimelineData {
    region: string;
    lastUpdated: string;
    events: TimelineEvent[];
    upcomingEvents: any[];
    periodicEvents: any[];
}
export interface ScenarioDriver {
    name: string;
    currentProbability: number;
    impactIfOccurs: string;
    description: string;
    indicators: string[];
    triggerEvents: string[];
}
export interface ScenarioData {
    region: string;
    lastUpdated: string;
    targetQuestion: string;
    baseCase: {
        probability: number;
        description: string;
        assumptions: string[];
    };
    bullCaseDrivers: {
        description: string;
        drivers: ScenarioDriver[];
        combinedBullProbability: number;
    };
    bearCaseDrivers: {
        description: string;
        drivers: ScenarioDriver[];
        combinedBearProbability: number;
    };
    scenarioMatrix: any[];
    weightedProbability: {
        calculation: string;
        result: number;
        explanation: string;
    };
}
export declare function loadActors(region: string): ActorData | null;
export declare function loadIndicators(region: string): IndicatorData | null;
export declare function loadTimeline(region: string): TimelineData | null;
export declare function loadScenarios(region: string): ScenarioData | null;
export declare function formatActorsForPrompt(actors: ActorData | null): string;
export declare function formatIndicatorsForPrompt(indicators: IndicatorData | null): string;
export declare function formatTimelineForPrompt(timeline: TimelineData | null): string;
export declare function formatScenariosForPrompt(scenarios: ScenarioData | null): string;
export interface StructuredIntelligence {
    actors: ActorData | null;
    indicators: IndicatorData | null;
    timeline: TimelineData | null;
    scenarios: ScenarioData | null;
    formatted: {
        actors: string;
        indicators: string;
        timeline: string;
        scenarios: string;
    };
}
export declare function loadStructuredIntelligence(region: string): StructuredIntelligence;
declare const _default: {
    loadActors: typeof loadActors;
    loadIndicators: typeof loadIndicators;
    loadTimeline: typeof loadTimeline;
    loadScenarios: typeof loadScenarios;
    loadStructuredIntelligence: typeof loadStructuredIntelligence;
    formatActorsForPrompt: typeof formatActorsForPrompt;
    formatIndicatorsForPrompt: typeof formatIndicatorsForPrompt;
    formatTimelineForPrompt: typeof formatTimelineForPrompt;
    formatScenariosForPrompt: typeof formatScenariosForPrompt;
};
export default _default;
//# sourceMappingURL=structured-intel.d.ts.map