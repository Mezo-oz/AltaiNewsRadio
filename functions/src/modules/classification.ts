/**
 * Text Classification Module
 * 
 * Explicit classification of intel packets for:
 * - Event type detection (tactical, political, logistical)
 * - Relevance scoring per market
 * - Contradiction detection
 * - Duplicate detection
 * - Propaganda/reliability filtering
 * - Indicator matching
 */

import { logger } from 'firebase-functions';
import { getDb } from '../utils';

// ============================================================
// TYPES
// ============================================================

export interface IntelClassification {
  // Event classification
  eventType: 'tactical' | 'operational' | 'strategic' | 'political' | 'economic' | 'humanitarian' | 'logistics' | 'diplomatic' | 'unknown';
  eventSubtype?: string;
  
  // Severity/importance
  severity: 'critical' | 'high' | 'medium' | 'low' | 'routine';
  
  // Content flags
  isBreakingNews: boolean;
  isAnalysis: boolean;
  isRumor: boolean;
  isPropaganda: boolean;
  
  // Relevance
  relevanceScore: number; // 0-1
  matchedKeywords: string[];
  matchedIndicators: string[];
  
  // Deduplication
  isDuplicate: boolean;
  duplicateOf?: string;
  
  // Credibility
  credibilityScore: number; // 0-1
  credibilityFactors: string[];
  
  // Regions
  detectedRegions: string[];
  primaryRegion: string;
  
  // Entities
  mentionedEntities: string[];
  mentionedLocations: string[];
  
  // Metadata
  classifiedAt: number;
  classifierVersion: string;
}

// ============================================================
// KEYWORD DICTIONARIES
// ============================================================

const EVENT_TYPE_KEYWORDS: Record<string, string[]> = {
  tactical: [
    'strike', 'attack', 'assault', 'offensive', 'defensive', 'firefight', 'ambush',
    'shelling', 'bombardment', 'artillery', 'missile', 'drone', 'airstrike',
    'advance', 'retreat', 'position', 'frontline', 'casualties', 'killed', 'wounded',
    'captured', 'liberated', 'seized', 'counterattack', 'encirclement'
  ],
  operational: [
    'operation', 'campaign', 'theater', 'command', 'brigade', 'division', 'regiment',
    'deployment', 'reinforcement', 'logistics hub', 'supply line', 'staging area',
    'military district', 'operational pause', 'regroup', 'rotation'
  ],
  strategic: [
    'nuclear', 'strategic', 'escalation', 'mobilization', 'conscription', 'reserves',
    'national security', 'war aims', 'victory conditions', 'capitulation', 'surrender',
    'occupation', 'annexation', 'territorial integrity', 'sovereignty'
  ],
  political: [
    'president', 'prime minister', 'government', 'parliament', 'congress', 'senate',
    'legislation', 'policy', 'election', 'vote', 'referendum', 'coalition',
    'opposition', 'protest', 'demonstration', 'sanctions', 'diplomacy', 'negotiations',
    'peace talks', 'ceasefire', 'treaty', 'agreement'
  ],
  economic: [
    'economy', 'sanctions', 'trade', 'export', 'import', 'oil', 'gas', 'energy',
    'currency', 'inflation', 'gdp', 'budget', 'debt', 'investment', 'market',
    'stock', 'price', 'cost', 'funding', 'aid', 'assistance'
  ],
  humanitarian: [
    'civilian', 'refugees', 'displaced', 'evacuation', 'corridor', 'humanitarian',
    'aid', 'relief', 'shelter', 'food', 'water', 'medical', 'hospital',
    'red cross', 'un', 'unhcr', 'casualties', 'atrocity', 'war crime'
  ],
  logistics: [
    'supply', 'ammunition', 'fuel', 'equipment', 'weapons', 'arms', 'delivery',
    'shipment', 'transport', 'convoy', 'train', 'port', 'airport', 'depot',
    'warehouse', 'production', 'manufacturing', 'repair', 'maintenance'
  ],
  diplomatic: [
    'ambassador', 'embassy', 'summit', 'meeting', 'talks', 'negotiation',
    'alliance', 'nato', 'eu', 'un', 'security council', 'resolution',
    'statement', 'declaration', 'commitment', 'support', 'condemn'
  ]
};

