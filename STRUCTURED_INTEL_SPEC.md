# AIE Structured Intelligence Integration Specification

## Overview

This document specifies the exact JSON schemas and integration points for structured intelligence data that will dramatically improve AIE's deep assessments.

---

## File Structure

```
/functions/src/data/
├── actors/
│   ├── russia.json
│   ├── ukraine.json
│   ├── china.json
│   ├── iran.json
│   ├── israel.json
│   └── gaza.json
├── indicators/
│   ├── russia.json
│   ├── ukraine.json
│   ├── china.json
│   ├── iran.json
│   ├── israel.json
│   └── gaza.json
├── timelines/
│   ├── russia.json
│   ├── ukraine.json
│   ├── china.json
│   ├── iran.json
│   ├── israel.json
│   └── gaza.json
└── scenarios/
    ├── russia.json
    ├── ukraine.json
    ├── china.json
    ├── iran.json
    ├── israel.json
    └── gaza.json
```

---

## 1. ACTORS SCHEMA

### Purpose
Constrain the LLM to only reference real, relevant actors. Prevents "Modi appearing in Putin assessment" problem.

### Schema: `actors/{region}.json`

```json
{
  "region": "russia",
  "lastUpdated": "2024-12-01",
  
  "leaders": [
    {
      "name": "Vladimir Putin",
      "role": "President",
      "since": "2000",
      "faction": "Siloviki",
      "influence": "supreme",
      "status": "secure",
      "notes": "Consolidated power since 2000, former FSB director"
    }
  ],
  
  "elites": [
    {
      "name": "Nikolai Patrushev",
      "role": "Security Council Secretary",
      "faction": "Siloviki",
      "influence": "very_high",
      "status": "stable",
      "loyaltyToPutin": "high",
      "notes": "Former FSB director, hardliner, key advisor on security"
    },
    {
      "name": "Sergei Shoigu",
      "role": "Former Defense Minister",
      "faction": "Military",
      "influence": "diminished",
      "status": "sidelined",
      "loyaltyToPutin": "medium",
      "notes": "Removed as DefMin May 2024, moved to Security Council"
    }
  ],
  
  "factions": [
    {
      "name": "Siloviki",
      "description": "Security services bloc (FSB, SVR, military intelligence)",
      "keyMembers": ["Patrushev", "Bortnikov", "Naryshkin"],
      "influence": "dominant",
      "stance": "hardline"
    },
    {
      "name": "Technocrats",
      "description": "Economic managers and administrators",
      "keyMembers": ["Mishustin", "Nabiullina", "Siluanov"],
      "influence": "moderate",
      "stance": "pragmatic"
    },
    {
      "name": "Nationalists",
      "description": "Ultra-nationalist war hawks",
      "keyMembers": ["Kadyrov", "Prigozhin (deceased)", "Strelkov (imprisoned)"],
      "influence": "volatile",
      "stance": "ultra-hardline"
    }
  ],
  
  "institutions": [
    {
      "name": "FSB",
      "fullName": "Federal Security Service",
      "role": "Domestic intelligence, counterintelligence",
      "head": "Alexander Bortnikov",
      "influence": "very_high"
    },
    {
      "name": "MoD",
      "fullName": "Ministry of Defense",
      "role": "Military operations",
      "head": "Andrei Belousov",
      "influence": "high",
      "notes": "Belousov appointed May 2024, economist background"
    }
  ],
  
  "externalActors": [
    {
      "name": "Xi Jinping",
      "country": "China",
      "relationship": "strategic_partner",
      "relevance": "Economic lifeline, diplomatic cover"
    },
    {
      "name": "Kim Jong Un",
      "country": "North Korea",
      "relationship": "military_supplier",
      "relevance": "Artillery ammunition, ballistic missiles"
    }
  ],
  
  "deceasedOrRemoved": [
    {
      "name": "Yevgeny Prigozhin",
      "formerRole": "Wagner Group founder",
      "status": "deceased",
      "date": "2023-08-23",
      "notes": "Killed in plane crash after Wagner mutiny"
    }
  ]
}
```

### Usage in Prompt
```
KEY ACTORS (Only reference these individuals and groups):
Leaders: Vladimir Putin (President, Siloviki, supreme influence)
Elites: Nikolai Patrushev (Security Council, Siloviki, very_high influence), ...
Factions: Siloviki (dominant), Technocrats (moderate), Nationalists (volatile)
Institutions: FSB (Bortnikov), MoD (Belousov), ...

DO NOT reference actors not in this list.
```

