/**
 * TELEGRAM SOURCE REGISTRY - VERIFIED IDENTIFIERS
 * 
 * CRITICAL: Each entry MUST have a valid Telegram identifier.
 * 
 * Rules:
 * - telegramUsername: The EXACT Telegram channel username (without @)
 * - telegramId: Numeric channel ID (preferred, more stable)
 * - Object key: Internal reference only, NEVER used for fetching
 * 
 * MTProto will fetch using: telegramId ?? telegramUsername
 * 
 * Tiers:
 *   1 = High-signal, reliable, weight 1.2-1.3
 *   2 = High-volume, bias flagged, weight 0.8-1.0
 *   3 = State/official signaling, weight 0.6-0.7
 * 
 * @version 3.0 - Explicit telegramUsername/telegramId separation
 */

export type SourceBias = 
  | 'independent'
  | 'independent_osint'
  | 'western_public'
  | 'russian_milblog'
  | 'ukrainian_official'
  | 'russian_official'
  | 'state_media'
  | 'nationalist'
  | 'aggregator'
  | 'tabloid'
  | 'unknown';

export type SourceTier = 1 | 2 | 3;

export interface TelegramSourceConfig {
  /** 
   * REQUIRED: Exact Telegram username (without @)
   * This is what MTProto uses to fetch if telegramId not set.
   */
  telegramUsername: string;
  /** 
   * PREFERRED: Numeric channel ID (-100...)
   * More stable than username. Used for fetching if available.
   */
  telegramId?: number;
  tier: SourceTier;
  bias: SourceBias;
  languages: string[];
  description?: string;
  bypassQuarantine: boolean;
  weight: number;
  region?: string;
}

/**
 * Get the MTProto fetch target for a source config
 * Prefers telegramId, falls back to telegramUsername
 */
export function getTelegramTarget(config: TelegramSourceConfig): string | number {
  return config.telegramId ?? config.telegramUsername;
}

/**
 * VERIFIED TELEGRAM SOURCES
 * 
 * Each telegramUsername has been verified to exist on Telegram.
 * Object keys are INTERNAL ONLY and must NEVER be sent to MTProto.
 */