const SEVERITY_KEYWORDS: Record<string, string[]> = {
  critical: [
    'nuclear', 'chemical', 'biological', 'wmd', 'mass casualty', 'invasion',
    'declaration of war', 'martial law', 'emergency', 'collapse', 'surrender',
    'assassination', 'coup', 'overthrow'
  ],
  high: [
    'major offensive', 'breakthrough', 'encirclement', 'siege', 'fall of',
    'captured', 'liberated', 'hundreds killed', 'mass evacuation', 'escalation',
    'ultimatum', 'deadline', 'red line'
  ],
  medium: [
    'attack', 'strike', 'advance', 'retreat', 'casualties', 'reinforcement',
    'deployment', 'negotiations', 'sanctions', 'aid package'
  ],
  low: [
    'minor', 'small-scale', 'local', 'skirmish', 'exchange of fire',
    'routine', 'patrol', 'reconnaissance', 'statement', 'comment'
  ]
};

const PROPAGANDA_INDICATORS = [
  'destroyed', 'annihilated', 'obliterated', 'completely', 'totally',
  'enemy lies', 'fake news', 'western propaganda', 'russian propaganda',
  'glorious', 'heroic', 'cowardly', 'nazi', 'fascist', 'terrorist',
  'unprecedented victory', 'crushing defeat', 'humiliating', 'shameful',
  '100%', 'all', 'none', 'never', 'always'
];

const RUMOR_INDICATORS = [
  'unconfirmed', 'reportedly', 'allegedly', 'rumored', 'sources say',
  'according to sources', 'claimed', 'purported', 'unverified',
  'could not be verified', 'anonymous', 'speculation'
];

const ANALYSIS_INDICATORS = [
  'analysis', 'assessment', 'evaluation', 'implications', 'outlook',
  'forecast', 'projection', 'scenario', 'likely', 'probably', 'may',
  'could', 'might', 'suggests', 'indicates', 'opinion', 'commentary'
];

// ============================================================
// CLASSIFICATION FUNCTIONS
// ============================================================

/**
 * Detect event type from text
 */
function detectEventType(text: string): { type: string; subtype?: string } {
  const lowerText = text.toLowerCase();
  const scores: Record<string, number> = {};
  
  for (const [type, keywords] of Object.entries(EVENT_TYPE_KEYWORDS)) {
    scores[type] = 0;
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        scores[type]++;
      }
    }
  }
  
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  
  if (sorted[0][1] === 0) {
    return { type: 'unknown' };
  }
  
  return { type: sorted[0][0], subtype: sorted[1]?.[1] > 0 ? sorted[1][0] : undefined };
}

/**
 * Detect severity level
 */
function detectSeverity(text: string): 'critical' | 'high' | 'medium' | 'low' | 'routine' {
  const lowerText = text.toLowerCase();
  
  for (const keyword of SEVERITY_KEYWORDS.critical) {
    if (lowerText.includes(keyword)) return 'critical';
  }
  
  for (const keyword of SEVERITY_KEYWORDS.high) {
    if (lowerText.includes(keyword)) return 'high';
  }
  
  for (const keyword of SEVERITY_KEYWORDS.medium) {
    if (lowerText.includes(keyword)) return 'medium';
  }
  
  for (const keyword of SEVERITY_KEYWORDS.low) {
    if (lowerText.includes(keyword)) return 'low';
  }
  
  return 'routine';
}

/**
 * Detect content flags
 */
function detectContentFlags(text: string): {
  isBreakingNews: boolean;
  isAnalysis: boolean;
  isRumor: boolean;
  isPropaganda: boolean;
} {
  const lowerText = text.toLowerCase();
  
  const isBreakingNews = lowerText.includes('breaking') || 
                         lowerText.includes('just in') ||
                         lowerText.includes('developing');
  
  const isAnalysis = ANALYSIS_INDICATORS.some(ind => lowerText.includes(ind));
  
  const isRumor = RUMOR_INDICATORS.some(ind => lowerText.includes(ind));
  
  const propagandaCount = PROPAGANDA_INDICATORS.filter(ind => lowerText.includes(ind)).length;
  const isPropaganda = propagandaCount >= 3; // Multiple propaganda indicators
  
  return { isBreakingNews, isAnalysis, isRumor, isPropaganda };
}

