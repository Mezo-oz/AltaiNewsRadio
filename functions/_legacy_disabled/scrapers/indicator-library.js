// ============================================================
// INDICATOR LIBRARY - Military & Diplomatic Forecasting
// ============================================================
// 
// This library defines all indicator types used by AIE to
// produce stable, explainable forecasts.
//
// Each indicator has:
//   - type: Unique identifier
//   - category: Military, Diplomatic, Economic, Environmental
//   - direction: "escalation" (+) or "deescalation" (-)
//   - baseWeight: Default probability shift (0.01 to 0.35)
//   - description: Human-readable explanation
//   - examples: Sample evidence
// ============================================================

const INDICATOR_LIBRARY = {
  
  // ============================================================
  // MILITARY ESCALATION INDICATORS (+)
  // ============================================================
  
  force_buildup: {
    type: "force_buildup",
    category: "military",
    direction: "escalation",
    baseWeight: 0.15,
    minWeight: 0.10,
    maxWeight: 0.30,
    description: "Significant military force concentration or repositioning",
    examples: [
      "Battalion tactical groups (BTGs) moving to forward positions",
      "Artillery units deploying near front lines",
      "Armor concentrations detected via satellite",
      "Reserve units activated and deploying"
    ],
    scaleFactors: {
      small: 0.10,   // 1-2 BTGs or equivalent
      medium: 0.15,  // 3-5 BTGs
      large: 0.25,   // 6+ BTGs or division-level
      massive: 0.30  // Army-level repositioning
    }
  },
  
  logistics_activation: {
    type: "logistics_activation",
    category: "military",
    direction: "escalation",
    baseWeight: 0.10,
    minWeight: 0.05,
    maxWeight: 0.15,
    description: "Military supply chain intensification",
    examples: [
      "Fuel convoy movements increasing",
      "Ammunition pre-staging at forward depots",
      "Repair facilities activated near front",
      "Rail traffic surge on military lines"
    ]
  },
  
  isr_intensification: {
    type: "isr_intensification",
    category: "military",
    direction: "escalation",
    baseWeight: 0.07,
    minWeight: 0.05,
    maxWeight: 0.12,
    description: "Intelligence/Surveillance/Reconnaissance activity increase",
    examples: [
      "Drone swarm activity over target area",
      "Persistent UAV coverage",
      "Satellite tasking increase (Maxar/Planet data)",
      "SIGINT aircraft activity"
    ]
  },
  
  engineering_units: {
    type: "engineering_units",
    category: "military",
    direction: "escalation",
    baseWeight: 0.12,
    minWeight: 0.08,
    maxWeight: 0.18,
    description: "Combat engineering units forward deployment (major offensive flag)",
    examples: [
      "Bridge-laying equipment moving forward",
      "Mine-clearing vehicles deployed",
      "Pontoon bridges staged",
      "Engineering battalions activated"
    ]
  },
  
  medical_staging: {
    type: "medical_staging",
    category: "military",
    direction: "escalation",
    baseWeight: 0.10,
    minWeight: 0.05,
    maxWeight: 0.15,
    description: "Field medical infrastructure deployment",
    examples: [
      "Field hospitals erected near front",
      "Blood supply stockpiling",
      "Medical evacuation routes established",
      "Casualty collection points set up"
    ]
  },
  
  ammunition_stockpiling: {
    type: "ammunition_stockpiling",
    category: "military",
    direction: "escalation",
    baseWeight: 0.12,
    minWeight: 0.08,
    maxWeight: 0.20,
    description: "Large-scale ammunition pre-positioning",
    examples: [
      "Artillery shells at forward dumps",
      "Missile/rocket stockpiles growing",
      "Small arms ammunition distribution",
      "Fuel and ordnance combined staging"
    ]
  },
  
  communications_surge: {
    type: "communications_surge",
    category: "military",
    direction: "escalation",
    baseWeight: 0.05,
    minWeight: 0.03,
    maxWeight: 0.10,
    description: "Encrypted military communications activity increase",
    examples: [
      "Radio traffic surge",
      "New command post activation",
      "Satellite communication links established",
      "EW activity increase"
    ]
  },
  
  // ============================================================
  // MILITARY DE-ESCALATION INDICATORS (-)
  // ============================================================
  
  force_withdrawal: {
    type: "force_withdrawal",
    category: "military",
    direction: "deescalation",
    baseWeight: -0.15,
    minWeight: -0.30,
    maxWeight: -0.10,
    description: "Military forces pulling back from forward positions",
    examples: [
      "Units returning to garrison",
      "Artillery withdrawing from range",
      "Armor moving to rear areas",
      "Defensive posture adoption"
    ]
  },
  
  logistics_drawdown: {
    type: "logistics_drawdown",
    category: "military",
    direction: "deescalation",
    baseWeight: -0.08,
    minWeight: -0.15,
    maxWeight: -0.05,
    description: "Military supply operations reducing",
    examples: [
      "Forward depots emptying",
      "Fuel convoys decreasing",
      "Rail traffic normalizing",
      "Maintenance units standing down"
    ]
  },
  
  exhausted_forces: {
    type: "exhausted_forces",
    category: "military",
    direction: "deescalation",
    baseWeight: -0.15,
    minWeight: -0.25,
    maxWeight: -0.10,
    description: "Combat units depleted or combat-ineffective",
    examples: [
      "Units at 50% strength or below",
      "No reserve rotation available",
      "Artillery barrels worn/destroyed",
      "High casualty rates reported"
    ]
  },
  
  equipment_shortage: {
    type: "equipment_shortage",
    category: "military",
    direction: "deescalation",
    baseWeight: -0.10,
    minWeight: -0.20,
    maxWeight: -0.05,
    description: "Critical military equipment unavailable",
    examples: [
      "Tank/IFV losses not replaced",
      "Artillery ammunition rationing",
      "Air defense gaps",
      "Precision munitions depleted"
    ]
  },
  
  // ============================================================
  // POLITICAL/DIPLOMATIC ESCALATION INDICATORS (+)
  // ============================================================
  
  hardline_statement: {
    type: "hardline_statement",
    category: "diplomatic",
    direction: "escalation",
    baseWeight: 0.05,
    minWeight: 0.02,
    maxWeight: 0.10,
    description: "Aggressive political rhetoric from leadership",
    examples: [
      "Head of state threatens military action",
      "Red lines publicly stated",
      "Ultimatums issued",
      "War authorization discussions"
    ],
    scaleFactors: {
      minister: 0.03,
      defense_minister: 0.05,
      head_of_state: 0.08,
      formal_declaration: 0.10
    }
  },
  
  mobilization_signals: {
    type: "mobilization_signals",
    category: "diplomatic",
    direction: "escalation",
    baseWeight: 0.20,
    minWeight: 0.10,
    maxWeight: 0.35,
    description: "National mobilization indicators",
    examples: [
      "Reserve call-ups announced",
      "Draft expansion",
      "War economy measures",
      "Martial law discussions"
    ]
  },
  
  alliance_activation: {
    type: "alliance_activation",
    category: "diplomatic",
    direction: "escalation",
    baseWeight: 0.12,
    minWeight: 0.08,
    maxWeight: 0.20,
    description: "Military alliance engagement",
    examples: [
      "NATO Article 5 discussions",
      "Mutual defense treaty activation",
      "Coalition forces deploying",
      "Allied military aid surge"
    ]
  },
  
  diplomatic_breakdown: {
    type: "diplomatic_breakdown",
    category: "diplomatic",
    direction: "escalation",
    baseWeight: 0.15,
    minWeight: 0.10,
    maxWeight: 0.25,
    description: "Collapse of diplomatic channels",
    examples: [
      "Ambassador recalled",
      "Embassy closures",
      "Talks suspended",
      "Back-channel communications cut"
    ]
  },
  
  sanctions_escalation: {
    type: "sanctions_escalation",
    category: "diplomatic",
    direction: "escalation",
    baseWeight: 0.05,
    minWeight: 0.03,
    maxWeight: 0.10,
    description: "Economic warfare intensification",
    examples: [
      "New sanctions packages announced",
      "Asset freezes expanded",
      "Trade embargoes",
      "SWIFT disconnection threats"
    ]
  },
  
  // ============================================================
  // POLITICAL/DIPLOMATIC DE-ESCALATION INDICATORS (-)
  // ============================================================
  
  peace_talks: {
    type: "peace_talks",
    category: "diplomatic",
    direction: "deescalation",
    baseWeight: -0.15,
    minWeight: -0.30,
    maxWeight: -0.10,
    description: "Active peace negotiations",
    examples: [
      "Delegation meetings scheduled",
      "Ceasefire negotiations underway",
      "Peace framework discussions",
      "Summit meetings announced"
    ]
  },
  
  ceasefire_signals: {
    type: "ceasefire_signals",
    category: "diplomatic",
    direction: "deescalation",
    baseWeight: -0.20,
    minWeight: -0.35,
    maxWeight: -0.10,
    description: "Ceasefire proposals or implementations",
    examples: [
      "Temporary ceasefire announced",
      "Humanitarian corridor established",
      "Prisoner exchange negotiations",
      "De-confliction agreements"
    ]
  },
  
  third_party_mediation: {
    type: "third_party_mediation",
    category: "diplomatic",
    direction: "deescalation",
    baseWeight: -0.10,
    minWeight: -0.20,
    maxWeight: -0.05,
    description: "External mediation efforts",
    examples: [
      "Turkey/Qatar/UAE mediation",
      "UN envoy involvement",
      "Vatican diplomatic efforts",
      "Regional power intervention"
    ]
  },
  
  softening_rhetoric: {
    type: "softening_rhetoric",
    category: "diplomatic",
    direction: "deescalation",
    baseWeight: -0.05,
    minWeight: -0.10,
    maxWeight: -0.03,
    description: "Conciliatory public statements",
    examples: [
      "Leaders express willingness to talk",
      "Red lines softened",
      "Preconditions dropped",
      "Mutual acknowledgment of concerns"
    ]
  },
  
  domestic_pressure: {
    type: "domestic_pressure",
    category: "diplomatic",
    direction: "deescalation",
    baseWeight: -0.08,
    minWeight: -0.15,
    maxWeight: -0.05,
    description: "Internal political pressure against escalation",
    examples: [
      "Anti-war protests",
      "Parliamentary opposition",
      "Elite defections",
      "Economic concerns voiced"
    ]
  },
  
  // ============================================================
  // ENVIRONMENTAL INDICATORS
  // ============================================================
  
  weather_favorable: {
    type: "weather_favorable",
    category: "environmental",
    direction: "escalation",
    baseWeight: 0.05,
    minWeight: 0.03,
    maxWeight: 0.08,
    description: "Weather conditions favor military operations",
    examples: [
      "Ground frozen (end of Rasputitsa)",
      "Clear skies for air operations",
      "Low mud index",
      "Optimal temperature range"
    ]
  },
  
  weather_unfavorable: {
    type: "weather_unfavorable",
    category: "environmental",
    direction: "deescalation",
    baseWeight: -0.08,
    minWeight: -0.15,
    maxWeight: -0.05,
    description: "Weather conditions impede military operations",
    examples: [
      "Rasputitsa (mud season)",
      "Heavy rain/flooding",
      "Extreme cold",
      "Sandstorms (Middle East)",
      "Cloud cover blocking UAV/air"
    ]
  },
  
  terrain_advantage: {
    type: "terrain_advantage",
    category: "environmental",
    direction: "escalation",
    baseWeight: 0.05,
    minWeight: 0.03,
    maxWeight: 0.10,
    description: "Geographic/terrain factors favor offense",
    examples: [
      "River crossing capability established",
      "High ground secured",
      "Urban area surrounded",
      "Supply lines secured"
    ]
  },
  
  // ============================================================
  // ECONOMIC INDICATORS
  // ============================================================
  
  economic_strain: {
    type: "economic_strain",
    category: "economic",
    direction: "deescalation",
    baseWeight: -0.08,
    minWeight: -0.15,
    maxWeight: -0.05,
    description: "Economic factors limiting military capability",
    examples: [
      "Currency collapse",
      "Sanctions impact visible",
      "Defense budget constraints",
      "Industrial capacity issues"
    ]
  },
  
  war_economy: {
    type: "war_economy",
    category: "economic",
    direction: "escalation",
    baseWeight: 0.10,
    minWeight: 0.05,
    maxWeight: 0.15,
    description: "Economy shifting to war footing",
    examples: [
      "Defense spending surge",
      "Industrial mobilization",
      "Consumer goods sacrificed",
      "War bonds issued"
    ]
  },
  
  external_support: {
    type: "external_support",
    category: "economic",
    direction: "escalation",
    baseWeight: 0.08,
    minWeight: 0.05,
    maxWeight: 0.15,
    description: "Foreign military/economic aid received",
    examples: [
      "Weapons shipments arriving",
      "Financial aid packages",
      "Training missions",
      "Intelligence sharing"
    ]
  }
};