---

## 2. INDICATORS SCHEMA

### Purpose
Provide quantified risk factors and metrics for the LLM to reference, enabling data-driven assessments.

### Schema: `indicators/{region}.json`

```json
{
  "region": "russia",
  "lastUpdated": "2024-12-01",
  "updateFrequency": "weekly",
  
  "political": {
    "regimeStability": {
      "score": 0.75,
      "trend": "stable",
      "description": "Overall regime cohesion",
      "factors": ["Elite loyalty maintained", "No visible succession struggle", "Repression effective"]
    },
    "eliteDefectionRisk": {
      "score": 0.08,
      "trend": "stable",
      "description": "Probability of significant elite defection",
      "factors": ["Golden handcuffs effective", "Exit options limited by sanctions", "Examples made of dissenters"]
    },
    "factionTension": {
      "score": 0.25,
      "trend": "increasing",
      "description": "Inter-elite conflict level",
      "factors": ["Siloviki vs military blame game", "Resource competition", "Post-war positioning"]
    },
    "successionUncertainty": {
      "score": 0.15,
      "trend": "stable",
      "description": "Lack of clear succession mechanism",
      "factors": ["No designated successor", "Putin's health unknown", "Competing factions"]
    },
    "publicDissentRisk": {
      "score": 0.12,
      "trend": "stable",
      "description": "Risk of significant public protests",
      "factors": ["Repression effective", "War fatigue growing", "Economic pain muted so far"]
    },
    "regionalAutonomyPressure": {
      "score": 0.10,
      "trend": "stable",
      "description": "Pressure from regional governors",
      "factors": ["Ethnic minority regions stressed", "Resource extraction regions", "Border regions"]
    }
  },
  
  "economic": {
    "sanctionsImpact": {
      "score": 0.45,
      "trend": "increasing",
      "description": "Cumulative sanctions damage",
      "factors": ["Tech imports restricted", "Financial isolation", "Brain drain accelerating"]
    },
    "budgetStress": {
      "score": 0.35,
      "trend": "increasing",
      "description": "Fiscal sustainability concerns",
      "factors": ["Military spending 40% of budget", "Oil price dependency", "Reserve fund depletion"]
    },
    "capitalFlight": {
      "score": 0.40,
      "trend": "high",
      "description": "Wealth and talent exodus",
      "factors": ["IT sector exodus", "Wealthy relocating to UAE/Turkey", "Brain drain"]
    },
    "currencyStability": {
      "score": 0.55,
      "trend": "volatile",
      "description": "Ruble stability",
      "factors": ["Capital controls effective", "Oil revenues support", "Inflation elevated"]
    },
    "energyRevenueDependency": {
      "score": 0.70,
      "trend": "stable",
      "description": "Reliance on oil/gas exports",
      "factors": ["China/India buying discounted oil", "Gas revenues collapsed", "Price cap workarounds"]
    }
  },
  
  "military": {
    "warAttrition": {
      "score": 0.50,
      "trend": "increasing",
      "description": "Cumulative military losses",
      "factors": ["Equipment losses significant", "Trained personnel depleted", "Mobilization unpopular"]
    },
    "mobilizationProbability": {
      "score": 0.20,
      "trend": "stable",
      "description": "Likelihood of new mobilization wave",
      "factors": ["Political cost high", "Covert recruitment ongoing", "Contract soldiers preferred"]
    },
    "equipmentShortage": {
      "score": 0.45,
      "trend": "increasing",
      "description": "Military equipment sustainability",
      "factors": ["Tank production limited", "Precision munitions scarce", "Soviet stocks depleting"]
    },
    "commandCohesion": {
      "score": 0.60,
      "trend": "improving",
      "description": "Military leadership effectiveness",
      "factors": ["Gerasimov consolidated control", "Wagner eliminated", "Learning from failures"]
    },
    "nucleusEscalationRisk": {
      "score": 0.05,
      "trend": "stable",
      "description": "Probability of nuclear weapon use",
      "factors": ["Doctrine unclear", "Battlefield not desperate enough", "China restraint"]
    }
  },
  
  "security": {
    "internalSecurityControl": {
      "score": 0.85,
      "trend": "stable",
      "description": "FSB/Rosgvardia control over population",
      "factors": ["Surveillance extensive", "Opposition crushed", "Media controlled"]
    },
    "coupRisk": {
      "score": 0.03,
      "trend": "stable",
      "description": "Probability of military/elite coup",
      "factors": ["No coordination mechanism", "FSB penetration of military", "Mutual distrust among elites"]
    },
    "terrorismRisk": {
      "score": 0.15,
      "trend": "elevated",
      "description": "Domestic terrorism probability",
      "factors": ["ISIS-K attack March 2024", "Ukrainian operations", "Chechen tensions"]
    }
  },
  
  "composite": {
    "regimeCollapseRisk": {
      "score": 0.05,
      "trend": "stable",
      "calculation": "weighted average of political, economic, military factors",
      "description": "Overall probability of regime change within 12 months"
    },
    "putinRemovalProbability": {
      "score": 0.03,
      "trend": "stable",
      "timeframe": "2025",
      "calculation": "coup_risk * 0.3 + health_event * 0.3 + elite_defection * 0.2 + military_disaster * 0.2",
      "description": "Probability Putin leaves power by end of 2025"
    }
  }
}
```

