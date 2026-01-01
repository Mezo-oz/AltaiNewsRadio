/**
 * EVENT CLASSIFIER
 * 
 * Deterministic classification of market questions into event classes.
 * Event class determines which information blueprint is applied.
 * 
 * This classification is READ-ONLY context - it never influences probability.
 * 
 * @version 1.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// EXTENDED EVENT CLASSES (for narrative context)
// ═══════════════════════════════════════════════════════════════════════════════

export type NarrativeEventClass =
  // Conflict & Military
  | 'CEASEFIRE_OR_TRUCE_PROCESS'
  | 'MILITARY_OFFENSIVE'
  | 'TERRITORIAL_CAPTURE'
  | 'SIEGE_ENCIRCLEMENT'
  | 'GREAT_POWER_CONFLICT'
  | 'NUCLEAR_ESCALATION'
  | 'PROXY_WAR_DYNAMICS'
  | 'INSURGENCY_COUNTERINSURGENCY'
  
  // Political & Leadership
  | 'LEADERSHIP_SURVIVAL_AUTOCRAT'
  | 'LEADERSHIP_SURVIVAL_DEMOCRACY'
  | 'REGIME_CHANGE'
  | 'COUP_ATTEMPT'
  | 'ELECTION_OUTCOME'
  | 'CONSTITUTIONAL_CRISIS'
  
  // Diplomatic & International
  | 'ALLIANCE_MEMBERSHIP'
  | 'TREATY_AGREEMENT'
  | 'SANCTIONS_POLICY'
  | 'DIPLOMATIC_RECOGNITION'
  | 'MEDIATION_PROCESS'
  
  // Economic & Trade
  | 'COMMODITY_PRICE_MOVEMENT'
  | 'CURRENCY_CRISIS'
  | 'TRADE_POLICY'
  | 'ECONOMIC_SANCTIONS_IMPACT'
  
  // Security & Terrorism
  | 'TERRORIST_ATTACK'
  | 'HOSTAGE_SITUATION'
  | 'ASSASSINATION_ATTEMPT'
  
  // Humanitarian & Social
  | 'HUMANITARIAN_CRISIS'
  | 'MASS_MIGRATION'
  | 'CIVIL_UNREST'
  
  // Default
  | 'GENERAL_GEOPOLITICS';

// ═══════════════════════════════════════════════════════════════════════════════
// CLASSIFICATION PATTERNS
// ═══════════════════════════════════════════════════════════════════════════════

interface ClassificationPattern {
  eventClass: NarrativeEventClass;
  patterns: RegExp[];
  keywords: string[];
  excludeKeywords?: string[];
  priority: number; // Higher = checked first
}

const CLASSIFICATION_PATTERNS: ClassificationPattern[] = [
  // High-priority specific classes
  {
    eventClass: 'NUCLEAR_ESCALATION',
    patterns: [
      /nuclear\s+(weapon|strike|attack|use|bomb|warhead)/i,
      /tactical\s+nuke/i,
      /atomic\s+(bomb|weapon)/i
    ],
    keywords: ['nuclear', 'atomic', 'warhead', 'icbm', 'thermonuclear'],
    excludeKeywords: ['nuclear deal', 'nuclear agreement', 'nuclear program', 'nuclear power plant'],
    priority: 100
  },
  {
    eventClass: 'GREAT_POWER_CONFLICT',
    patterns: [
      /nato\s+(and|vs|versus|against)\s+russia/i,
      /russia\s+(and|vs|versus|against)\s+nato/i,
      /us\s+(and|vs|versus|against)\s+china/i,
      /world\s+war/i,
      /great\s+power\s+war/i
    ],
    keywords: ['article 5', 'article five', 'nato invoke'],
    priority: 95
  },
  {
    eventClass: 'CEASEFIRE_OR_TRUCE_PROCESS',
    patterns: [
      /ceasefire/i,
      /cease-fire/i,
      /truce/i,
      /armistice/i,
      /peace\s+(deal|agreement|treaty|talks|process)/i,
      /end\s+(of\s+)?(the\s+)?war/i,
      /stop\s+fighting/i
    ],
    keywords: ['ceasefire', 'truce', 'armistice', 'peace deal', 'peace agreement', 'peace talks'],
    priority: 90
  },
  {
    eventClass: 'TERRITORIAL_CAPTURE',
    patterns: [
      /capture\s+(of\s+)?[A-Z]/i,
      /fall\s+of\s+[A-Z]/i,
      /seize\s+[A-Z]/i,
      /take\s+(control\s+of\s+)?[A-Z]/i,
      /annex/i
    ],
    keywords: ['capture', 'fall of', 'seize', 'annex', 'control of'],
    priority: 85
  },
  {
    eventClass: 'MILITARY_OFFENSIVE',
    patterns: [
      /offensive/i,
      /counter.?offensive/i,
      /military\s+operation/i,
      /invasion/i,
      /advance\s+(on|into|toward)/i
    ],
    keywords: ['offensive', 'counteroffensive', 'invasion', 'military operation', 'advance'],
    excludeKeywords: ['diplomatic offensive'],
    priority: 80
  },
  {
    eventClass: 'SIEGE_ENCIRCLEMENT',
    patterns: [
      /siege\s+of/i,
      /encircle/i,
      /surround/i,
      /cut\s+off/i,
      /blockade/i
    ],
    keywords: ['siege', 'encircle', 'surround', 'blockade', 'cut off'],
    priority: 75
  },
  {
    eventClass: 'REGIME_CHANGE',
    patterns: [
      /regime\s+change/i,
      /overthrow/i,
      /fall\s+of\s+.+\s+(regime|government)/i,
      /collapse\s+of\s+.+\s+(regime|government)/i
    ],
    keywords: ['regime change', 'overthrow', 'collapse of government'],
    priority: 70
  },
  {
    eventClass: 'COUP_ATTEMPT',
    patterns: [
      /coup/i,
      /military\s+takeover/i,
      /seize\s+power/i
    ],
    keywords: ['coup', 'military takeover', 'seize power', 'putsch'],
    priority: 70
  },
  {
    eventClass: 'LEADERSHIP_SURVIVAL_AUTOCRAT',
    patterns: [
      /(putin|xi|kim|khamenei|assad|maduro|lukashenko).+(remain|stay|power|ousted|removed)/i,
      /(remain|stay).+power.+(putin|xi|kim|khamenei|assad|maduro|lukashenko)/i
    ],
    keywords: ['putin power', 'xi power', 'kim jong un power', 'dictator removed', 'autocrat ousted'],
    priority: 65
  },
  {
    eventClass: 'LEADERSHIP_SURVIVAL_DEMOCRACY',
    patterns: [
      /(president|prime minister).+(resign|impeach|removed|step down)/i,
      /(biden|trump|macron|scholz|sunak).+(resign|removed|win|lose)/i
    ],
    keywords: ['resign', 'impeachment', 'step down', 'removed from office'],
    excludeKeywords: ['dictator', 'autocrat'],
    priority: 60
  },
  {
    eventClass: 'ELECTION_OUTCOME',
    patterns: [
      /election/i,
      /vote\s+(for|in)/i,
      /win\s+.+\s+election/i,
      /electoral/i
    ],
    keywords: ['election', 'vote', 'ballot', 'electoral', 'polls'],
    priority: 55
  },
  {
    eventClass: 'ALLIANCE_MEMBERSHIP',
    patterns: [
      /join\s+(nato|eu|brics)/i,
      /(nato|eu|brics)\s+membership/i,
      /accession\s+to/i
    ],
    keywords: ['join nato', 'join eu', 'membership', 'accession'],
    priority: 50
  },
  {
    eventClass: 'SANCTIONS_POLICY',
    patterns: [
      /sanction/i,
      /embargo/i,
      /economic\s+restriction/i
    ],
    keywords: ['sanction', 'embargo', 'restriction', 'ban'],
    priority: 45
  },
  {
    eventClass: 'TREATY_AGREEMENT',
    patterns: [
      /treaty/i,
      /agreement\s+(signed|reached)/i,
      /deal\s+(signed|reached)/i
    ],
    keywords: ['treaty', 'agreement', 'accord', 'pact'],
    excludeKeywords: ['peace deal', 'ceasefire'],
    priority: 40
  },
  {
    eventClass: 'MEDIATION_PROCESS',
    patterns: [
      /mediat/i,
      /negotiat/i,
      /talks\s+(between|with)/i
    ],
    keywords: ['mediation', 'negotiation', 'talks', 'dialogue'],
    excludeKeywords: ['peace talks'],
    priority: 35
  },
  {
    eventClass: 'TERRORIST_ATTACK',
    patterns: [
      /terrorist\s+attack/i,
      /terror\s+attack/i,
      /bombing\s+(by|claim)/i
    ],
    keywords: ['terrorist', 'terror attack', 'isis attack', 'al qaeda'],
    priority: 50
  },
  {
    eventClass: 'ASSASSINATION_ATTEMPT',
    patterns: [
      /assassinat/i,
      /attempt.+(kill|murder).+(leader|president|minister)/i
    ],
    keywords: ['assassination', 'assassinate', 'kill leader'],
    priority: 55
  },
  {
    eventClass: 'COMMODITY_PRICE_MOVEMENT',
    patterns: [
      /oil\s+price/i,
      /gas\s+price/i,
      /wheat\s+price/i,
      /commodity\s+price/i
    ],
    keywords: ['oil price', 'gas price', 'commodity', 'barrel'],
    priority: 30
  },
  {
    eventClass: 'CURRENCY_CRISIS',
    patterns: [
      /currency\s+(crisis|collapse|crash)/i,
      /devaluation/i,
      /exchange\s+rate/i
    ],
    keywords: ['currency', 'devaluation', 'exchange rate', 'forex'],
    priority: 30
  },
  {
    eventClass: 'HUMANITARIAN_CRISIS',
    patterns: [
      /humanitarian\s+(crisis|disaster)/i,
      /famine/i,
      /refugee\s+crisis/i
    ],
    keywords: ['humanitarian', 'famine', 'refugee', 'displaced'],
    priority: 25
  },
  {
    eventClass: 'CIVIL_UNREST',
    patterns: [
      /protest/i,
      /riot/i,
      /civil\s+unrest/i,
      /uprising/i
    ],
    keywords: ['protest', 'riot', 'unrest', 'uprising', 'demonstration'],
    priority: 20
  },
  {
    eventClass: 'PROXY_WAR_DYNAMICS',
    patterns: [
      /proxy\s+war/i,
      /backed\s+by\s+(russia|iran|china|us)/i,
      /support.+(militia|rebels|forces)/i
    ],
    keywords: ['proxy', 'backed by', 'supported by', 'supplied by'],
    priority: 35
  },
  {
    eventClass: 'INSURGENCY_COUNTERINSURGENCY',
    patterns: [
      /insurgency/i,
      /counter.?insurgency/i,
      /guerrilla/i,
      /rebel\s+(forces|attack|offensive)/i
    ],
    keywords: ['insurgency', 'insurgent', 'guerrilla', 'rebel'],
    priority: 40
  }
];

// ═══════════════════════════════════════════════════════════════════════════════
// CLASSIFIER FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

export interface ClassificationResult {
  eventClass: NarrativeEventClass;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matchedPatterns: string[];
  matchedKeywords: string[];
}

/**
 * Classify a market question into an event class.
 * This is DETERMINISTIC - no LLM involvement.
 */