export const TELEGRAM_SOURCES: Record<string, TelegramSourceConfig> = {
  
  // ══════════════════════════════════════════════════════════════════════════
  // TIER 1 — HIGH-SIGNAL SOURCES (Independent, OSINT, Institutional)
  // ══════════════════════════════════════════════════════════════════════════
  
  // --- Independent Russian Media (exiled) ---
  'meduza': {
    telegramUsername: 'meduzalive',
    tier: 1,
    bias: 'independent',
    languages: ['ru', 'en'],
    description: 'Meduza - Independent Russian journalism',
    bypassQuarantine: true,
    weight: 1.3,
    region: 'russia'
  },
  
  'tvrain': {
    telegramUsername: 'tvrain',
    tier: 1,
    bias: 'independent',
    languages: ['ru'],
    description: 'TV Rain / Dozhd - Independent TV (exiled)',
    bypassQuarantine: true,
    weight: 1.2,
    region: 'russia'
  },
  
  'theinsider': {
    telegramUsername: 'theins_ru',
    tier: 1,
    bias: 'independent',
    languages: ['ru'],
    description: 'The Insider - Investigative journalism',
    bypassQuarantine: true,
    weight: 1.3,
    region: 'russia'
  },
  
  'mediazona': {
    telegramUsername: 'mediazzzona',
    tier: 1,
    bias: 'independent',
    languages: ['ru'],
    description: 'Mediazona - Human rights journalism',
    bypassQuarantine: true,
    weight: 1.2,
    region: 'russia'
  },
  
  // --- Russian Business/News ---
  'kommersant': {
    telegramUsername: 'kommersant',
    tier: 1,
    bias: 'independent',
    languages: ['ru'],
    description: 'Kommersant business newspaper',
    bypassQuarantine: true,
    weight: 1.2,
    region: 'russia'
  },
  
  'rbc': {
    telegramUsername: 'rbc_news',
    tier: 1,
    bias: 'independent',
    languages: ['ru'],
    description: 'RBC News',
    bypassQuarantine: true,
    weight: 1.2,
    region: 'russia'
  },
  
  // --- Western Public Broadcasters ---
  'bbc_russian': {
    telegramUsername: 'bbcrussian',
    tier: 1,
    bias: 'western_public',
    languages: ['ru'],
    description: 'BBC Russian Service',
    bypassQuarantine: true,
    weight: 1.2,
    region: 'russia'
  },
  
  'rferl': {
    telegramUsername: 'radiosvoboda',
    tier: 1,
    bias: 'western_public',
    languages: ['uk', 'ru'],
    description: 'Radio Free Europe / Radio Liberty',
    bypassQuarantine: true,
    weight: 1.2,
    region: 'ukraine'
  },
  
  // --- Ukrainian Official ---
  'deepstate': {
    telegramUsername: 'DeepStateUA',
    tier: 1,
    bias: 'ukrainian_official',
    languages: ['uk', 'en'],
    description: 'DeepState Map Project',
    bypassQuarantine: true,
    weight: 1.2,
    region: 'ukraine'
  },
  
  // --- OSINT ---
  'cit': {
    telegramUsername: 'CITeam',
    tier: 1,
    bias: 'independent_osint',
    languages: ['en', 'ru'],
    description: 'Conflict Intelligence Team - OSINT',
    bypassQuarantine: true,
    weight: 1.3,
    region: 'global'
  },
  
  // ══════════════════════════════════════════════════════════════════════════
  // TIER 2 — HIGH-VOLUME SOURCES (Milblogs, Aggregators)
  // ══════════════════════════════════════════════════════════════════════════
  
  // --- Russian Military Bloggers ---
  'rybar': {
    telegramUsername: 'rybar',
    tier: 2,
    bias: 'russian_milblog',
    languages: ['ru'],
    description: 'Rybar - Russian military analysis with maps',
    bypassQuarantine: true,
    weight: 1.0,
    region: 'ukraine'
  },
  
  'dva_majors': {
    telegramUsername: 'dva_majors',
    tier: 2,
    bias: 'russian_milblog',
    languages: ['ru'],
    description: 'Two Majors - Russian military commentary',
    bypassQuarantine: true,
    weight: 0.9,
    region: 'ukraine'
  },
  
  'wargonzo': {
    telegramUsername: 'wargonzo',
    tier: 2,
    bias: 'russian_milblog',
    languages: ['ru'],
    description: 'WarGonzo - Semyon Pegov',
    bypassQuarantine: true,
    weight: 0.9,
    region: 'ukraine'
  },
  
  // --- News Aggregators ---
  'mash': {
    telegramUsername: 'breakingmash',
    tier: 2,
    bias: 'aggregator',
    languages: ['ru'],
    description: 'Mash - Breaking news',
    bypassQuarantine: true,
    weight: 0.8,
    region: 'russia'
  },
  
  'shot': {
    telegramUsername: 'shot_shot',
    tier: 2,
    bias: 'aggregator',
    languages: ['ru'],
    description: 'Shot - News aggregator',
    bypassQuarantine: true,
    weight: 0.8,
    region: 'russia'
  },
  
  'baza': {
    telegramUsername: 'bazabazon',
    tier: 2,
    bias: 'tabloid',
    languages: ['ru'],
    description: 'Baza - Investigative/tabloid',
    bypassQuarantine: true,
    weight: 0.9,
    region: 'russia'
  },
  
  'sota': {
    telegramUsername: 'sotaproject',
    tier: 2,
    bias: 'independent',
    languages: ['ru'],
    description: 'SOTA Project - Protest coverage',
    bypassQuarantine: true,
    weight: 1.0,
    region: 'russia'
  },
  
  // --- Ukrainian Military Journalists ---
  'butusov': {
    telegramUsername: 'ButusovPlus',
    tier: 2,
    bias: 'ukrainian_official',
    languages: ['uk', 'ru'],
    description: 'Yuri Butusov - Military journalist',
    bypassQuarantine: true,
    weight: 1.0,
    region: 'ukraine'
  },
  
  // ══════════════════════════════════════════════════════════════════════════
  // TIER 3 — STATE/OFFICIAL SOURCES
  // ══════════════════════════════════════════════════════════════════════════
  
  'tass': {
    telegramUsername: 'tass_agency',
    tier: 3,
    bias: 'state_media',
    languages: ['ru', 'en'],
    description: 'TASS - Russian state news agency',
    bypassQuarantine: true,
    weight: 0.7,
    region: 'russia'
  },
  
  'ria': {
    telegramUsername: 'ria_novosti',
    tier: 3,
    bias: 'state_media',
    languages: ['ru'],
    description: 'RIA Novosti - Russian state media',
    bypassQuarantine: true,
    weight: 0.6,
    region: 'russia'
  },
  
  'mod_russia': {
    telegramUsername: 'mod_russia',
    tier: 3,
    bias: 'russian_official',
    languages: ['ru'],
    description: 'Russian Ministry of Defense',
    bypassQuarantine: true,
    weight: 0.6,
    region: 'russia'
  }
};

// ══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ══════════════════════════════════════════════════════════════════════════

/**
 * Get source config by internal key OR by telegramUsername
 */
export function getTelegramSourceConfig(keyOrUsername: string): TelegramSourceConfig | null {
  if (!keyOrUsername) return null;
  
  // Direct key match
  if (TELEGRAM_SOURCES[keyOrUsername]) {
    return TELEGRAM_SOURCES[keyOrUsername];
  }
  
  // Search by telegramUsername (case-insensitive)
  const normalized = keyOrUsername.toLowerCase().replace(/^@/, '');
  for (const [_, config] of Object.entries(TELEGRAM_SOURCES)) {
    if (config.telegramUsername.toLowerCase() === normalized) {
      return config;
    }
  }
  
  return null;
}

/**
 * Get all Telegram usernames for MTProto fetching
 */
export function getAllTelegramUsernames(): string[] {
  return Object.values(TELEGRAM_SOURCES).map(c => c.telegramUsername);
}

/**
 * Check if a username is in our registry
 */