### Usage in Prompt
```
QUANTIFIED RISK INDICATORS (as of 2024-12-01):

Political:
- Regime Stability: 75% (stable)
- Elite Defection Risk: 8% (stable)
- Faction Tension: 25% (↑ increasing)
- Succession Uncertainty: 15%
- Coup Risk: 3%

Economic:
- Sanctions Impact: 45% (↑ increasing)
- Budget Stress: 35% (↑ increasing)
- Capital Flight: 40% (high)

Military:
- War Attrition: 50% (↑ increasing)
- Mobilization Probability: 20%
- Equipment Shortage: 45% (↑ increasing)

COMPOSITE: Putin Removal Probability 2025: 3%

Reference these indicators in your assessment. Explain if your probability differs from composite.
```

---

## 3. TIMELINES SCHEMA

### Purpose
Anchor LLM reasoning to actual events, enable temporal reasoning.

### Schema: `timelines/{region}.json`

```json
{
  "region": "russia",
  "lastUpdated": "2024-12-01",
  
  "events": [
    {
      "date": "2022-02-24",
      "event": "Russia launches full-scale invasion of Ukraine",
      "category": "military",
      "impact": "critical",
      "ongoing": true,
      "tags": ["war", "invasion", "ukraine"]
    },
    {
      "date": "2022-09-21",
      "event": "Partial mobilization announced (300,000 troops)",
      "category": "military",
      "impact": "high",
      "outcome": "Triggered emigration wave, protests",
      "tags": ["mobilization", "domestic"]
    },
    {
      "date": "2023-06-24",
      "event": "Wagner Group mutiny",
      "category": "security",
      "impact": "critical",
      "outcome": "Prigozhin marched on Moscow, deal brokered, later killed",
      "tags": ["wagner", "prigozhin", "mutiny", "security"]
    },
    {
      "date": "2023-08-23",
      "event": "Prigozhin killed in plane crash",
      "category": "security",
      "impact": "high",
      "outcome": "Wagner decapitated, absorbed into MoD",
      "tags": ["prigozhin", "assassination", "wagner"]
    },
    {
      "date": "2024-03-17",
      "event": "Russian presidential election",
      "category": "political",
      "impact": "medium",
      "outcome": "Putin wins with 87%, no real competition",
      "tags": ["election", "putin"]
    },
    {
      "date": "2024-03-22",
      "event": "Crocus City Hall terrorist attack",
      "category": "security",
      "impact": "high",
      "outcome": "145 killed, ISIS-K claimed, regime blamed Ukraine",
      "tags": ["terrorism", "isis", "domestic"]
    },
    {
      "date": "2024-05-12",
      "event": "Shoigu removed as Defense Minister",
      "category": "political",
      "impact": "high",
      "outcome": "Belousov appointed, signals shift to economic war footing",
      "tags": ["shoigu", "belousov", "military", "reshuffle"]
    },
    {
      "date": "2024-08-06",
      "event": "Ukraine Kursk incursion begins",
      "category": "military",
      "impact": "high",
      "ongoing": true,
      "outcome": "First foreign occupation of Russian territory since WWII",
      "tags": ["kursk", "ukraine", "incursion", "territorial"]
    }
  ],
  
  "upcomingEvents": [
    {
      "date": "2025-05-09",
      "event": "Victory Day parade",
      "category": "political",
      "significance": "Key propaganda moment, watch for messaging shifts",
      "tags": ["victory_day", "propaganda"]
    },
    {
      "date": "2026-09-01",
      "event": "Duma elections",
      "category": "political",
      "significance": "Managed elections, but watch for faction positioning",
      "tags": ["election", "duma"]
    }
  ],
  
  "periodicEvents": [
    {
      "frequency": "annual",
      "event": "Federal Assembly address",
      "typical_timing": "February-March",
      "significance": "Major policy signals"
    },
    {
      "frequency": "annual",
      "event": "Direct Line with Putin",
      "typical_timing": "December",
      "significance": "Domestic messaging, grievance management"
    }
  ]
}
```