export function classifyMarketEvent(question: string): ClassificationResult {
  const q = question.toLowerCase();
  
  // Sort by priority (highest first)
  const sortedPatterns = [...CLASSIFICATION_PATTERNS].sort((a, b) => b.priority - a.priority);
  
  for (const pattern of sortedPatterns) {
    // Check exclusions first
    if (pattern.excludeKeywords) {
      const hasExclusion = pattern.excludeKeywords.some(kw => q.includes(kw.toLowerCase()));
      if (hasExclusion) continue;
    }
    
    // Check regex patterns
    const matchedPatterns: string[] = [];
    for (const regex of pattern.patterns) {
      if (regex.test(question)) {
        matchedPatterns.push(regex.source);
      }
    }
    
    // Check keywords
    const matchedKeywords: string[] = [];
    for (const kw of pattern.keywords) {
      if (q.includes(kw.toLowerCase())) {
        matchedKeywords.push(kw);
      }
    }
    
    // Determine if match
    const totalMatches = matchedPatterns.length + matchedKeywords.length;
    if (totalMatches > 0) {
      const confidence = totalMatches >= 3 ? 'HIGH' : totalMatches >= 2 ? 'MEDIUM' : 'LOW';
      
      return {
        eventClass: pattern.eventClass,
        confidence,
        matchedPatterns,
        matchedKeywords
      };
    }
  }
  
  // Default fallback
  return {
    eventClass: 'GENERAL_GEOPOLITICS',
    confidence: 'LOW',
    matchedPatterns: [],
    matchedKeywords: []
  };
}

/**
 * Map epistemic event class to narrative event class
 */
export function mapEpistemicToNarrativeClass(epistemicClass: string): NarrativeEventClass {
  const mapping: Record<string, NarrativeEventClass> = {
    'GREAT_POWER_WAR': 'GREAT_POWER_CONFLICT',
    'NUCLEAR_USE': 'NUCLEAR_ESCALATION',
    'NATO_ARTICLE_5': 'GREAT_POWER_CONFLICT',
    'REGIME_COLLAPSE_NUCLEAR_STATE': 'REGIME_CHANGE',
    'MAJOR_TERRITORIAL_CAPTURE': 'TERRITORIAL_CAPTURE',
    'CEASEFIRE_AGREEMENT': 'CEASEFIRE_OR_TRUCE_PROCESS',
    'LEADERSHIP_CHANGE_AUTOCRAT': 'LEADERSHIP_SURVIVAL_AUTOCRAT',
    'DEFAULT_GEOPOLITICS': 'GENERAL_GEOPOLITICS'
  };
  
  return mapping[epistemicClass] || 'GENERAL_GEOPOLITICS';
}
