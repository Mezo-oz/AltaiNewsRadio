"use strict";
/**
 * ARCHETYPE PRIORS — Structural Models for Geopolitical Actors
 *
 * State and non-state actor behavioral templates with confidence bands.
 *
 * @version 4.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACTOR_ARCHETYPE_MAP = exports.NON_STATE_ARCHETYPES = exports.STATE_ARCHETYPES = void 0;
exports.getActorArchetype = getActorArchetype;
exports.getApplicablePrior = getApplicablePrior;
// ═══════════════════════════════════════════════════════════════════════════════
// STATE ARCHETYPES
// ═══════════════════════════════════════════════════════════════════════════════
exports.STATE_ARCHETYPES = {
    AUTHORITARIAN_PERSONALIST: {
        volatility: 'low',
        leadershipSurvival: { '1y': 0.97, '2y': 0.94 },
        defaultBehavior: 'status_quo_preservation',
        breakConditions: [
            'elite fracture',
            'military defeat',
            'mass unrest + elite split',
            'incapacitating health event'
        ],
        confidenceBand: {
            baseline: [0.90, 0.99],
            withMinorOsint: [0.88, 0.98],
            requiresBreakToExit: true
        }
    },
    AUTHORITARIAN_PARTY_STATE: {
        volatility: 'very_low',
        leadershipSurvival: { '1y': 0.98, '2y': 0.96 },
        defaultBehavior: 'managed_continuity',
        breakConditions: [
            'party schism',
            'severe economic shock'
        ],
        confidenceBand: {
            baseline: [0.93, 0.995],
            withMinorOsint: [0.92, 0.99],
            requiresBreakToExit: true
        }
    },
    AUTHORITARIAN_THEOCRACY: {
        volatility: 'low',
        leadershipSurvival: { '1y': 0.96, '2y': 0.92 },
        defaultBehavior: 'repression_plus_proxy',
        breakConditions: [
            'succession crisis',
            'clerical elite split'
        ],
        confidenceBand: {
            baseline: [0.88, 0.98],
            withMinorOsint: [0.85, 0.96],
            requiresBreakToExit: true
        }
    },
    DEMOCRACY_INSTITUTIONAL: {
        volatility: 'medium',
        incumbentSurvival: { electionYear: 0.60, nonElectionYear: 0.90 },
        defaultBehavior: 'institutional_process',
        breakConditions: [
            'election loss',
            'legal disqualification',
            'health incapacity'
        ],
        confidenceBand: {
            baseline: [0.45, 0.75],
            requiresBreakToExit: false,
            highVariance: true
        }
    },
    HYBRID_MILITARY_INFLUENCE: {
        volatility: 'medium_high',
        leadershipSurvival: { '1y': 0.88, '2y': 0.78 },
        defaultBehavior: 'elite_bargaining',
        breakConditions: [
            'military intervention',
            'constitutional crisis'
        ],
        confidenceBand: {
            baseline: [0.70, 0.93],
            requiresBreakToExit: false,
            sensitiveToShocks: true
        }
    },
    FRAGMENTED_STATE: {
        volatility: 'high',
        ceasefireDurability: { shortTerm: 0.30, longTerm: 0.15 },
        defaultBehavior: 'localized_power_competition',
        breakConditions: [
            'external intervention',
            'faction collapse'
        ],
        confidenceBand: {
            baseline: [0.05, 0.50],
            requiresBreakToExit: false,
            wideUncertainty: true
        }
    }
};
// ═══════════════════════════════════════════════════════════════════════════════
// NON-STATE ARCHETYPES
// ═══════════════════════════════════════════════════════════════════════════════
exports.NON_STATE_ARCHETYPES = {
    INSURGENT_GOVERNING: {
        volatility: 'medium',
        violenceIncentive: 'strategic',
        ceasefireReliability: 0.40,
        leadershipTurnover: 'medium',
        confidenceBand: {
            baseline: [0.25, 0.55],
            requiresBreakToExit: false
        },
        breakConditions: [
            'leadership decapitation',
            'territorial loss',
            'external state pressure',
            'internal faction split'
        ]
    },
    INSURGENT_NON_GOVERNING: {
        volatility: 'high',
        violenceIncentive: 'high',
        ceasefireReliability: 0.20,
        leadershipTurnover: 'high',
        confidenceBand: {
            baseline: [0.10, 0.40],
            requiresBreakToExit: false
        },
        breakConditions: [
            'leadership elimination',
            'funding cutoff',
            'state crackdown',
            'absorption by rival group'
        ]
    },
    JIHADIST_TRANSNATIONAL: {
        volatility: 'very_high',
        violenceIncentive: 'opportunistic',
        attackClaimProbability: 'high',
        organizationalCohesion: 'low',
        confidenceBand: {
            baseline: [0.05, 0.35],
            requiresBreakToExit: false,
            wideUncertainty: true
        },
        breakConditions: [
            'core leadership killed',
            'caliphate collapse',
            'inter-group warfare',
            'mass defection'
        ]
    },
    CRIMINAL_MILITIA: {
        volatility: 'very_high',
        violenceIncentive: 'transactional',
        ceasefireReliability: 0.10,
        confidenceBand: {
            baseline: [0.05, 0.30],
            requiresBreakToExit: false,
            wideUncertainty: true
        },
        breakConditions: [
            'patron withdrawal',
            'leader arrest/death',
            'rival takeover',
            'state operation'
        ]
    }
};
// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR → ARCHETYPE MAPPING
// ═══════════════════════════════════════════════════════════════════════════════
exports.ACTOR_ARCHETYPE_MAP = {
    // States
    'Russia': 'AUTHORITARIAN_PERSONALIST',
    'China': 'AUTHORITARIAN_PARTY_STATE',
    'Iran': 'AUTHORITARIAN_THEOCRACY',
    'United States': 'DEMOCRACY_INSTITUTIONAL',
    'India': 'DEMOCRACY_INSTITUTIONAL',
    'Pakistan': 'HYBRID_MILITARY_INFLUENCE',
    'Sudan': 'FRAGMENTED_STATE',
    'Syria': 'FRAGMENTED_STATE',
    'Libya': 'FRAGMENTED_STATE',
    'Yemen': 'FRAGMENTED_STATE',
    'Israel': 'DEMOCRACY_INSTITUTIONAL',
    'Ukraine': 'DEMOCRACY_INSTITUTIONAL',
    'Turkey': 'HYBRID_MILITARY_INFLUENCE',
    'Egypt': 'HYBRID_MILITARY_INFLUENCE',
    'Saudi Arabia': 'AUTHORITARIAN_PERSONALIST',
    'North Korea': 'AUTHORITARIAN_PERSONALIST',
    'Belarus': 'AUTHORITARIAN_PERSONALIST',
    'Venezuela': 'AUTHORITARIAN_PERSONALIST',
    // Non-state actors
    'Hamas': 'INSURGENT_GOVERNING',
    'Houthis': 'INSURGENT_GOVERNING',
    'Taliban': 'INSURGENT_GOVERNING',
    'Hezbollah': 'INSURGENT_GOVERNING',
    'ISIS': 'JIHADIST_TRANSNATIONAL',
    'ISIL': 'JIHADIST_TRANSNATIONAL',
    'Al Qaeda': 'JIHADIST_TRANSNATIONAL',
    'Wagner': 'CRIMINAL_MILITIA',
};
// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
function getActorArchetype(actor) {
    if (!actor) {
        return { found: false, archetype: null, source: 'unknown', data: null };
    }
    // Check explicit mapping first
    const mappedArchetype = exports.ACTOR_ARCHETYPE_MAP[actor];
    if (mappedArchetype) {
        if (exports.STATE_ARCHETYPES[mappedArchetype]) {
            return {
                found: true,
                archetype: mappedArchetype,
                source: 'mapped',
                data: exports.STATE_ARCHETYPES[mappedArchetype]
            };
        }
        if (exports.NON_STATE_ARCHETYPES[mappedArchetype]) {
            return {
                found: true,
                archetype: mappedArchetype,
                source: 'mapped',
                data: exports.NON_STATE_ARCHETYPES[mappedArchetype]
            };
        }
    }
    // Check if actor name matches archetype directly
    if (exports.STATE_ARCHETYPES[actor]) {
        return { found: true, archetype: actor, source: 'state', data: exports.STATE_ARCHETYPES[actor] };
    }
    if (exports.NON_STATE_ARCHETYPES[actor]) {
        return { found: true, archetype: actor, source: 'non_state', data: exports.NON_STATE_ARCHETYPES[actor] };
    }
    return { found: false, archetype: null, source: 'unknown', data: null };
}
function getApplicablePrior(archetypeData, marketType) {
    if (!archetypeData)
        return null;
    // State archetypes
    if ('leadershipSurvival' in archetypeData && archetypeData.leadershipSurvival) {
        if (marketType === 'leadership_survival' || marketType === 'regime_change') {
            return archetypeData.leadershipSurvival['1y'];
        }
    }
    if ('incumbentSurvival' in archetypeData && archetypeData.incumbentSurvival) {
        if (marketType === 'election') {
            return archetypeData.incumbentSurvival.electionYear;
        }
        if (marketType === 'leadership_survival') {
            return archetypeData.incumbentSurvival.nonElectionYear;
        }
    }
    if ('ceasefireDurability' in archetypeData && archetypeData.ceasefireDurability) {
        if (marketType === 'ceasefire') {
            return archetypeData.ceasefireDurability.shortTerm;
        }
    }
    // Non-state archetypes
    if ('ceasefireReliability' in archetypeData && archetypeData.ceasefireReliability) {
        if (marketType === 'ceasefire') {
            return archetypeData.ceasefireReliability;
        }
    }
    return null;
}
//# sourceMappingURL=archetype-priors.js.map