### Usage in Prompt
```
KEY EVENTS TIMELINE:
- 2022-02-24: Full-scale invasion of Ukraine (ongoing)
- 2022-09-21: Partial mobilization (300k troops)
- 2023-06-24: Wagner mutiny - Prigozhin marched on Moscow
- 2023-08-23: Prigozhin killed in plane crash
- 2024-03-17: Presidential election (Putin 87%)
- 2024-03-22: Crocus City Hall attack (145 killed)
- 2024-05-12: Shoigu removed, Belousov appointed DefMin
- 2024-08-06: Ukraine Kursk incursion (ongoing)

UPCOMING: 2025-05-09 Victory Day parade

Anchor your temporal reasoning to these events.
```

---

## 4. SCENARIOS SCHEMA

### Purpose
Provide structured scenario drivers for bull/bear case generation.

### Schema: `scenarios/{region}.json`

```json
{
  "region": "russia",
  "lastUpdated": "2024-12-01",
  "targetQuestion": "Putin ousted by end of 2025",
  
  "baseCase": {
    "probability": 0.03,
    "description": "Putin remains in power through 2025",
    "assumptions": [
      "War continues at current intensity",
      "No major military disaster",
      "Economic stress managed",
      "Elite loyalty maintained",
      "No health crisis"
    ]
  },
  
  "bullCaseDrivers": {
    "description": "Factors that would INCREASE probability of Putin removal",
    "drivers": [
      {
        "name": "Major military disaster",
        "currentProbability": 0.10,
        "impactIfOccurs": "+15-25%",
        "description": "Catastrophic defeat (e.g., Crimea falls, major encirclement)",
        "indicators": ["Rapid territorial losses", "Mass surrenders", "Command collapse"],
        "triggerEvents": ["Loss of Crimean bridge", "Kherson-scale retreat x3", "Black Sea Fleet destroyed"]
      },
      {
        "name": "Elite defection cascade",
        "currentProbability": 0.05,
        "impactIfOccurs": "+10-20%",
        "description": "Multiple senior figures publicly break with Putin",
        "indicators": ["Unusual elite travel", "Asset movements", "Family relocations"],
        "triggerEvents": ["Patrushev breaks", "Multiple governors resign", "Military commanders refuse orders"]
      },
      {
        "name": "Economic collapse",
        "currentProbability": 0.08,
        "impactIfOccurs": "+10-15%",
        "description": "Severe economic crisis causing social unrest",
        "indicators": ["Ruble crash >50%", "Hyperinflation", "Pension defaults"],
        "triggerEvents": ["Oil price crash below $40", "Complete SWIFT isolation", "China reduces support"]
      },
      {
        "name": "Health crisis",
        "currentProbability": 0.10,
        "impactIfOccurs": "+40-60%",
        "description": "Putin incapacitated by illness",
        "indicators": ["Unusual schedule gaps", "Reduced appearances", "Medical specialist visits"],
        "triggerEvents": ["Stroke", "Cancer progression", "Cardiac event"]
      },
      {
        "name": "Palace coup",
        "currentProbability": 0.03,
        "impactIfOccurs": "+80-100%",
        "description": "Coordinated elite action to remove Putin",
        "indicators": ["Elite coordination signals", "Security service splits", "Military positioning"],
        "triggerEvents": ["Siloviki consensus", "Praetorian guard turns", "FSB-military alliance"]
      }
    ],
    "combinedBullProbability": 0.12,
    "calculation": "P(removal) if any major driver triggers"
  },
  
  "bearCaseDrivers": {
    "description": "Factors that would DECREASE probability of Putin removal (strengthen his position)",
    "drivers": [
      {
        "name": "Military success",
        "currentProbability": 0.15,
        "impactIfOccurs": "-2%",
        "description": "Significant battlefield gains",
        "indicators": ["Territorial advances", "Ukrainian exhaustion", "Western support falters"],
        "triggerEvents": ["Major city captured", "Ukrainian defensive collapse", "Negotiated settlement favoring Russia"]
      },
      {
        "name": "Sanctions relief",
        "currentProbability": 0.05,
        "impactIfOccurs": "-1%",
        "description": "Western sanctions significantly reduced",
        "indicators": ["Diplomatic thaw", "Energy deals resume", "Financial access restored"],
        "triggerEvents": ["Trump administration policy shift", "EU breaks consensus", "India/China provide alternatives"]
      },
      {
        "name": "Opposition eliminated",
        "currentProbability": 0.80,
        "impactIfOccurs": "already priced in",
        "description": "Domestic opposition completely neutralized",
        "indicators": ["Navalny death", "Exile organizations ineffective", "No protest capacity"],
        "triggerEvents": ["Already occurred"]
      },
      {
        "name": "Succession managed",
        "currentProbability": 0.10,
        "impactIfOccurs": "-1%",
        "description": "Clear succession mechanism established",
        "indicators": ["Designated successor named", "Constitutional changes", "Power transfer rehearsed"],
        "triggerEvents": ["Constitutional amendment", "VP position created", "Public anointment"]
      }
    ],
    "combinedBearProbability": 0.85,
    "calculation": "P(Putin remains) given current trajectory"
  },
  
  "scenarioMatrix": [
    {
      "scenario": "Status Quo",
      "probability": 0.65,
      "description": "War grinds on, Putin maintains control, slow economic deterioration",
      "putinRemovalProb": 0.02
    },
    {
      "scenario": "Military Stalemate + Negotiation",
      "probability": 0.20,
      "description": "Frozen conflict, face-saving deal, Putin claims victory",
      "putinRemovalProb": 0.01
    },
    {
      "scenario": "Ukrainian Breakthrough",
      "probability": 0.08,
      "description": "Major Ukrainian gains, Russian military crisis",
      "putinRemovalProb": 0.15
    },
    {
      "scenario": "Russian Escalation Success",
      "probability": 0.05,
      "description": "Russia achieves war objectives through escalation",
      "putinRemovalProb": 0.01
    },
    {
      "scenario": "Black Swan (Health/Coup)",
      "probability": 0.02,
      "description": "Unexpected internal event removes Putin",
      "putinRemovalProb": 0.90
    }
  ],
  
  "weightedProbability": {
    "calculation": "Sum of (scenario_prob * putin_removal_prob)",
    "result": 0.034,
    "explanation": "~3.4% weighted probability of Putin removal by end 2025"
  }
}
```

