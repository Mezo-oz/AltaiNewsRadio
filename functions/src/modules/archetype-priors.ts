/**
 * ARCHETYPE PRIORS — Structural Models for Geopolitical Actors
 * 
 * State and non-state actor behavioral templates with confidence bands.
 * 
 * @version 4.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface ConfidenceBand {
  baseline: [number, number];  // [min, max] as decimals (0.90 = 90%)
  withMinorOsint?: [number, number];
  requiresBreakToExit: boolean;
  highVariance?: boolean;
  sensitiveToShocks?: boolean;
  wideUncertainty?: boolean;
}

export interface StateArchetype {
  volatility: 'very_low' | 'low' | 'medium' | 'medium_high' | 'high';
  leadershipSurvival?: { '1y': number; '2y': number };
  incumbentSurvival?: { electionYear: number; nonElectionYear: number };
  ceasefireDurability?: { shortTerm: number; longTerm: number };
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

// ═══════════════════════════════════════════════════════════════════════════════
// STATE ARCHETYPES
// ═══════════════════════════════════════════════════════════════════════════════

export const STATE_ARCHETYPES: Record<string, StateArchetype> = {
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

export const NON_STATE_ARCHETYPES: Record<string, NonStateArchetype> = {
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

export const ACTOR_ARCHETYPE_MAP: Record<string, string> = {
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

export function getActorArchetype(actor: string | null): {
  found: boolean;
  archetype: string | null;
  source: 'state' | 'non_state' | 'mapped' | 'unknown';
  data: StateArchetype | NonStateArchetype | null;
} {
  if (!actor) {
    return { found: false, archetype: null, source: 'unknown', data: null };
  }

  // Check explicit mapping first
  const mappedArchetype = ACTOR_ARCHETYPE_MAP[actor];
  if (mappedArchetype) {
    if (STATE_ARCHETYPES[mappedArchetype]) {
      return { 
        found: true, 
        archetype: mappedArchetype, 
        source: 'mapped', 
        data: STATE_ARCHETYPES[mappedArchetype] 
      };
    }
    if (NON_STATE_ARCHETYPES[mappedArchetype]) {
      return { 
        found: true, 
        archetype: mappedArchetype, 
        source: 'mapped', 
        data: NON_STATE_ARCHETYPES[mappedArchetype] 
      };
    }
  }

  // Check if actor name matches archetype directly
  if (STATE_ARCHETYPES[actor]) {
    return { found: true, archetype: actor, source: 'state', data: STATE_ARCHETYPES[actor] };
  }
  if (NON_STATE_ARCHETYPES[actor]) {
    return { found: true, archetype: actor, source: 'non_state', data: NON_STATE_ARCHETYPES[actor] };
  }

  return { found: false, archetype: null, source: 'unknown', data: null };
}

export function getApplicablePrior(
  archetypeData: StateArchetype | NonStateArchetype | null,
  marketType: string
): number | null {
  if (!archetypeData) return null;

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