/**
 * Calculate credibility score
 */
function calculateCredibility(
  text: string,
  sourceReliability: number,
  flags: ReturnType<typeof detectContentFlags>
): { score: number; factors: string[] } {
  let score = sourceReliability;
  const factors: string[] = [];
  
  // Reduce for propaganda
  if (flags.isPropaganda) {
    score *= 0.5;
    factors.push('propaganda_indicators');
  }
  
  // Reduce for rumors
  if (flags.isRumor) {
    score *= 0.7;
    factors.push('unverified_claim');
  }
  
  // Boost for analysis (usually more measured)
  if (flags.isAnalysis) {
    score = Math.min(1, score * 1.1);
    factors.push('analytical_content');
  }
  
  // Reduce for excessive exclamation marks
  const exclamations = (text.match(/!/g) || []).length;
  if (exclamations > 3) {
    score *= 0.9;
    factors.push('emotional_language');
  }
  
  // Reduce for all caps sections
  const capsWords = text.split(/\s+/).filter(w => w.length > 3 && w === w.toUpperCase()).length;
  if (capsWords > 5) {
    score *= 0.9;
    factors.push('excessive_caps');
  }
  
  // Boost for specific numbers/data
  const hasSpecificData = /\d+(\.\d+)?%|\d+\s*(km|km²|m|troops|soldiers|tanks|vehicles|aircraft)/i.test(text);
  if (hasSpecificData) {
    score = Math.min(1, score * 1.1);
    factors.push('specific_data');
  }
  
  return { score: Math.max(0, Math.min(1, score)), factors };
}

/**
 * Extract mentioned entities
 */
function extractEntities(text: string): string[] {
  const entities: Set<string> = new Set();
  
  // Common military/political entities
  const entityPatterns = [
    /\b(NATO|EU|UN|OSCE|IAEA|IMF|WHO)\b/g,
    /\b(Pentagon|Kremlin|White House|Downing Street)\b/g,
    /\b(IDF|IRGC|PLA|AFU|RAF|FSB|GRU|CIA|NSA)\b/g,
    /\b(President|Prime Minister|Minister|General|Admiral|Commander)\s+[A-Z][a-z]+/g,
    /\b[A-Z][a-z]+\s+(Brigade|Division|Regiment|Battalion|Army|Front)\b/g
  ];
  
  for (const pattern of entityPatterns) {
    const matches = text.match(pattern) || [];
    matches.forEach(m => entities.add(m));
  }
  
  return Array.from(entities);
}

/**
 * Extract mentioned locations
 */
function extractLocations(text: string): string[] {
  const locations: Set<string> = new Set();
  
  // Common conflict locations (expandable)
  const locationList = [
    // Ukraine
    'Kyiv', 'Kharkiv', 'Odesa', 'Mariupol', 'Bakhmut', 'Avdiivka', 'Kherson',
    'Zaporizhzhia', 'Donetsk', 'Luhansk', 'Crimea', 'Sevastopol', 'Dnipro',
    // Israel/Gaza
    'Gaza', 'Tel Aviv', 'Jerusalem', 'Rafah', 'Khan Younis', 'West Bank',
    'Hebron', 'Ramallah', 'Haifa', 'Beer Sheva',
    // Iran
    'Tehran', 'Isfahan', 'Natanz', 'Fordow',
    // Syria
    'Damascus', 'Aleppo', 'Idlib', 'Homs', 'Deir ez-Zor',
    // Yemen
    'Sanaa', 'Aden', 'Hodeidah', 'Marib',
    // Other
    'Moscow', 'Beijing', 'Washington', 'Brussels', 'London', 'Paris', 'Berlin'
  ];
  
  for (const loc of locationList) {
    if (text.includes(loc)) {
      locations.add(loc);
    }
  }
  
  return Array.from(locations);
}

/**
 * Detect regions mentioned in text
 */