// ============================================================
// MARKET TYPE TEMPLATES
// Maps market categories to relevant indicator types
// ============================================================

const MARKET_INDICATOR_TEMPLATES = {
  
  military_offensive: {
    name: "Military Offensive",
    description: "Markets about military attacks, offensives, or operations",
    relevantIndicators: [
      "force_buildup",
      "logistics_activation", 
      "isr_intensification",
      "engineering_units",
      "medical_staging",
      "ammunition_stockpiling",
      "weather_favorable",
      "weather_unfavorable",
      "exhausted_forces",
      "equipment_shortage"
    ],
    examples: [
      "Will Russia launch offensive by...",
      "Will Ukraine recapture...",
      "Will IDF conduct ground operation in..."
    ]
  },
  
  territorial_control: {
    name: "Territorial Control",
    description: "Markets about capturing/holding specific territory",
    relevantIndicators: [
      "force_buildup",
      "force_withdrawal",
      "logistics_activation",
      "exhausted_forces",
      "terrain_advantage",
      "weather_favorable",
      "weather_unfavorable"
    ],
    examples: [
      "Will X control Y city by...",
      "Will frontline reach...",
      "Will territory be captured..."
    ]
  },
  
  ceasefire_peace: {
    name: "Ceasefire/Peace",
    description: "Markets about ceasefires, peace deals, negotiations",
    relevantIndicators: [
      "peace_talks",
      "ceasefire_signals",
      "third_party_mediation",
      "softening_rhetoric",
      "hardline_statement",
      "diplomatic_breakdown",
      "domestic_pressure",
      "exhausted_forces"
    ],
    examples: [
      "Will ceasefire be reached...",
      "Will peace deal be signed...",
      "Will talks succeed..."
    ]
  },
  
  escalation_event: {
    name: "Escalation Event",
    description: "Markets about specific escalation scenarios",
    relevantIndicators: [
      "hardline_statement",
      "mobilization_signals",
      "alliance_activation",
      "diplomatic_breakdown",
      "sanctions_escalation",
      "force_buildup",
      "peace_talks",
      "third_party_mediation"
    ],
    examples: [
      "Will NATO intervene...",
      "Will nuclear weapons be used...",
      "Will X country enter war..."
    ]
  },
  
  political_outcome: {
    name: "Political Outcome",
    description: "Markets about political decisions, elections, leadership",
    relevantIndicators: [
      "hardline_statement",
      "softening_rhetoric",
      "domestic_pressure",
      "mobilization_signals",
      "economic_strain",
      "peace_talks"
    ],
    examples: [
      "Will leader X remain in power...",
      "Will country X join alliance...",
      "Will sanctions be lifted..."
    ]
  }
};