### Usage in Prompt
```
SCENARIO ANALYSIS FRAMEWORK:

BULL CASE DRIVERS (would increase probability):
- Major military disaster: 10% chance, would add +15-25%
- Elite defection cascade: 5% chance, would add +10-20%  
- Economic collapse: 8% chance, would add +10-15%
- Health crisis: 10% chance, would add +40-60%
- Palace coup: 3% chance, would add +80-100%

BEAR CASE DRIVERS (would decrease probability):
- Military success: 15% chance, would subtract -2%
- Sanctions relief: 5% chance, would subtract -1%

SCENARIO MATRIX:
- Status Quo (65%): Putin removal ~2%
- Stalemate + Negotiation (20%): Putin removal ~1%
- Ukrainian Breakthrough (8%): Putin removal ~15%
- Russian Escalation (5%): Putin removal ~1%
- Black Swan (2%): Putin removal ~90%

WEIGHTED BASELINE: 3.4%

Your bull case should identify which drivers could trigger.
Your bear case should explain what maintains status quo.
Justify any deviation from the 3.4% weighted baseline.
```

---

## 5. INTEGRATION: Updated Deep Assessment Prompt

Here's how all the structured data gets injected:

```typescript
async function generateDeepAssessmentInternal(market: any, region: string, openai: any): Promise<any> {
  // Load structured data
  const actors = await loadActors(region);
  const indicators = await loadIndicators(region);
  const timeline = await loadTimeline(region);
  const scenarios = await loadScenarios(region, market.question);
  
  // Fetch relevant intel
  const intelPackets = await fetchIntelForAssessment(region, market.question, 15);
  
  const prompt = `You are AIE (Altai Intelligence Engine), an expert geopolitical forecasting analyst.