function detectRegions(text: string): { regions: string[]; primary: string } {
  const lowerText = text.toLowerCase();
  const regionScores: Record<string, number> = {};
  
  const regionKeywords: Record<string, string[]> = {
    ukraine: ['ukraine', 'ukrainian', 'kyiv', 'kharkiv', 'zelensky', 'donbas', 'crimea'],
    russia: ['russia', 'russian', 'moscow', 'putin', 'kremlin'],
    israel: ['israel', 'israeli', 'idf', 'tel aviv', 'jerusalem', 'netanyahu'],
    gaza: ['gaza', 'palestinian', 'hamas', 'rafah', 'khan younis'],
    iran: ['iran', 'iranian', 'tehran', 'irgc', 'khamenei'],
    china: ['china', 'chinese', 'beijing', 'pla', 'xi jinping', 'taiwan'],
    yemen: ['yemen', 'yemeni', 'houthi', 'sanaa', 'aden'],
    syria: ['syria', 'syrian', 'damascus', 'assad', 'idlib']
  };
  
  for (const [region, keywords] of Object.entries(regionKeywords)) {
    regionScores[region] = 0;
    for (const keyword of keywords) {
      const count = (lowerText.match(new RegExp(keyword, 'g')) || []).length;
      regionScores[region] += count;
    }
  }
  
  const sorted = Object.entries(regionScores)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);
  
  return {
    regions: sorted.map(([r]) => r),
    primary: sorted[0]?.[0] || 'global'
  };
}

/**
 * Find matched keywords for relevance
 */
function findMatchedKeywords(text: string, keywords: string[]): string[] {
  const lowerText = text.toLowerCase();
  return keywords.filter(kw => lowerText.includes(kw.toLowerCase()));
}

// ============================================================
// MAIN CLASSIFICATION FUNCTION
// ============================================================

/**
 * Classify an intel packet
 */
export function classifyIntel(
  text: string,
  sourceReliability: number = 0.7,
  targetKeywords: string[] = []
): IntelClassification {
  const eventResult = detectEventType(text);
  const severity = detectSeverity(text);
  const flags = detectContentFlags(text);
  const credibility = calculateCredibility(text, sourceReliability, flags);
  const entities = extractEntities(text);
  const locations = extractLocations(text);
  const regionResult = detectRegions(text);
  const matchedKeywords = findMatchedKeywords(text, targetKeywords);
  
  // Calculate relevance score
  let relevanceScore = 0.5;
  if (matchedKeywords.length > 0) {
    relevanceScore = Math.min(1, 0.5 + matchedKeywords.length * 0.1);
  }
  if (severity === 'critical' || severity === 'high') {
    relevanceScore = Math.min(1, relevanceScore + 0.2);
  }
  if (flags.isPropaganda) {
    relevanceScore *= 0.7;
  }
  
  return {
    eventType: eventResult.type as any,
    eventSubtype: eventResult.subtype,
    severity,
    ...flags,
    relevanceScore,
    matchedKeywords,
    matchedIndicators: [], // Would need indicator library integration
    isDuplicate: false, // Checked separately
    credibilityScore: credibility.score,
    credibilityFactors: credibility.factors,
    detectedRegions: regionResult.regions,
    primaryRegion: regionResult.primary,
    mentionedEntities: entities,
    mentionedLocations: locations,
    classifiedAt: Date.now(),
    classifierVersion: '1.0.0'
  };
}

/**
 * Check if intel packet is a duplicate
 */
export async function checkDuplicate(
  text: string,
  region: string,
  lookbackHours: number = 24
): Promise<{ isDuplicate: boolean; duplicateOf?: string; similarity?: number }> {
  try {
    const db = getDb();
    const cutoff = Date.now() - lookbackHours * 60 * 60 * 1000;
    
    // Get recent packets
    const snap = await db.ref(`osint_packets/${region}/packets`)
      .orderByChild('timestamp')
      .startAt(cutoff)
      .limitToLast(100)
      .once('value');
    
    const packets = snap.val() || {};
    
    // Simple word-based similarity check
    const newWords = new Set(text.toLowerCase().split(/\s+/).filter(w => w.length > 4));
    
    for (const [id, packet] of Object.entries(packets) as [string, any][]) {
      const existingText = `${packet.title || ''} ${packet.summary || ''}`;
      const existingWords = new Set(existingText.toLowerCase().split(/\s+/).filter(w => w.length > 4));
      
      // Jaccard similarity
      const intersection = [...newWords].filter(w => existingWords.has(w)).length;
      const union = new Set([...newWords, ...existingWords]).size;
      const similarity = union > 0 ? intersection / union : 0;
      
      if (similarity > 0.7) {
        return { isDuplicate: true, duplicateOf: id, similarity };
      }
    }
    
    return { isDuplicate: false };
    
  } catch (error) {
    logger.warn('Duplicate check failed:', error);
    return { isDuplicate: false };
  }
}

