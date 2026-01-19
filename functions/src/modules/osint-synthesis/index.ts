/**
 * OSINT SIGNAL SYNTHESIS — V1.1 Pre-Prompt Layer
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * Structures raw OSINT into derived signals BEFORE the LLM sees them.
 * 
 * Key constraints:
 *   - NO LLMs used here (deterministic only)
 *   - Max 3 derived signals per market
 *   - Never "high" confidence without ISW
 *   - Does not change probability
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { logger } from 'firebase-functions/v2';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface OsintPacket {
  id: string;
  source: string;
  sourceType: 'telegram' | 'twitter' | 'milblog' | 'local_media' | 'other';
  timestamp: number;
  region: string;
  text: string;
  actor?: string;
  claimType?: ClaimType;
  sentiment?: 'escalation' | 'de-escalation' | 'neutral' | 'uncertain';
  sourceBias?: string;
}

export type ClaimType = 
  | 'kinetic' | 'territorial' | 'mobilization' | 'diplomatic' 
  | 'logistical' | 'signaling' | 'humanitarian' | 'other';

export type SignalDirection = 
  | 'escalation' | 'de-escalation' | 'negotiation_prep' 
  | 'mobilization' | 'stalemate' | 'uncertainty';

export interface DerivedOsintSignal {
  id: string;
  signalType: SignalDirection;
  direction: SignalDirection;
  confidence: 'low' | 'medium';
  supportingSources: number;
  packetCount: number;
  independenceScore: number;
  timeWindowHours: number;
  region: string;
  actors: string[];
  implication: string;
  caveats: string[];
  createdAt: number;
}

export interface SynthesisConfig {
  timeWindowHours: number;
  minDistinctSources: number;
  minPacketCount: number;
  minIndependenceScore: number;
  maxSignalsPerMarket: number;
}

export interface SynthesisResult {
  signals: DerivedOsintSignal[];
  packetsProcessed: number;
  clustersFormed: number;
  clustersPromoted: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

const DEFAULT_CONFIG: SynthesisConfig = {
  timeWindowHours: 48,
  minDistinctSources: 3,
  minPacketCount: 5,
  minIndependenceScore: 0.6,
  maxSignalsPerMarket: 3
};

const BIAS_GROUPS: Record<string, string[]> = {
  'russian_milblog': ['rybar', 'dva_majora', 'milchronicles', 'voenkor_kotenok', 'colonelcassad'],
  'ukrainian_official': ['operativezsu', 'ukraine_mfa', 'zelenskyofficial', 'ukrainearmy'],
  'western_osint': ['osaborec', 'warmonitormaps', 'geoconfirmed', 'oraboronezeka']
};

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN EXPORT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Synthesize raw OSINT packets into derived signals.
 * 
 * Called BEFORE Phase 1 prompt generation.
 * NO LLMs used — purely deterministic.
 */
