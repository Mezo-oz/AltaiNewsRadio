/**
 * WORLD MODEL LOADER FOR V4
 *
 * Loads static, reusable world models for Phase 2 explanation depth.
 *
 * IMPORTANT: World models are used ONLY for explanation, NOT for probability.
 * They must:
 * - Be non-probabilistic
 * - Contain no current events
 * - Be reusable across regions
 * - Be used only for explanation and constraint framing
 *
 * TODO: Move to Firebase or external JSON files after V4 stabilizes
 */
export declare const REGIME_WORLD_MODELS: {
    authoritarian_personalist_leadership: {
        model_id: string;
        applies_to: string[];
        constraints: {
            decision_centralization: string;
            succession_visibility: string;
            elite_cohesion_required: boolean;
        };
        stability_factors: string[];
        break_conditions: string[];
        notes_for_explanation: string[];
    };
    party_state_succession: {
        model_id: string;
        applies_to: string[];
        constraints: {
            decision_centralization: string;
            succession_visibility: string;
            party_discipline_required: boolean;
        };
        stability_factors: string[];
        break_conditions: string[];
        notes_for_explanation: string[];
    };
    theocratic_leadership: {
        model_id: string;
        applies_to: string[];
        constraints: {
            decision_centralization: string;
            succession_visibility: string;
            religious_legitimacy_required: boolean;
        };
        stability_factors: string[];
        break_conditions: string[];
        notes_for_explanation: string[];
    };
    hybrid_military_veto: {
        model_id: string;
        applies_to: string[];
        constraints: {
            decision_centralization: string;
            military_redlines_exist: boolean;
            civilian_autonomy: string;
        };
        stability_factors: string[];
        break_conditions: string[];
        notes_for_explanation: string[];
    };
    institutional_democracy_elections: {
        model_id: string;
        applies_to: string[];
        constraints: {
            decision_centralization: string;
            electoral_legitimacy_required: boolean;
            institutional_checks: string;
        };
        stability_factors: string[];
        break_conditions: string[];
        notes_for_explanation: string[];
    };
    fragmented_state_dynamics: {
        model_id: string;
        applies_to: string[];
        constraints: {
            decision_centralization: string;
            territorial_control: string;
            external_intervention: string;
        };
        stability_factors: string[];
        instability_factors: string[];
        notes_for_explanation: string[];
    };
};
export declare const CONFLICT_WORLD_MODELS: {
    ceasefire_durability: {
        model_id: string;
        applies_to: string[];
        durability_factors: {
            increases: string[];
            decreases: string[];
        };
        ceasefire_types: {
            tactical_pause: {
                durability: string;
                duration: string;
            };
            negotiated_ceasefire: {
                durability: string;
                duration: string;
            };
            armistice: {
                durability: string;
                duration: string;
            };
            frozen_conflict: {
                durability: string;
                duration: string;
            };
        };
        notes_for_explanation: string[];
    };
    military_mobilization: {
        model_id: string;
        applies_to: string[];
        constraints: {
            political: string[];
            military: string[];
            timeline: string;
        };
        notes_for_explanation: string[];
    };
    territorial_capture_dynamics: {
        model_id: string;
        applies_to: string[];
        capture_phases: {
            initial_assault: string;
            consolidation: string;
            effective_control: string;
        };
        urban_warfare: {
            casualty_multiplier: string;
            time_multiplier: string;
        };
        notes_for_explanation: string[];
    };
    escalation_dynamics: {
        model_id: string;
        applies_to: string[];
        escalation_ladder: string[];
        de_escalation_factors: string[];
        notes_for_explanation: string[];
    };
    proxy_conflict_dynamics: {
        model_id: string;
        applies_to: string[];
        principal_agent_problems: string[];
        notes_for_explanation: string[];
    };
};
export declare const NONSTATE_WORLD_MODELS: {
    insurgent_governing_authority: {
        model_id: string;
        applies_to: string[];
        example_groups: string[];
        behavior_patterns: {
            violence_use: string;
            ceasefire_reliability: string;
            negotiation_capacity: string;
        };
        notes_for_explanation: string[];
    };
    transnational_jihadist_network: {
        model_id: string;
        applies_to: string[];
        example_groups: string[];
        behavior_patterns: {
            violence_use: string;
            ceasefire_reliability: string;
            negotiation_capacity: string;
        };
        organizational_structure: {
            core_leadership: string;
            regional_affiliates: string;
            inspired_actors: string;
        };
        notes_for_explanation: string[];
    };
    insurgent_non_governing: {
        model_id: string;
        applies_to: string[];
        behavior_patterns: {
            violence_use: string;
            ceasefire_reliability: string;
            negotiation_capacity: string;
        };
        notes_for_explanation: string[];
    };
    criminal_militia_dynamics: {
        model_id: string;
        applies_to: string[];
        example_groups: string[];
        behavior_patterns: {
            violence_use: string;
            ceasefire_reliability: string;
            loyalty: string;
        };
        notes_for_explanation: string[];
    };
};
export interface WorldModelForPhase2 {
    model_id: string;
    applies_to: string[];
    notes_for_explanation: string[];
    constraints?: Record<string, any>;
    behavior_patterns?: Record<string, any>;
    [key: string]: any;
}
/**
 * Load appropriate world model based on archetype and market type
 */
export declare function loadWorldModelForPhase2(archetype: string | null, marketType: string): WorldModelForPhase2 | null;
/**
 * Format world model for Phase 2 prompt
 */
export declare function formatWorldModelForPhase2Prompt(model: WorldModelForPhase2 | null): string;
//# sourceMappingURL=world-model-loader.d.ts.map