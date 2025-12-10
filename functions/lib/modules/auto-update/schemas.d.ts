/**
 * Zod Schemas for Structured Intelligence Data
 * Used for validation before accepting any auto-updates
 */
import { z } from 'zod';
export declare const ActorsSchema: z.ZodObject<{
    region: z.ZodString;
    lastUpdated: z.ZodString;
    leaders: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        role: z.ZodString;
        since: z.ZodOptional<z.ZodString>;
        faction: z.ZodOptional<z.ZodString>;
        influence: z.ZodEnum<["paramount", "very_high", "high", "medium_high", "medium", "low"]>;
        status: z.ZodString;
        notes: z.ZodOptional<z.ZodString>;
        country: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }, {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }>, "many">;
    elites: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        role: z.ZodString;
        faction: z.ZodOptional<z.ZodString>;
        influence: z.ZodEnum<["paramount", "very_high", "high", "medium_high", "medium", "low"]>;
        status: z.ZodString;
        notes: z.ZodOptional<z.ZodString>;
        country: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }, {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }>, "many">;
    factions: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        description: z.ZodString;
        keyMembers: z.ZodArray<z.ZodString, "many">;
        influence: z.ZodString;
        stance: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }, {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }>, "many">;
    institutions: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        fullName: z.ZodOptional<z.ZodString>;
        role: z.ZodString;
        head: z.ZodOptional<z.ZodString>;
        influence: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }, {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }>, "many">;
    externalActors: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        country: z.ZodString;
        relationship: z.ZodString;
        relevance: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }, {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }>, "many">;
    deceasedOrRemoved: z.ZodOptional<z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        formerRole: z.ZodString;
        status: z.ZodString;
        date: z.ZodString;
        notes: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }, {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }>, "many">>;
}, "strip", z.ZodTypeAny, {
    region?: string;
    lastUpdated?: string;
    leaders?: {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[];
    elites?: {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[];
    factions?: {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }[];
    institutions?: {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }[];
    externalActors?: {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }[];
    deceasedOrRemoved?: {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }[];
}, {
    region?: string;
    lastUpdated?: string;
    leaders?: {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[];
    elites?: {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[];
    factions?: {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }[];
    institutions?: {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }[];
    externalActors?: {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }[];
    deceasedOrRemoved?: {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }[];
}>;
export declare const BilateralActorsSchema: z.ZodObject<{
    region: z.ZodString;
    lastUpdated: z.ZodString;
    leaders: z.ZodRecord<z.ZodString, z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        role: z.ZodString;
        since: z.ZodOptional<z.ZodString>;
        faction: z.ZodOptional<z.ZodString>;
        influence: z.ZodEnum<["paramount", "very_high", "high", "medium_high", "medium", "low"]>;
        status: z.ZodString;
        notes: z.ZodOptional<z.ZodString>;
        country: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }, {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }>, "many">>;
    elites: z.ZodRecord<z.ZodString, z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        role: z.ZodString;
        faction: z.ZodOptional<z.ZodString>;
        influence: z.ZodEnum<["paramount", "very_high", "high", "medium_high", "medium", "low"]>;
        status: z.ZodString;
        notes: z.ZodOptional<z.ZodString>;
        country: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }, {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }>, "many">>;
    factions: z.ZodRecord<z.ZodString, z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        description: z.ZodString;
        keyMembers: z.ZodArray<z.ZodString, "many">;
        influence: z.ZodString;
        stance: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }, {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }>, "many">>;
    institutions: z.ZodRecord<z.ZodString, z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        fullName: z.ZodOptional<z.ZodString>;
        role: z.ZodString;
        head: z.ZodOptional<z.ZodString>;
        influence: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }, {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }>, "many">>;
    externalActors: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        country: z.ZodString;
        relationship: z.ZodString;
        relevance: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }, {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }>, "many">;
    deceasedOrRemoved: z.ZodOptional<z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        formerRole: z.ZodString;
        status: z.ZodString;
        date: z.ZodString;
        notes: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }, {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }>, "many">>;
}, "strip", z.ZodTypeAny, {
    region?: string;
    lastUpdated?: string;
    leaders?: Record<string, {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[]>;
    elites?: Record<string, {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[]>;
    factions?: Record<string, {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }[]>;
    institutions?: Record<string, {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }[]>;
    externalActors?: {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }[];
    deceasedOrRemoved?: {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }[];
}, {
    region?: string;
    lastUpdated?: string;
    leaders?: Record<string, {
        status?: string;
        country?: string;
        since?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[]>;
    elites?: Record<string, {
        status?: string;
        country?: string;
        name?: string;
        notes?: string;
        faction?: string;
        role?: string;
        influence?: "low" | "medium" | "high" | "very_high" | "paramount" | "medium_high";
    }[]>;
    factions?: Record<string, {
        description?: string;
        name?: string;
        stance?: string;
        influence?: string;
        keyMembers?: string[];
    }[]>;
    institutions?: Record<string, {
        name?: string;
        role?: string;
        influence?: string;
        fullName?: string;
        head?: string;
    }[]>;
    externalActors?: {
        country?: string;
        name?: string;
        relationship?: string;
        relevance?: string;
    }[];
    deceasedOrRemoved?: {
        status?: string;
        date?: string;
        name?: string;
        notes?: string;
        formerRole?: string;
    }[];
}>;
export declare const IndicatorsSchema: z.ZodObject<{
    region: z.ZodString;
    lastUpdated: z.ZodString;
    updateFrequency: z.ZodOptional<z.ZodString>;
    political: z.ZodRecord<z.ZodString, z.ZodObject<{
        score: z.ZodNumber;
        trend: z.ZodString;
        description: z.ZodString;
        factors: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>>;
    economic: z.ZodRecord<z.ZodString, z.ZodObject<{
        score: z.ZodNumber;
        trend: z.ZodString;
        description: z.ZodString;
        factors: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>>;
    military: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodObject<{
        score: z.ZodNumber;
        trend: z.ZodString;
        description: z.ZodString;
        factors: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>>>;
    security: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodObject<{
        score: z.ZodNumber;
        trend: z.ZodString;
        description: z.ZodString;
        factors: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>>>;
    composite: z.ZodRecord<z.ZodString, z.ZodObject<{
        score: z.ZodNumber;
        trend: z.ZodString;
        description: z.ZodString;
        factors: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>>;
}, "strip", z.ZodTypeAny, {
    military?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    economic?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    political?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    region?: string;
    lastUpdated?: string;
    security?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    updateFrequency?: string;
    composite?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
}, {
    military?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    economic?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    political?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    region?: string;
    lastUpdated?: string;
    security?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
    updateFrequency?: string;
    composite?: Record<string, {
        description?: string;
        score?: number;
        trend?: string;
        factors?: string[];
    }>;
}>;
export declare const TimelinesSchema: z.ZodObject<{
    region: z.ZodString;
    lastUpdated: z.ZodString;
    events: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        event: z.ZodString;
        category: z.ZodString;
        impact: z.ZodEnum<["critical", "high", "medium_high", "medium", "low"]>;
        ongoing: z.ZodOptional<z.ZodBoolean>;
        outcome: z.ZodOptional<z.ZodString>;
        tags: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        tags?: string[];
        event?: string;
        date?: string;
        ongoing?: boolean;
        category?: string;
        impact?: "low" | "medium" | "high" | "critical" | "medium_high";
        outcome?: string;
    }, {
        tags?: string[];
        event?: string;
        date?: string;
        ongoing?: boolean;
        category?: string;
        impact?: "low" | "medium" | "high" | "critical" | "medium_high";
        outcome?: string;
    }>, "many">;
    upcomingEvents: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        event: z.ZodString;
        category: z.ZodString;
        significance: z.ZodString;
        tags: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        tags?: string[];
        event?: string;
        date?: string;
        category?: string;
        significance?: string;
    }, {
        tags?: string[];
        event?: string;
        date?: string;
        category?: string;
        significance?: string;
    }>, "many">;
    periodicEvents: z.ZodArray<z.ZodObject<{
        frequency: z.ZodString;
        event: z.ZodString;
        typical_timing: z.ZodString;
        significance: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        event?: string;
        significance?: string;
        frequency?: string;
        typical_timing?: string;
    }, {
        event?: string;
        significance?: string;
        frequency?: string;
        typical_timing?: string;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    region?: string;
    lastUpdated?: string;
    events?: {
        tags?: string[];
        event?: string;
        date?: string;
        ongoing?: boolean;
        category?: string;
        impact?: "low" | "medium" | "high" | "critical" | "medium_high";
        outcome?: string;
    }[];
    upcomingEvents?: {
        tags?: string[];
        event?: string;
        date?: string;
        category?: string;
        significance?: string;
    }[];
    periodicEvents?: {
        event?: string;
        significance?: string;
        frequency?: string;
        typical_timing?: string;
    }[];
}, {
    region?: string;
    lastUpdated?: string;
    events?: {
        tags?: string[];
        event?: string;
        date?: string;
        ongoing?: boolean;
        category?: string;
        impact?: "low" | "medium" | "high" | "critical" | "medium_high";
        outcome?: string;
    }[];
    upcomingEvents?: {
        tags?: string[];
        event?: string;
        date?: string;
        category?: string;
        significance?: string;
    }[];
    periodicEvents?: {
        event?: string;
        significance?: string;
        frequency?: string;
        typical_timing?: string;
    }[];
}>;
export declare const ScenariosSchema: z.ZodObject<{
    region: z.ZodString;
    lastUpdated: z.ZodString;
    targetQuestion: z.ZodString;
    baseCase: z.ZodObject<{
        probability: z.ZodNumber;
        description: z.ZodString;
        assumptions: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        probability?: number;
        assumptions?: string[];
    }, {
        description?: string;
        probability?: number;
        assumptions?: string[];
    }>;
    bullCaseDrivers: z.ZodObject<{
        description: z.ZodString;
        drivers: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            currentProbability: z.ZodNumber;
            impactIfOccurs: z.ZodString;
            description: z.ZodString;
            indicators: z.ZodArray<z.ZodString, "many">;
            triggerEvents: z.ZodArray<z.ZodString, "many">;
        }, "strip", z.ZodTypeAny, {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }, {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }>, "many">;
        combinedBullProbability: z.ZodNumber;
        calculation: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        combinedBullProbability?: number;
        calculation?: string;
    }, {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        combinedBullProbability?: number;
        calculation?: string;
    }>;
    bearCaseDrivers: z.ZodObject<{
        description: z.ZodString;
        drivers: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            currentProbability: z.ZodNumber;
            impactIfOccurs: z.ZodString;
            description: z.ZodString;
            indicators: z.ZodArray<z.ZodString, "many">;
            triggerEvents: z.ZodArray<z.ZodString, "many">;
        }, "strip", z.ZodTypeAny, {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }, {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }>, "many">;
        combinedBearProbability: z.ZodNumber;
        calculation: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        calculation?: string;
        combinedBearProbability?: number;
    }, {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        calculation?: string;
        combinedBearProbability?: number;
    }>;
    scenarioMatrix: z.ZodArray<z.ZodObject<{
        scenario: z.ZodString;
        probability: z.ZodNumber;
        description: z.ZodString;
        stabilityScore: z.ZodOptional<z.ZodNumber>;
        escalationLevel: z.ZodOptional<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        probability?: number;
        scenario?: string;
        stabilityScore?: number;
        escalationLevel?: number;
    }, {
        description?: string;
        probability?: number;
        scenario?: string;
        stabilityScore?: number;
        escalationLevel?: number;
    }>, "many">;
    weightedProbability: z.ZodOptional<z.ZodObject<{
        calculation: z.ZodString;
        result: z.ZodUnion<[z.ZodNumber, z.ZodRecord<z.ZodString, z.ZodNumber>]>;
        explanation: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        result?: number | Record<string, number>;
        calculation?: string;
        explanation?: string;
    }, {
        result?: number | Record<string, number>;
        calculation?: string;
        explanation?: string;
    }>>;
    weightedStabilityScore: z.ZodOptional<z.ZodObject<{
        calculation: z.ZodString;
        result: z.ZodNumber;
        explanation: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        result?: number;
        calculation?: string;
        explanation?: string;
    }, {
        result?: number;
        calculation?: string;
        explanation?: string;
    }>>;
}, "strip", z.ZodTypeAny, {
    region?: string;
    lastUpdated?: string;
    targetQuestion?: string;
    baseCase?: {
        description?: string;
        probability?: number;
        assumptions?: string[];
    };
    bullCaseDrivers?: {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        combinedBullProbability?: number;
        calculation?: string;
    };
    bearCaseDrivers?: {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        calculation?: string;
        combinedBearProbability?: number;
    };
    scenarioMatrix?: {
        description?: string;
        probability?: number;
        scenario?: string;
        stabilityScore?: number;
        escalationLevel?: number;
    }[];
    weightedProbability?: {
        result?: number | Record<string, number>;
        calculation?: string;
        explanation?: string;
    };
    weightedStabilityScore?: {
        result?: number;
        calculation?: string;
        explanation?: string;
    };
}, {
    region?: string;
    lastUpdated?: string;
    targetQuestion?: string;
    baseCase?: {
        description?: string;
        probability?: number;
        assumptions?: string[];
    };
    bullCaseDrivers?: {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        combinedBullProbability?: number;
        calculation?: string;
    };
    bearCaseDrivers?: {
        description?: string;
        drivers?: {
            description?: string;
            name?: string;
            indicators?: string[];
            currentProbability?: number;
            impactIfOccurs?: string;
            triggerEvents?: string[];
        }[];
        calculation?: string;
        combinedBearProbability?: number;
    };
    scenarioMatrix?: {
        description?: string;
        probability?: number;
        scenario?: string;
        stabilityScore?: number;
        escalationLevel?: number;
    }[];
    weightedProbability?: {
        result?: number | Record<string, number>;
        calculation?: string;
        explanation?: string;
    };
    weightedStabilityScore?: {
        result?: number;
        calculation?: string;
        explanation?: string;
    };
}>;
export declare const OrganizationSchema: z.ZodObject<{
    organization: z.ZodString;
    lastUpdated: z.ZodString;
    identity: z.ZodObject<{
        fullName: z.ZodString;
        type: z.ZodString;
        primaryTheater: z.ZodString;
        ideology: z.ZodString;
        notes: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        type?: string;
        notes?: string;
        fullName?: string;
        primaryTheater?: string;
        ideology?: string;
    }, {
        type?: string;
        notes?: string;
        fullName?: string;
        primaryTheater?: string;
        ideology?: string;
    }>;
    leadership: z.ZodRecord<z.ZodString, z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        role: z.ZodString;
        location: z.ZodOptional<z.ZodString>;
        status: z.ZodString;
        influence: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        name?: string;
        role?: string;
        influence?: string;
        location?: string;
    }, {
        status?: string;
        name?: string;
        role?: string;
        influence?: string;
        location?: string;
    }>, "many">>;
    wings: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        description: z.ZodString;
        functions: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        name?: string;
        functions?: string[];
    }, {
        description?: string;
        name?: string;
        functions?: string[];
    }>, "many">;
    alliancesAndSupport: z.ZodArray<z.ZodObject<{
        partner: z.ZodString;
        type: z.ZodString;
        notes: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        type?: string;
        notes?: string;
        partner?: string;
    }, {
        type?: string;
        notes?: string;
        partner?: string;
    }>, "many">;
    capabilities: z.ZodRecord<z.ZodString, z.ZodAny>;
}, "strip", z.ZodTypeAny, {
    lastUpdated?: string;
    leadership?: Record<string, {
        status?: string;
        name?: string;
        role?: string;
        influence?: string;
        location?: string;
    }[]>;
    organization?: string;
    identity?: {
        type?: string;
        notes?: string;
        fullName?: string;
        primaryTheater?: string;
        ideology?: string;
    };
    wings?: {
        description?: string;
        name?: string;
        functions?: string[];
    }[];
    alliancesAndSupport?: {
        type?: string;
        notes?: string;
        partner?: string;
    }[];
    capabilities?: Record<string, any>;
}, {
    lastUpdated?: string;
    leadership?: Record<string, {
        status?: string;
        name?: string;
        role?: string;
        influence?: string;
        location?: string;
    }[]>;
    organization?: string;
    identity?: {
        type?: string;
        notes?: string;
        fullName?: string;
        primaryTheater?: string;
        ideology?: string;
    };
    wings?: {
        description?: string;
        name?: string;
        functions?: string[];
    }[];
    alliancesAndSupport?: {
        type?: string;
        notes?: string;
        partner?: string;
    }[];
    capabilities?: Record<string, any>;
}>;
export declare const PatchOperationSchema: z.ZodObject<{
    file: z.ZodString;
    operation: z.ZodEnum<["update", "append", "remove", "append_event", "update_indicator"]>;
    path: z.ZodString;
    oldValue: z.ZodOptional<z.ZodAny>;
    newValue: z.ZodAny;
    reason: z.ZodString;
    sources: z.ZodArray<z.ZodString, "many">;
    confidence: z.ZodEnum<["high", "medium", "low"]>;
    eventDate: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    confidence?: "low" | "medium" | "high";
    sources?: string[];
    path?: string;
    operation?: "remove" | "append" | "update" | "append_event" | "update_indicator";
    file?: string;
    newValue?: any;
    reason?: string;
    oldValue?: any;
    eventDate?: string;
}, {
    confidence?: "low" | "medium" | "high";
    sources?: string[];
    path?: string;
    operation?: "remove" | "append" | "update" | "append_event" | "update_indicator";
    file?: string;
    newValue?: any;
    reason?: string;
    oldValue?: any;
    eventDate?: string;
}>;
export declare const PatchBatchSchema: z.ZodObject<{
    region: z.ZodString;
    timestamp: z.ZodString;
    patches: z.ZodArray<z.ZodObject<{
        file: z.ZodString;
        operation: z.ZodEnum<["update", "append", "remove", "append_event", "update_indicator"]>;
        path: z.ZodString;
        oldValue: z.ZodOptional<z.ZodAny>;
        newValue: z.ZodAny;
        reason: z.ZodString;
        sources: z.ZodArray<z.ZodString, "many">;
        confidence: z.ZodEnum<["high", "medium", "low"]>;
        eventDate: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        confidence?: "low" | "medium" | "high";
        sources?: string[];
        path?: string;
        operation?: "remove" | "append" | "update" | "append_event" | "update_indicator";
        file?: string;
        newValue?: any;
        reason?: string;
        oldValue?: any;
        eventDate?: string;
    }, {
        confidence?: "low" | "medium" | "high";
        sources?: string[];
        path?: string;
        operation?: "remove" | "append" | "update" | "append_event" | "update_indicator";
        file?: string;
        newValue?: any;
        reason?: string;
        oldValue?: any;
        eventDate?: string;
    }>, "many">;
    overallConfidence: z.ZodEnum<["high", "medium", "low"]>;
}, "strip", z.ZodTypeAny, {
    region?: string;
    timestamp?: string;
    patches?: {
        confidence?: "low" | "medium" | "high";
        sources?: string[];
        path?: string;
        operation?: "remove" | "append" | "update" | "append_event" | "update_indicator";
        file?: string;
        newValue?: any;
        reason?: string;
        oldValue?: any;
        eventDate?: string;
    }[];
    overallConfidence?: "low" | "medium" | "high";
}, {
    region?: string;
    timestamp?: string;
    patches?: {
        confidence?: "low" | "medium" | "high";
        sources?: string[];
        path?: string;
        operation?: "remove" | "append" | "update" | "append_event" | "update_indicator";
        file?: string;
        newValue?: any;
        reason?: string;
        oldValue?: any;
        eventDate?: string;
    }[];
    overallConfidence?: "low" | "medium" | "high";
}>;
export declare function getSchemaForFile(filename: string): z.ZodSchema | null;
export declare function validateData(filename: string, data: unknown): {
    valid: boolean;
    errors?: string[];
};
//# sourceMappingURL=schemas.d.ts.map