export function synthesizeOsintSignals(
  packets: OsintPacket[],
  region: string,
  marketId: string,
  config: Partial<SynthesisConfig> = {}
): SynthesisResult {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  
  // Filter by region and time window
  const windowMs = cfg.timeWindowHours * 60 * 60 * 1000;
  const cutoff = Date.now() - windowMs;
  
  const filtered = packets.filter(p => 
    p.timestamp >= cutoff && 
    (p.region === region || !region)
  );
  
  if (filtered.length === 0) {
    return { signals: [], packetsProcessed: 0, clustersFormed: 0, clustersPromoted: 0 };
  }
  
  // Enrich packets with inferred fields
  const enriched = filtered.map(enrichPacket);
  
  // Form clusters
  const clusters = formClusters(enriched);
  
  // Score and filter
  const scored = clusters
    .map(c => scoreCluster(c, cfg))
    .filter(c => c.meetsPromotion);
  
  // Rank by (independence × sources × recency) and limit
  const ranked = scored
    .sort((a, b) => {
      const scoreA = a.independenceScore * a.distinctSources * (1 / (Date.now() - a.endTime + 1));
      const scoreB = b.independenceScore * b.distinctSources * (1 / (Date.now() - b.endTime + 1));
      return scoreB - scoreA;
    })
    .slice(0, cfg.maxSignalsPerMarket);
  
  // Promote to signals
  const signals = ranked.map((c, i) => promoteToSignal(c, marketId, i));
  
  logger.info('[OsintSynthesis] Complete', {
    marketId,
    region,
    packetsProcessed: filtered.length,
    clustersFormed: clusters.length,
    signalsGenerated: signals.length
  });
  
  return {
    signals,
    packetsProcessed: filtered.length,
    clustersFormed: clusters.length,
    clustersPromoted: signals.length
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// PACKET ENRICHMENT (No LLM)
// ═══════════════════════════════════════════════════════════════════════════════

function enrichPacket(packet: OsintPacket): OsintPacket {
  const enriched = { ...packet };
  
  if (!enriched.claimType) {
    enriched.claimType = inferClaimType(packet.text);
  }
  
  if (!enriched.sentiment) {
    enriched.sentiment = inferSentiment(packet.text);
  }
  
  return enriched;
}

function inferClaimType(text: string): ClaimType {
  const lower = text.toLowerCase();
  
  if (/explos|strike|attack|shell|bomb|missile|drone|hit|destroy|kab|iskander|shahed/i.test(lower)) {
    return 'kinetic';
  }
  if (/advanc|retreat|captur|liberat|control|front.?line|position|territory/i.test(lower)) {
    return 'territorial';
  }
  if (/mobiliz|reserv|conscript|troop|reinforce|deploy|regiment|brigade|rotation/i.test(lower)) {
    return 'mobilization';
  }
  if (/negotiat|talk|diplomat|meet|agree|treaty|ceasefire|peace|summit/i.test(lower)) {
    return 'diplomatic';
  }
  if (/supply|equipment|ammo|ammunition|aid|deliver|convoy|logistics/i.test(lower)) {
    return 'logistical';
  }
  if (/warn|threat|escala|nuclear|red.?line|ultimatum|signal/i.test(lower)) {
    return 'signaling';
  }
  
  return 'other';
}

function inferSentiment(text: string): 'escalation' | 'de-escalation' | 'neutral' | 'uncertain' {
  const lower = text.toLowerCase();
  
  const escalation = /escala|intensif|surge|offensive|attack|strike|threat|nuclear|mobiliz|reinforce|advance/i;
  const deescalation = /de.?escala|withdraw|retreat|ceasefire|negotiat|peace|pullback|pause|stabiliz/i;
  
  const hasEsc = escalation.test(lower);
  const hasDeesc = deescalation.test(lower);
  
  if (hasEsc && hasDeesc) return 'uncertain';
  if (hasEsc) return 'escalation';
  if (hasDeesc) return 'de-escalation';
  return 'neutral';
}

// ═══════════════════════════════════════════════════════════════════════════════
// CLUSTERING
// ═══════════════════════════════════════════════════════════════════════════════

interface Cluster {
  packets: OsintPacket[];
  claimType: ClaimType;
  region: string;
  direction: SignalDirection;
  actors: string[];
  startTime: number;
  endTime: number;
  distinctSources: number;
  independenceScore: number;
  meetsPromotion: boolean;
}

function formClusters(packets: OsintPacket[]): Cluster[] {
  const groups = new Map<string, OsintPacket[]>();
  
  for (const p of packets) {
    const key = `${p.claimType || 'other'}|${p.region}|${p.sentiment || 'neutral'}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }
  
  const clusters: Cluster[] = [];
  
  for (const [key, groupPackets] of groups) {
    const [claimType, region, sentiment] = key.split('|');
    
    const actors = [...new Set(groupPackets.map(p => p.actor).filter(Boolean) as string[])];
    const timestamps = groupPackets.map(p => p.timestamp);
    
    clusters.push({
      packets: groupPackets,
      claimType: claimType as ClaimType,
      region,
      direction: mapSentimentToDirection(sentiment, claimType as ClaimType),
      actors,
      startTime: Math.min(...timestamps),
      endTime: Math.max(...timestamps),
      distinctSources: 0,
      independenceScore: 0,
      meetsPromotion: false
    });
  }
  
  return clusters;
}

function mapSentimentToDirection(sentiment: string, claimType: ClaimType): SignalDirection {
  if (claimType === 'diplomatic') return 'negotiation_prep';
  if (claimType === 'mobilization') return 'mobilization';
  
  switch (sentiment) {
    case 'escalation': return 'escalation';
    case 'de-escalation': return 'de-escalation';
    case 'uncertain': return 'uncertainty';
    default: return 'stalemate';
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCORING
// ═══════════════════════════════════════════════════════════════════════════════

function scoreCluster(cluster: Cluster, config: SynthesisConfig): Cluster {
  const scored = { ...cluster };
  
  // Count distinct sources
  const sources = new Set(cluster.packets.map(p => p.source));
  scored.distinctSources = sources.size;
  
  // Calculate independence score
  scored.independenceScore = calculateIndependence(cluster.packets);
  
  // Check promotion criteria
  scored.meetsPromotion = (
    scored.distinctSources >= config.minDistinctSources &&
    cluster.packets.length >= config.minPacketCount &&
    scored.independenceScore >= config.minIndependenceScore
  );
  
  return scored;
}

function calculateIndependence(packets: OsintPacket[]): number {
  if (packets.length <= 1) return 0;
  
  // Map sources to effective groups
  const sourceToGroup = new Map<string, string>();
  for (const [group, sources] of Object.entries(BIAS_GROUPS)) {
    for (const s of sources) sourceToGroup.set(s, group);
  }
  
  // Count per effective source
  const counts = new Map<string, number>();
  for (const p of packets) {
    const effective = sourceToGroup.get(p.source) || p.source;
    counts.set(effective, (counts.get(effective) || 0) + 1);
  }
  
  // Normalized entropy
  const total = packets.length;
  const n = counts.size;
  if (n === 1) return 0;
  
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / total;
    if (p > 0) entropy -= p * Math.log2(p);
  }
  
  return entropy / Math.log2(n);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTION
// ═══════════════════════════════════════════════════════════════════════════════

function promoteToSignal(cluster: Cluster, marketId: string, index: number): DerivedOsintSignal {
  const confidence: 'low' | 'medium' = 
    cluster.distinctSources >= 5 && cluster.independenceScore >= 0.7 ? 'medium' : 'low';
  
  const timeWindowHours = (cluster.endTime - cluster.startTime) / (60 * 60 * 1000);
  
  return {
    id: `signal_${marketId}_${index}_${Date.now()}`,
    signalType: cluster.direction,
    direction: cluster.direction,
    confidence,
    supportingSources: cluster.distinctSources,
    packetCount: cluster.packets.length,
    independenceScore: cluster.independenceScore,
    timeWindowHours: Math.max(timeWindowHours, 1),
    region: cluster.region,
    actors: cluster.actors,
    implication: generateImplication(cluster),
    caveats: generateCaveats(cluster),
    createdAt: Date.now()
  };
}

function generateImplication(cluster: Cluster): string {
  const sources = cluster.distinctSources;
  const direction = formatDirection(cluster.direction);
  const region = cluster.region.replace(/_/g, ' ');
  const hours = Math.round((cluster.endTime - cluster.startTime) / (60 * 60 * 1000)) || 24;
  
  return `${sources} independent sources report ${direction} in ${region} over ${hours}h.`;
}

function generateCaveats(cluster: Cluster): string[] {
  const caveats: string[] = [];
  
  if (cluster.independenceScore < 0.7) {
    caveats.push('Sources may share common information origins');
  }
  
  const biases = new Set(cluster.packets.map(p => p.sourceBias).filter(Boolean));
  if (biases.size === 1) {
    caveats.push(`Predominantly ${[...biases][0]} perspective`);
  }
  
  if (cluster.packets.length < 10) {
    caveats.push('Limited sample size');
  }
  
  return caveats;
}

function formatDirection(dir: SignalDirection): string {
  const labels: Record<SignalDirection, string> = {
    'escalation': 'escalation signals',
    'de-escalation': 'de-escalation signals',
    'negotiation_prep': 'negotiation preparation',
    'mobilization': 'mobilization activity',
    'stalemate': 'continued stalemate',
    'uncertainty': 'mixed/contradictory signals'
  };
  return labels[dir] || dir;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT FORMATTER (for Phase 1 injection)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Format derived signals for injection into Phase 1 prompt.
 */
export function formatSignalsForPrompt(signals: DerivedOsintSignal[]): string {
  if (signals.length === 0) {
    return 'No convergent OSINT patterns detected in the current time window.';
  }
  
  const lines = signals.map((s, i) => {
    const caveatText = s.caveats.length > 0 ? ` (Caveats: ${s.caveats.join('; ')})` : '';
    return `${i + 1}. [${s.confidence.toUpperCase()}] ${s.implication}${caveatText}`;
  });
  
  return lines.join('\n');
}