/**
 * Check for contradictions with existing intel
 */
export async function checkContradictions(
  classification: IntelClassification,
  region: string
): Promise<{ hasContradictions: boolean; contradictingPackets: string[] }> {
  // Simplified implementation - would need more sophisticated logic
  // For now, just flag if recent intel has opposite implications
  
  try {
    const db = getDb();
    const cutoff = Date.now() - 6 * 60 * 60 * 1000; // Last 6 hours
    
    const snap = await db.ref(`osint_packets/${region}/packets`)
      .orderByChild('timestamp')
      .startAt(cutoff)
      .limitToLast(50)
      .once('value');
    
    const packets = snap.val() || {};
    const contradicting: string[] = [];
    
    // Simple contradiction detection based on locations
    for (const [id, packet] of Object.entries(packets) as [string, any][]) {
      const existingLocs = extractLocations(`${packet.title} ${packet.summary}`);
      const overlap = classification.mentionedLocations.filter(l => existingLocs.includes(l));
      
      if (overlap.length > 0) {
        // Check for opposing claims about same location
        const text = `${packet.title} ${packet.summary}`.toLowerCase();
        const classText = classification.mentionedLocations.join(' ').toLowerCase();
        
        // Very basic contradiction check
        if (
          (text.includes('captured') && classText.includes('liberated')) ||
          (text.includes('liberated') && classText.includes('captured')) ||
          (text.includes('advance') && classText.includes('retreat')) ||
          (text.includes('retreat') && classText.includes('advance'))
        ) {
          contradicting.push(id);
        }
      }
    }
    
    return {
      hasContradictions: contradicting.length > 0,
      contradictingPackets: contradicting
    };
    
  } catch (error) {
    logger.warn('Contradiction check failed:', error);
    return { hasContradictions: false, contradictingPackets: [] };
  }
}

/**
 * Filter low-quality intel
 */
export function shouldFilterPacket(classification: IntelClassification): {
  shouldFilter: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  
  if (classification.isPropaganda) {
    reasons.push('propaganda_content');
  }
  
  if (classification.credibilityScore < 0.3) {
    reasons.push('low_credibility');
  }
  
  if (classification.relevanceScore < 0.2) {
    reasons.push('low_relevance');
  }
  
  if (classification.eventType === 'unknown' && classification.severity === 'routine') {
    reasons.push('unclassifiable_routine');
  }
  
  return {
    shouldFilter: reasons.length >= 2, // Filter if 2+ reasons
    reasons
  };
}

// ============================================================
// BATCH CLASSIFICATION
// ============================================================

/**
 * Classify multiple packets efficiently
 */
export async function classifyBatch(
  packets: Array<{ id: string; text: string; sourceReliability?: number }>,
  region: string,
  targetKeywords: string[] = []
): Promise<Map<string, IntelClassification>> {
  const results = new Map<string, IntelClassification>();
  
  for (const packet of packets) {
    try {
      const classification = classifyIntel(
        packet.text,
        packet.sourceReliability || 0.7,
        targetKeywords
      );
      
      // Check for duplicates
      const dupCheck = await checkDuplicate(packet.text, region);
      classification.isDuplicate = dupCheck.isDuplicate;
      classification.duplicateOf = dupCheck.duplicateOf;
      
      results.set(packet.id, classification);
      
    } catch (error) {
      logger.warn(`Classification failed for packet ${packet.id}:`, error);
    }
  }
  
  return results;
}
