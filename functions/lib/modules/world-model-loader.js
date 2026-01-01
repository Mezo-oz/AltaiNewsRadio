"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.NONSTATE_WORLD_MODELS = exports.CONFLICT_WORLD_MODELS = exports.REGIME_WORLD_MODELS = void 0;
exports.loadWorldModelForPhase2 = loadWorldModelForPhase2;
exports.formatWorldModelForPhase2Prompt = formatWorldModelForPhase2Prompt;
// ═══════════════════════════════════════════════════════════════════════════════
// REGIME WORLD MODELS (Embedded)
// ═══════════════════════════════════════════════════════════════════════════════
exports.REGIME_WORLD_MODELS = {
    authoritarian_personalist_leadership: {
        model_id: "authoritarian_personalist_leadership",
        applies_to: ["AUTHORITARIAN_PERSONALIST"],
        constraints: {
            decision_centralization: "high",
            succession_visibility: "low",
            elite_cohesion_required: true
        },
        stability_factors: [
            "Elite loyalty maintained through patronage",
            "Security services report directly to leader",
            "No viable alternative power center",
            "Public opposition alone insufficient for removal"
        ],
        break_conditions: [
            "Elite fracture (security/military splits)",
            "Decisive military defeat threatening regime survival",
            "Mass unrest combined with elite defection",
            "Incapacitating health event"
        ],
        notes_for_explanation: [
            "Leadership turnover is rare without elite fragmentation.",
            "Public dissent alone is usually insufficient to force removal.",
            "Succession is typically opaque until the moment of transition.",
            "The longer a personalist leader holds power, the more consolidated their position becomes."
        ]
    },
    party_state_succession: {
        model_id: "party_state_succession",
        applies_to: ["AUTHORITARIAN_PARTY_STATE"],
        constraints: {
            decision_centralization: "medium_high",
            succession_visibility: "managed",
            party_discipline_required: true
        },
        stability_factors: [
            "Party provides institutional continuity",
            "Norms exist for leadership transitions",
            "Multiple layers of elite buy-in",
            "Party legitimacy tied to stability narrative"
        ],
        break_conditions: [
            "Party schism at highest levels",
            "Severe economic shock threatening party legitimacy",
            "Ideological crisis undermining party narrative"
        ],
        notes_for_explanation: [
            "Party states have higher leadership survival than personalist regimes.",
            "The party provides a mechanism for managed succession that personalist regimes lack.",
            "Economic performance is more directly tied to regime legitimacy.",
            "Leadership changes, when they occur, are typically managed rather than chaotic."
        ]
    },
    theocratic_leadership: {
        model_id: "theocratic_leadership",
        applies_to: ["AUTHORITARIAN_THEOCRACY"],
        constraints: {
            decision_centralization: "high_but_clerical",
            succession_visibility: "clerical_council_controlled",
            religious_legitimacy_required: true
        },
        stability_factors: [
            "Religious legitimacy provides distinct authority source",
            "Clerical networks extend state reach",
            "Ideological commitment of core supporters",
            "Succession managed through religious institutions"
        ],
        break_conditions: [
            "Succession crisis when supreme leader dies/incapacitated",
            "Clerical elite split on ideological grounds",
            "Military/IRGC-equivalent breaks with clerical leadership"
        ],
        notes_for_explanation: [
            "Theocratic legitimacy provides resilience against purely political challenges.",
            "Succession is typically managed through designated religious bodies.",
            "Challenges to the regime are often framed as challenges to religion itself.",
            "Economic grievances alone rarely threaten theocratic systems."
        ]
    },
    hybrid_military_veto: {
        model_id: "hybrid_military_veto",
        applies_to: ["HYBRID_MILITARY_INFLUENCE"],
        constraints: {
            decision_centralization: "divided",
            military_redlines_exist: true,
            civilian_autonomy: "conditional"
        },
        stability_factors: [
            "Military serves as ultimate arbiter",
            "Civilian government operates within military-defined bounds",
            "Economic interests of military establishment",
            "Historical pattern of intervention creates expectations"
        ],
        break_conditions: [
            "Military intervention/coup",
            "Constitutional crisis forcing military choice",
            "Civilian government crosses military redlines",
            "Military splits between factions"
        ],
        notes_for_explanation: [
            "Civilian leaders operate within implicit military constraints.",
            "Elections occur but military retains veto over outcomes it finds unacceptable.",
            "Periods of civilian rule can end abruptly when redlines are crossed.",
            "Economic concessions to military are often the price of civilian governance."
        ]
    },
    institutional_democracy_elections: {
        model_id: "institutional_democracy_elections",
        applies_to: ["DEMOCRACY_INSTITUTIONAL"],
        constraints: {
            decision_centralization: "distributed",
            electoral_legitimacy_required: true,
            institutional_checks: "strong_independent"
        },
        stability_factors: [
            "Regular elections provide legitimate transition mechanism",
            "Independent judiciary constrains executive",
            "Opposition has legal path to power",
            "Free press provides accountability"
        ],
        break_conditions: [
            "Election loss",
            "Legal disqualification (conviction, impeachment)",
            "Health incapacity",
            "Voluntary resignation"
        ],
        notes_for_explanation: [
            "Leadership change occurs through predictable electoral processes.",
            "Incumbents have advantages but face genuine electoral risk.",
            "The timing of potential transitions is usually known in advance.",
            "Non-electoral removal requires extraordinary circumstances."
        ]
    },
    fragmented_state_dynamics: {
        model_id: "fragmented_state_dynamics",
        applies_to: ["FRAGMENTED_STATE"],
        constraints: {
            decision_centralization: "none_or_minimal",
            territorial_control: "contested",
            external_intervention: "common"
        },
        stability_factors: [
            "Stalemate between factions may create temporary equilibrium",
            "External patrons may enforce local ceasefires",
            "War exhaustion can reduce intensity"
        ],
        instability_factors: [
            "No legitimate central authority",
            "Multiple armed groups with incompatible goals",
            "External powers backing different factions"
        ],
        notes_for_explanation: [
            "Central government claims often do not reflect territorial reality.",
            "Ceasefires tend to be local and temporary.",
            "External patrons often have more influence than nominal government.",
            "Resolution requires either decisive military outcome or sustained international pressure."
        ]
    }
};
// ═══════════════════════════════════════════════════════════════════════════════
// CONFLICT WORLD MODELS (Embedded)
// ═══════════════════════════════════════════════════════════════════════════════
exports.CONFLICT_WORLD_MODELS = {
    ceasefire_durability: {
        model_id: "ceasefire_durability",
        applies_to: ["CEASEFIRE", "DIPLOMATIC"],
        durability_factors: {
            increases: [
                "Third-party monitoring/enforcement",
                "Clear demarcation lines",
                "Mutual exhaustion",
                "Economic incentives for peace"
            ],
            decreases: [
                "Unresolved core issues",
                "Spoiler groups outside agreement",
                "Asymmetric gains from fighting",
                "Weak enforcement mechanisms"
            ]
        },
        ceasefire_types: {
            tactical_pause: { durability: "very_low", duration: "days_to_weeks" },
            negotiated_ceasefire: { durability: "low_to_medium", duration: "weeks_to_months" },
            armistice: { durability: "medium", duration: "months_to_years" },
            frozen_conflict: { durability: "medium_high", duration: "years_to_decades" }
        },
        notes_for_explanation: [
            "Ceasefires without addressing underlying issues rarely become permanent peace.",
            "The first 30 days are highest risk for collapse.",
            "Third-party monitoring significantly increases durability.",
            "Spoiler groups outside the agreement are the most common cause of collapse."
        ]
    },
    military_mobilization: {
        model_id: "military_mobilization",
        applies_to: ["MILITARY_ACTION"],
        constraints: {
            political: ["Domestic political cost", "Elite support required", "Economic disruption"],
            military: ["Training pipeline capacity", "Equipment availability", "Unit cohesion"],
            timeline: "Mobilized forces often combat-ineffective for 3-6 months"
        },
        notes_for_explanation: [
            "Mobilization is a high-cost action that signals serious escalatory intent.",
            "The political costs often exceed military benefits in the short term.",
            "Mobilization is difficult to reverse without appearing weak.",
            "Partial mobilization often creates pressure for further escalation."
        ]
    },
    territorial_capture_dynamics: {
        model_id: "territorial_capture_dynamics",
        applies_to: ["MILITARY_ACTION", "TERRITORIAL"],
        capture_phases: {
            initial_assault: "hours_to_days",
            consolidation: "days_to_weeks",
            effective_control: "weeks_to_months"
        },
        urban_warfare: {
            casualty_multiplier: "3-5x",
            time_multiplier: "5-10x"
        },
        notes_for_explanation: [
            "Military capture and effective control are different timelines.",
            "Urban areas are force multipliers for defenders.",
            "Territorial gains in attritional warfare are measured in kilometers, not provinces.",
            "The defender can often choose whether to hold or trade space for time."
        ]
    },
    escalation_dynamics: {
        model_id: "escalation_dynamics",
        applies_to: ["MILITARY_ACTION", "DIPLOMATIC"],
        escalation_ladder: [
            "rhetorical_threats",
            "demonstrative_actions",
            "limited_coercion",
            "limited_military_action",
            "conventional_warfare",
            "total_war"
        ],
        de_escalation_factors: [
            "Clear off-ramps provided",
            "Back-channel communication",
            "Face-saving options",
            "War weariness"
        ],
        notes_for_explanation: [
            "Escalation is easier than de-escalation.",
            "Each escalatory step narrows future options.",
            "Off-ramps must preserve face for both sides.",
            "Nuclear thresholds are higher than often assumed but not infinite."
        ]
    },
    proxy_conflict_dynamics: {
        model_id: "proxy_conflict_dynamics",
        applies_to: ["MILITARY_ACTION", "DIPLOMATIC"],
        principal_agent_problems: [
            "Proxy pursues own agenda diverging from patron",
            "Proxy escalates beyond patron's comfort",
            "Proxy becomes liability rather than asset"
        ],
        notes_for_explanation: [
            "Proxy relationships provide deniability but not control.",
            "Patrons often cannot prevent proxy escalation.",
            "Success in proxy conflicts is often pyrrhic for patrons.",
            "Resolution requires addressing both local and patron-level incentives."
        ]
    }
};
// ═══════════════════════════════════════════════════════════════════════════════
// NON-STATE ACTOR WORLD MODELS (Embedded)
// ═══════════════════════════════════════════════════════════════════════════════
exports.NONSTATE_WORLD_MODELS = {
    insurgent_governing_authority: {
        model_id: "insurgent_governing_authority",
        applies_to: ["INSURGENT_GOVERNING"],
        example_groups: ["Hamas", "Hezbollah", "Taliban", "Houthis"],
        behavior_patterns: {
            violence_use: "strategic_and_selective",
            ceasefire_reliability: "higher_than_non_governing",
            negotiation_capacity: "present"
        },
        notes_for_explanation: [
            "Governing insurgents have more to lose from chaos than non-governing groups.",
            "Territory creates both capability and vulnerability.",
            "Ceasefires are more credible because group has address and assets.",
            "Leadership changes can significantly alter group behavior."
        ]
    },
    transnational_jihadist_network: {
        model_id: "transnational_jihadist_network",
        applies_to: ["JIHADIST_TRANSNATIONAL"],
        example_groups: ["ISIS/ISIL", "Al-Qaeda", "Al-Shabaab"],
        behavior_patterns: {
            violence_use: "opportunistic_and_spectacular",
            ceasefire_reliability: "near_zero",
            negotiation_capacity: "minimal_to_none"
        },
        organizational_structure: {
            core_leadership: "Small, hidden, provides strategic direction",
            regional_affiliates: "Semi-autonomous with global brand",
            inspired_actors: "No formal connection, ideologically motivated"
        },
        notes_for_explanation: [
            "Destruction of one affiliate does not eliminate network.",
            "Territorial control is opportunistic, not required for survival.",
            "Ideological motivation makes negotiation nearly impossible.",
            "Organization can go dormant and resurge."
        ]
    },
    insurgent_non_governing: {
        model_id: "insurgent_non_governing",
        applies_to: ["INSURGENT_NON_GOVERNING"],
        behavior_patterns: {
            violence_use: "frequent_and_attritional",
            ceasefire_reliability: "low",
            negotiation_capacity: "limited"
        },
        notes_for_explanation: [
            "Without territory, group has less to lose from continued conflict.",
            "Ceasefires are tactical opportunities, not strategic commitments.",
            "Leadership has less control over dispersed fighters.",
            "Group may splinter if political wing negotiates."
        ]
    },
    criminal_militia_dynamics: {
        model_id: "criminal_militia_dynamics",
        applies_to: ["CRIMINAL_MILITIA"],
        example_groups: ["Wagner Group", "Various Libyan militias"],
        behavior_patterns: {
            violence_use: "transactional_and_extractive",
            ceasefire_reliability: "very_low_unless_paid",
            loyalty: "to_highest_bidder"
        },
        notes_for_explanation: [
            "Economic motivation makes behavior more predictable but less controllable.",
            "Ceasefires only hold if economically advantageous.",
            "Loyalty shifts with payment - today's ally may be tomorrow's enemy.",
            "Violence is a business tool, not an end in itself."
        ]
    }
};
/**
 * Load appropriate world model based on archetype and market type
 */