Provide a COMPREHENSIVE deep assessment using the structured intelligence data provided.

═══════════════════════════════════════════════════════════════════
MARKET QUESTION
═══════════════════════════════════════════════════════════════════
"${market.question}"
Region: ${region}
Polymarket Price: ${polyProb}% YES
Current AIE Assessment: ${aieProb}%

═══════════════════════════════════════════════════════════════════
KEY ACTORS (ONLY reference these - do not invent others)
═══════════════════════════════════════════════════════════════════
${formatActorsForPrompt(actors)}

═══════════════════════════════════════════════════════════════════
QUANTIFIED INDICATORS (as of ${indicators.lastUpdated})
═══════════════════════════════════════════════════════════════════
${formatIndicatorsForPrompt(indicators)}

═══════════════════════════════════════════════════════════════════
EVENT TIMELINE
═══════════════════════════════════════════════════════════════════
${formatTimelineForPrompt(timeline)}

═══════════════════════════════════════════════════════════════════
SCENARIO FRAMEWORK
═══════════════════════════════════════════════════════════════════
${formatScenariosForPrompt(scenarios)}

═══════════════════════════════════════════════════════════════════
RECENT INTELLIGENCE (${intelPackets.length} sources)
═══════════════════════════════════════════════════════════════════
${formatIntelForPrompt(intelPackets)}

═══════════════════════════════════════════════════════════════════
INSTRUCTIONS
═══════════════════════════════════════════════════════════════════
1. ONLY reference actors from the KEY ACTORS list
2. Reference specific indicators with their scores
3. Anchor reasoning to events from the timeline
4. Use the scenario framework to structure bull/bear cases
5. Explain any deviation from the weighted baseline probability
6. Weight intelligence by source reliability
7. Note any contradictions in the intelligence

Return JSON with your assessment...`;
```

---

## 6. REQUIRED REGIONS

Generate all files for these regions:

| Region | Focus |
|--------|-------|
| `russia` | Putin regime stability, war prosecution, internal politics |
| `ukraine` | War outcome, territorial control, Western support |
| `china` | Taiwan, Xi Jinping, US relations, economic trajectory |
| `iran` | Nuclear program, regime stability, regional influence |
| `israel` | Gaza war, domestic politics, regional security |
| `gaza` | Hamas, humanitarian situation, ceasefire prospects |

---

## 7. WHAT CHATGPT SHOULD GENERATE

Please generate the following files with real, accurate, current data:

### Priority 1 (Critical)
1. `actors/russia.json` - 15-20 key figures + factions + institutions
2. `indicators/russia.json` - All political/economic/military/security metrics
3. `timelines/russia.json` - Major events 2022-present + upcoming
4. `scenarios/russia.json` - Full scenario framework for regime stability questions

### Priority 2 (High)
5. `actors/ukraine.json`
6. `indicators/ukraine.json`
7. `timelines/ukraine.json`
8. `scenarios/ukraine.json` (focused on war outcomes)

### Priority 3 (Medium)
9-12. Same four files for `china`
13-16. Same four files for `iran`
17-20. Same four files for `israel`
21-24. Same four files for `gaza`

---

## 8. VALIDATION REQUIREMENTS

Each file must:
- Be valid JSON
- Follow the exact schema above
- Contain real, verifiable information
- Have `lastUpdated` field with current date
- Include sources/notes where appropriate
- Be internally consistent

---

## 9. UPDATE FREQUENCY

| Data Type | Recommended Update |
|-----------|-------------------|
| Actors | Monthly (unless major change) |
| Indicators | Weekly |
| Timelines | After each major event |
| Scenarios | Monthly or after major shifts |

---

This specification ensures ChatGPT generates data in exactly the format AIE needs for world-class assessments.