export function isRegisteredChannel(username: string): boolean {
  return getTelegramSourceConfig(username) !== null;
}

/**
 * Get source tier
 */
export function getSourceTier(username: string): SourceTier | null {
  const config = getTelegramSourceConfig(username);
  return config?.tier ?? null;
}

/**
 * Get source weight
 */
export function getSourceWeight(username: string): number {
  const config = getTelegramSourceConfig(username);
  return config?.weight ?? 0.5;
}

/**
 * Check if should bypass quarantine
 */
export function shouldBypassQuarantine(username: string): boolean {
  const config = getTelegramSourceConfig(username);
  return config?.bypassQuarantine ?? false;
}

/**
 * Get sources by tier (returns telegramUsernames)
 */
export function getSourcesByTier(tier: SourceTier): string[] {
  return Object.values(TELEGRAM_SOURCES)
    .filter(config => config.tier === tier)
    .map(config => config.telegramUsername);
}

/**
 * Get tier 1 sources
 */
export function getTier1Sources(): string[] {
  return getSourcesByTier(1);
}

/**
 * Get bias label for display
 */
export function getBiasLabel(username: string): string | null {
  const config = getTelegramSourceConfig(username);
  if (!config) return null;
  
  const labels: Record<SourceBias, string> = {
    'independent': 'Independent',
    'independent_osint': 'Independent OSINT',
    'western_public': 'Western Public Media',
    'russian_milblog': 'Russian Military Blogger',
    'ukrainian_official': 'Ukrainian Official',
    'russian_official': 'Russian Official',
    'state_media': 'State Media',
    'nationalist': 'Nationalist',
    'aggregator': 'Aggregator',
    'tabloid': 'Tabloid',
    'unknown': 'Unknown'
  };
  
  return labels[config.bias];
}

/**
 * Check if sources include at least one Tier 1
 */
export function hasTier1Source(sources: string[]): boolean {
  return sources.some(source => getSourceTier(source) === 1);
}

/**
 * Get bias distribution from a list of sources
 */
export function getBiasDistribution(sources: string[]): Record<SourceBias, number> {
  const distribution: Partial<Record<SourceBias, number>> = {};
  
  for (const source of sources) {
    const config = getTelegramSourceConfig(source);
    if (config) {
      distribution[config.bias] = (distribution[config.bias] || 0) + 1;
    }
  }
  
  return distribution as Record<SourceBias, number>;
}

/**
 * Check if claim is corroborated across bias lines
 */
export function checkCrossBiasCorroboration(sources: string[]): {
  corroborated: boolean;
  opposingBiases: string[];
  biasGroups: number;
} {
  const biases = new Set<SourceBias>();
  
  for (const source of sources) {
    const config = getTelegramSourceConfig(source);
    if (config) {
      biases.add(config.bias);
    }
  }
  
  const hasRussianPro = biases.has('russian_milblog') || biases.has('state_media') || 
                        biases.has('nationalist') || biases.has('russian_official');
  const hasUkrainian = biases.has('ukrainian_official');
  const hasIndependent = biases.has('independent') || biases.has('independent_osint');
  const hasWestern = biases.has('western_public');
  
  const opposingPairs: string[] = [];
  
  if (hasRussianPro && hasUkrainian) opposingPairs.push('Russian + Ukrainian');
  if (hasRussianPro && hasWestern) opposingPairs.push('Russian + Western');
  if (hasIndependent && hasRussianPro) opposingPairs.push('Independent + Pro-Russian');
  if (hasIndependent && hasUkrainian) opposingPairs.push('Independent + Ukrainian');
  
  let biasGroups = 0;
  if (hasRussianPro) biasGroups++;
  if (hasUkrainian) biasGroups++;
  if (hasIndependent) biasGroups++;
  if (hasWestern) biasGroups++;
  
  return {
    corroborated: opposingPairs.length > 0 || biasGroups >= 2,
    opposingBiases: opposingPairs,
    biasGroups
  };
}

/**
 * Calculate weighted evidence score from sources
 */
export function calculateWeightedScore(sources: string[]): {
  totalWeight: number;
  tierContributions: Record<SourceTier, number>;
  cappedScore: number;
} {
  const TIER_CAPS = { 1: 0.50, 2: 0.35, 3: 0.15 };
  
  const tierTotals: Record<SourceTier, number> = { 1: 0, 2: 0, 3: 0 };
  let totalWeight = 0;
  
  for (const source of sources) {
    const config = getTelegramSourceConfig(source);
    if (config) {
      tierTotals[config.tier] += config.weight;
      totalWeight += config.weight;
    }
  }
  
  let cappedScore = 0;
  for (const tier of [1, 2, 3] as SourceTier[]) {
    const contribution = totalWeight > 0 ? tierTotals[tier] / totalWeight : 0;
    const cappedContribution = Math.min(contribution, TIER_CAPS[tier]);
    cappedScore += cappedContribution * tierTotals[tier];
  }
  
  return {
    totalWeight,
    tierContributions: {
      1: tierTotals[1],
      2: tierTotals[2],
      3: tierTotals[3]
    },
    cappedScore
  };
}