// ============================================================
// REGION-SPECIFIC DEFAULTS
// Pre-configured indicators for each region
// ============================================================

const REGION_DEFAULTS = {
  ukraine: {
    defaultIndicators: [
      "force_buildup",
      "logistics_activation",
      "weather_favorable",
      "weather_unfavorable",
      "exhausted_forces",
      "external_support",
      "peace_talks"
    ],
    weatherSeasons: {
      rasputitsa_spring: { months: [3, 4, 5], indicator: "weather_unfavorable", weight: -0.12 },
      rasputitsa_fall: { months: [10, 11], indicator: "weather_unfavorable", weight: -0.10 },
      winter_frozen: { months: [12, 1, 2], indicator: "weather_favorable", weight: 0.05 }
    }
  },
  
  gaza: {
    defaultIndicators: [
      "force_buildup",
      "ceasefire_signals",
      "third_party_mediation",
      "domestic_pressure",
      "hardline_statement"
    ]
  },
  
  israel: {
    defaultIndicators: [
      "alliance_activation",
      "hardline_statement",
      "domestic_pressure",
      "third_party_mediation"
    ]
  },
  
  iran: {
    defaultIndicators: [
      "sanctions_escalation",
      "hardline_statement",
      "alliance_activation",
      "third_party_mediation",
      "isr_intensification"
    ]
  },
  
  china: {
    defaultIndicators: [
      "force_buildup",
      "hardline_statement",
      "economic_strain",
      "alliance_activation",
      "isr_intensification"
    ]
  },
  
  south_korea: {
    defaultIndicators: [
      "hardline_statement",
      "alliance_activation",
      "mobilization_signals",
      "diplomatic_breakdown"
    ]
  }
};

// Export for Node.js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    INDICATOR_LIBRARY,
    MARKET_INDICATOR_TEMPLATES,
    REGION_DEFAULTS
  };
}