function loadWorldModelForPhase2(archetype, marketType) {
    if (!archetype)
        return null;
    // Check regime models first
    for (const model of Object.values(exports.REGIME_WORLD_MODELS)) {
        if (model.applies_to.includes(archetype)) {
            return model;
        }
    }
    // Check non-state models
    for (const model of Object.values(exports.NONSTATE_WORLD_MODELS)) {
        if (model.applies_to.includes(archetype)) {
            return model;
        }
    }
    // Check conflict models by market type
    for (const model of Object.values(exports.CONFLICT_WORLD_MODELS)) {
        if (model.applies_to.includes(marketType)) {
            return model;
        }
    }
    return null;
}
/**
 * Format world model for Phase 2 prompt
 */
function formatWorldModelForPhase2Prompt(model) {
    if (!model) {
        return '[No structured world model available]';
    }
    const sections = [];
    sections.push(`WORLD MODEL: ${model.model_id}`);
    sections.push('─'.repeat(40));
    // Add constraints if present
    if (model.constraints) {
        sections.push('\nKEY CONSTRAINTS:');
        for (const [key, value] of Object.entries(model.constraints)) {
            if (typeof value === 'string') {
                sections.push(`• ${key.replace(/_/g, ' ')}: ${value}`);
            }
            else if (Array.isArray(value)) {
                sections.push(`• ${key.replace(/_/g, ' ')}: ${value.join('; ')}`);
            }
        }
    }
    // Add behavior patterns if present
    if (model.behavior_patterns) {
        sections.push('\nBEHAVIOR PATTERNS:');
        for (const [key, value] of Object.entries(model.behavior_patterns)) {
            sections.push(`• ${key.replace(/_/g, ' ')}: ${value}`);
        }
    }
    // Add stability factors if present
    if (model.stability_factors) {
        sections.push('\nSTABILITY FACTORS:');
        for (const factor of model.stability_factors) {
            sections.push(`• ${factor}`);
        }
    }
    // Add break conditions if present
    if (model.break_conditions) {
        sections.push('\nBREAK CONDITIONS:');
        for (const condition of model.break_conditions) {
            sections.push(`• ${condition}`);
        }
    }
    // Add explanation notes
    if (model.notes_for_explanation) {
        sections.push('\nKEY INSIGHTS FOR EXPLANATION:');
        for (const note of model.notes_for_explanation) {
            sections.push(`• ${note}`);
        }
    }
    return sections.join('\n');
}
// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (REGIME_WORLD_MODELS, CONFLICT_WORLD_MODELS, NONSTATE_WORLD_MODELS 
// are already exported at definition above)
// ═══════════════════════════════════════════════════════════════════════════════
//# sourceMappingURL=world-model-loader.js.map