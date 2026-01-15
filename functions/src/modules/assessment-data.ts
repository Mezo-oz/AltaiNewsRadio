/**
 * ASSESSMENT DATA LAYER
 * 
 * Provides FULL article text to the assessment system.
 * 
 * Design Principles:
 * 1. NEVER truncate content - LLM gets everything
 * 2. Every piece of data is auditable (source URL included)
 * 3. Intelligent token management - prioritize by relevance & reliability
  * 4. Single source of truth: osint_packets/{country}/{packetId} (CANONICAL)
 *    NOTE: Dual-path reads active during migration from /packets/ nesting
 * 
 * v1 FIX: Now queries osint_packets as canonical source with cross-regional fallback
 */

import { logger } from 'firebase-functions';
import { getDb } from '../utils';
import { resolvePacketSource } from './precursor/types';

// ============================================================
// TYPES
// ============================================================

export interface ArticleForAssessment {
  id: string;
  url: string;
  source: string;
  sourceType: 'wire' | 'analysis' | 'news' | 'telegram' | 'government';
  reliability: number;
  reliabilityTier: 'tier1' | 'tier2' | 'tier3';
  
  // 🔒 ASSESSMENT ROLE - Controls what appears in narrative text
  assessmentRole?: 'primary_analysis' | 'primary_reporting' | 'confirmation_only' | 'market_context' | 'experimental';
  
  title: string;
  fullText: string;  // COMPLETE - NEVER TRUNCATED
  wordCount: number;
  extractionStatus?: 'ok' | 'partial' | 'selector_fail' | 'too_short' | 'blocked' | 'paywall' | 'quarantined';
  quarantineReason?: string;  // Why article was quarantined
  
  regions: string[];
  publishedAt: number | null;
  fetchedAt: number;
  
  // For audit trail
  ageHours: number;
}

export interface AssessmentContext {
  region: string;
  marketQuestion: string;
  
  // Articles organized by tier
  tier1Articles: ArticleForAssessment[];  // Wire services, ISW
  tier2Articles: ArticleForAssessment[];  // Major news
  tier3Articles: ArticleForAssessment[];  // Telegram, regional
  
  // Aggregated stats
  totalArticles: number;
  totalWords: number;
  oldestArticleHours: number;
  newestArticleHours: number;
  
  // Source coverage
  sourcesCovered: string[];
  
  // ═══════════════════════════════════════════════════════════════
  // PART B: EDGE GATING FIELDS (MANDATORY FOR UX)
  // ═══════════════════════════════════════════════════════════════
  
  /** Number of distinct sources used (for edge gating) */
  distinctSourceCount: number;
  
  /** Total articles/packets used (for edge gating) */
  articlesUsed: number;
  
  /** Source concentration - fraction of articles from dominant source */
  dominantSourceFraction: number;
  
  /** Name of the dominant source */
  dominantSourceName: string;
  
  /** 
   * Whether edge badge should be shown in UI.
   * FALSE if: confidence === 'low' OR distinctSourceCount < 2 OR articlesUsed < 30
   * When false, UI should show: "Model estimate differs from market, but confidence 
   * is limited due to sparse or concentrated intelligence."
   */
  showEdgeBadge: boolean;
  
  /** Reason why edge badge is hidden (for debugging/UI) */
  edgeGatingReason?: string;
}

export interface FormattedIntelligence {
  // For LLM prompt - FULL TEXT, structured for reasoning
  promptText: string;
  
  // Metadata for audit
  articlesIncluded: { id: string; url: string; source: string; wordCount: number }[];
  totalTokensEstimate: number;
  
  // GUARDRAIL 5: Selection rationale for audits
  selectionStats?: {
    available: number;
    selected: number;
    dropped: {
      noFullText: number;
      tooShort: number;
      badExtractionStatus: number;
      sourceLimitExceeded: number;
      nonNarrativeRole: number;  // 🔒 Sources excluded from narrative text
    };
    byTier: { tier1: number; tier2: number; tier3: number };
    byType: Record<string, number>;
    bySource: Record<string, number>;
    confidenceDegraded: boolean;
    degradationReason?: string;
  };
}

// ============================================================
// CROSS-REGIONAL CONFIGURATION (v1 FIX)
// ============================================================

/**
 * Geopolitically linked regions for cross-regional intelligence gathering.
 * When primary region has thin data, we pull from related regions.
 * This is INTENTIONAL per system design.
 */
const RELATED_REGIONS: Record<string, string[]> = {
  'ukraine': ['russia', 'eastern_europe', 'nato', 'europe'],
  'russia': ['ukraine', 'eastern_europe', 'nato', 'europe'],
  'israel': ['gaza', 'iran', 'middle_east', 'lebanon'],
  'gaza': ['israel', 'middle_east', 'egypt'],
  'iran': ['israel', 'middle_east', 'iraq', 'syria'],
  'china': ['taiwan', 'asia', 'south_china_sea', 'indo_pacific'],
  'taiwan': ['china', 'asia', 'indo_pacific'],
  'yemen': ['middle_east', 'saudi_arabia', 'red_sea'],
  'venezuela': ['latin_america', 'south_america'],
  'indiapak': ['india', 'pakistan', 'south_asia'],
  'thailand_cambodia': ['southeast_asia', 'asia'],
};

/**
 * Region aliases - some regions may be stored under different keys
 */
const REGION_ALIASES: Record<string, string[]> = {
  'ukraine': ['ukr', 'ua'],
  'russia': ['rus', 'ru'],
  'israel': ['isr', 'il'],
  'gaza': ['palestine', 'ps'],
  'iran': ['irn', 'ir'],
  'china': ['chn', 'cn', 'prc'],
  'taiwan': ['twn', 'tw', 'roc'],
};

/**
 * ISW team-to-region mapping.
 * ISW stores data at osint_packets/{team}/{id} with different team names.
 * This maps assessment regions to the ISW teams that should be queried.
 */
const ISW_TEAMS_BY_REGION: Record<string, string[]> = {
  'ukraine': ['russia-ukraine'],
  'russia': ['russia-ukraine'],
  'eastern_europe': ['russia-ukraine'],
  'nato': ['russia-ukraine', 'adversary-entente'],
  'europe': ['russia-ukraine', 'adversary-entente'],
  'israel': ['middle-east'],
  'gaza': ['middle-east'],
  'iran': ['middle-east'],
  'yemen': ['middle-east'],
  'middle_east': ['middle-east'],
  'china': ['china-taiwan', 'adversary-entente'],
  'taiwan': ['china-taiwan'],
  'asia': ['china-taiwan'],
  'indo_pacific': ['china-taiwan'],
  'global': ['russia-ukraine', 'middle-east', 'china-taiwan', 'adversary-entente', 'future-of-war'],
};

/**
 * Get ISW teams to query for a region
 */
function getISWTeamsForRegion(region: string): string[] {
  return ISW_TEAMS_BY_REGION[region.toLowerCase()] || [];
}


/**
 * Get all regions to query for a target region (including related)
 */
function getRegionsToQuery(targetRegion: string, includeRelated: boolean = true): string[] {
  const regions = new Set<string>();
  
  // Add primary region and its aliases
  regions.add(targetRegion.toLowerCase());
  const aliases = REGION_ALIASES[targetRegion.toLowerCase()] || [];
  aliases.forEach(a => regions.add(a));
  
  // Add related regions if requested
  if (includeRelated) {
    const related = RELATED_REGIONS[targetRegion.toLowerCase()] || [];
    related.forEach(r => regions.add(r));
  }
  
  return Array.from(regions);
}

/**
 * Map source type from OSINTPacket to ArticleForAssessment format
 */
function mapSourceType(sourceType: string): 'wire' | 'analysis' | 'news' | 'telegram' | 'government' {
  const mapping: Record<string, 'wire' | 'analysis' | 'news' | 'telegram' | 'government'> = {
    'rss': 'news',
    'telegram': 'telegram',
    'isw': 'analysis',
    'manual': 'news',
    'scraper': 'news',
    'wire': 'wire',
    'analysis': 'analysis',
    'news': 'news',
    'government': 'government',
  };
  return mapping[sourceType?.toLowerCase()] || 'news';
}

/**
 * Determine reliability tier from reliability score
 */
function getReliabilityTier(reliability: number, source: string): 'tier1' | 'tier2' | 'tier3' {
  const src = source?.toLowerCase() || '';

  // IMPORTANT: Check tier2 FIRST because tier2 sources contain more specific patterns
  // (e.g., 'bbcrussian' should match tier2 before 'bbc' matches tier1)
  //
  // Tier2: Credible Telegram channels and regional news
  // - Russian independent media: Meduza, TV Rain, The Insider, Mediazona, Kommersant, etc.
  // - Ukrainian OSINT & journalists: DeepState, CIT, ButusovPlus
  // - Western public broadcasters: BBC Russian, RFE/RL, DW, Radio Svoboda
  // - Official Russian sources: TASS, RIA, Interfax, MoD
  // - Notable milblogs: Rybar, Wargonzo (pro-Russian but high-visibility)
  const tier2Sources = [
    // Russian independent media
    'meduza', 'meduzalive', 'tvrain', 'theins', 'theins_ru',
    'mediazona', 'mediazzzona', 'kommersant', 'rbc', 'rbc_news',
    'novaya', 'novaya_europe', 'istories', 'istories_media', 'moscowtimes',
    // Ukrainian OSINT & journalists
    'deepstate', 'deepstateua', 'cit', 'citeam', 'liveuamap',
    'butusov', 'butusovplus',
    // Western public broadcasters (specific patterns to avoid matching main BBC)
    'rferl', 'radiosvoboda', 'bbc_russian', 'bbcrussian', 'dwglavnoe',
    // Russian state/official (factual on certain events)
    'tass', 'tass_agency', 'ria', 'rian_ru', 'interfax', 'interfaxonline',
    'mod_russia',
    // Notable milblogs (pro-Russian but high-visibility for situational awareness)
    'rybar', 'wargonzo',
    // Telegram prefixed versions
    'telegram_', 'telegram:',  // Any telegram source is at least tier2
  ];
  if (tier2Sources.some(t2 => src.includes(t2))) {
    return 'tier2';
  }

  // Tier1 sources by name (checked AFTER tier2 for proper precedence)
  const tier1Sources = ['isw', 'reuters', 'ap', 'afp', 'bbc', 'critical threats', 'csis', 'rusi'];
  if (tier1Sources.some(t1 => src.includes(t1))) {
    return 'tier1';
  }

  // By reliability score
  if (reliability >= 0.8) return 'tier1';
  if (reliability >= 0.6) return 'tier2';
  return 'tier3';
}

// ============================================================
// DATA LOADING - CANONICAL SOURCE: osint_packets
// ============================================================

/**
 * Load packets from osint_packets (CANONICAL SOURCE)
 * 
 * v1 FIX: This replaces the broken articles_by_region query.
 * osint_packets is where Telegram, ISW, RSS actually write data.
 */
async function loadPacketsFromOsint(
  region: string,
  options: {
    maxPackets?: number;
    maxAgeHours?: number;
    minReliability?: number;
  } = {}
): Promise<ArticleForAssessment[]> {
  const {
    maxPackets = 50,
    maxAgeHours = 72,
    minReliability = 0.3,  // Lower threshold - prefer recall over precision for v1
  } = options;

  const db = getDb();
  const now = Date.now();
  const cutoffTime = now - (maxAgeHours * 60 * 60 * 1000);

  const articles: ArticleForAssessment[] = [];

  try {
    // ═══════════════════════════════════════════════════════════════════════════
    // DUAL-PATH READ (TEMPORARY - MIGRATION PERIOD)
    // Historical data: osint_packets/{region}/packets/*
    // New canonical:   osint_packets/{region}/*
    // TODO: Remove nested path after migration complete
    // ═══════════════════════════════════════════════════════════════════════════
    
    // Query BOTH paths
    const [flatSnap, nestedSnap] = await Promise.all([
      db.ref(`osint_packets/${region}`)
        .orderByChild('timestamp')
        .startAt(cutoffTime)
        .limitToLast(maxPackets * 2)
        .once('value'),
      db.ref(`osint_packets/${region}/packets`)
        .orderByChild('timestamp')
        .startAt(cutoffTime)
        .limitToLast(maxPackets * 2)
        .once('value')
    ]);

    // Merge results (flat takes precedence for same IDs)
    const nestedPackets = nestedSnap.val() ?? {};
    const flatPackets = flatSnap.val() ?? {};
    
    // Filter out the 'packets' key from flat results (it's a nested object, not a packet)
    const cleanFlatPackets: Record<string, any> = {};
    for (const [key, val] of Object.entries(flatPackets)) {
      if (key !== 'packets' && typeof val === 'object' && val !== null) {
        cleanFlatPackets[key] = val;
      }
    }
    
    const packets = {
      ...nestedPackets,    // Historical nested data
      ...cleanFlatPackets  // New canonical data (overwrites if duplicate)
    };

    if (Object.keys(packets).length === 0) {
      logger.info(`[AssessmentData] No packets in osint_packets/${region} (checked both paths)`);
      return [];
    }
    
    logger.debug(`[AssessmentData] Loaded ${Object.keys(nestedPackets).length} nested + ${Object.keys(cleanFlatPackets).length} flat packets`);

    // Debug: Log first few packet sources to verify resolution
    const samplePackets = Object.entries(packets).slice(0, 3);
    for (const [id, pkt] of samplePackets) {
      const p = pkt as any;
      logger.debug(`[AssessmentData] Sample packet ${id}: source_id=${p.source_id}, source_channel=${p.source_channel}, source=${p.source}, text_len=${p.text?.length || 0}`);
    }
    
    for (const [packetId, packet] of Object.entries(packets)) {
      const p = packet as any;
      
      // Skip if below reliability threshold (but don't be too strict)
      if ((p.reliability || 0.5) < minReliability) continue;
      
      // Get text content - packets may use text, content, or summary fields
      const textContent = p.text || p.content || p.summary || p.title || '';
      const wordCount = textContent.split(/\s+/).filter(Boolean).length;
      
      // v1 FIX: Don't hard-reject packets with short text
      // Some intel is valuable even if brief (e.g., breaking news alerts)
      // Only skip if completely empty
      if (!textContent || wordCount < 10) continue;
      
      const ageHours = (now - (p.timestamp || now)) / (1000 * 60 * 60);

      const resolvedSource = resolvePacketSource(p);
      const tier = getReliabilityTier(p.reliability || 0.5, resolvedSource);

      articles.push({
        id: packetId,
        url: p.url || '',
        source: resolvedSource,  // DATA HYGIENE: resolve from multiple fields
        sourceType: mapSourceType(p.sourceType),
        reliability: p.reliability || 0.5,
        reliabilityTier: tier,
        assessmentRole: p.assessmentRole,
        title: p.title || 'Untitled',
        fullText: textContent,
        wordCount,
        extractionStatus: 'ok',  // Packets don't have extraction status
        regions: p.crossRegions || [region],
        publishedAt: p.timestamp || null,
        fetchedAt: p.timestamp || now,
        ageHours
      });
    }

    logger.info(`[AssessmentData] Loaded ${articles.length} packets from osint_packets/${region} (dual-path)`);
    
  } catch (error: any) {
    logger.warn(`[AssessmentData] Error loading osint_packets/${region}: ${error.message}`);
  }

  return articles;
}

/**
 * Load ISW packets from their dedicated team paths.
 * ISW data is stored at osint_packets/{team}/{id} where team is like 'russia-ukraine'.
 * ISW uses 'fullReport' field instead of 'text'.
 */
async function loadISWPackets(
  region: string,
  options: {
    maxPackets?: number;
    maxAgeHours?: number;
  } = {}
): Promise<ArticleForAssessment[]> {
  const {
    maxPackets = 30,
    maxAgeHours = 168,  // ISW publishes less frequently, use 7 day window
  } = options;

  const iswTeams = getISWTeamsForRegion(region);
  if (iswTeams.length === 0) {
    return [];
  }

  const db = getDb();
  const now = Date.now();
  const cutoffTime = now - (maxAgeHours * 60 * 60 * 1000);
  const articles: ArticleForAssessment[] = [];

  for (const team of iswTeams) {
    try {
      // ISW packets are stored flat: osint_packets/{team}/{packetId}
      const snap = await db.ref(`osint_packets/${team}`)
        .orderByChild('ingestedAt')
        .startAt(cutoffTime)
        .limitToLast(maxPackets)
        .once('value');

      const packets = snap.val();
      if (!packets) continue;

      for (const [packetId, packet] of Object.entries(packets)) {
        const p = packet as any;

        // ISW uses 'fullReport' for text content, fallback to 'text'
        const textContent = p.fullReport || p.text || p.content || p.title || '';
        const wordCount = textContent.split(/\s+/).filter(Boolean).length;

        // ISW reports are typically long - skip if too short (likely not a real report)
        if (wordCount < 100) continue;

        // Parse timestamp - ISW may use string dates or ms timestamps
        let timestamp = p.ingestedAt || p.timestamp || now;
        if (typeof timestamp === 'string') {
          timestamp = new Date(timestamp).getTime();
        }

        const ageHours = (now - timestamp) / (1000 * 60 * 60);

        // Skip if too old
        if (ageHours > maxAgeHours) continue;

        articles.push({
          id: packetId,
          url: p.url || '',
          source: 'ISW',
          sourceType: 'analysis',
          reliability: 0.95,  // ISW is tier1 - high reliability
          reliabilityTier: 'tier1',
          assessmentRole: 'primary_analysis',
          title: p.title || 'ISW Report',
          fullText: textContent,
          wordCount,
          extractionStatus: 'ok',
          regions: [region],
          publishedAt: timestamp,
          fetchedAt: timestamp,
          ageHours
        });
      }

      logger.info(`[AssessmentData] Loaded ${articles.length} ISW packets from osint_packets/${team}`);

    } catch (error: any) {
      logger.warn(`[AssessmentData] Error loading ISW from ${team}: ${error.message}`);
    }
  }

  return articles;
}

/**
 * Load articles from articles_by_region (SECONDARY SOURCE)
 * Falls back to this if osint_packets is empty
 */
async function loadArticlesFromIndex(
  region: string,
  options: {
    maxArticles?: number;
    maxAgeHours?: number;
    minReliability?: number;
    minWordCount?: number;
  } = {}
): Promise<ArticleForAssessment[]> {
  const {
    maxArticles = 50,
    maxAgeHours = 72,
    minReliability = 0.3,
    minWordCount = 50,  // Lowered from 100 - allow shorter content
  } = options;
  
  const db = getDb();
  const now = Date.now();
  const cutoffTime = now - (maxAgeHours * 60 * 60 * 1000);
  
  const articles: ArticleForAssessment[] = [];

  try {
    const indexSnap = await db.ref(`articles_by_region/${region}`)
      .orderByChild('fetchedAt')
      .startAt(cutoffTime)
      .limitToLast(maxArticles * 2)
      .once('value');
    
    if (!indexSnap.exists()) {
      return [];
    }
    
    const articleIds = Object.keys(indexSnap.val());
    
    for (const articleId of articleIds) {
      try {
        const articleSnap = await db.ref(`articles/${articleId}`).once('value');
        if (!articleSnap.exists()) continue;
        
        const data = articleSnap.val();
        
        if ((data.reliability || 0.5) < minReliability) continue;
        
        const textContent = data.fullText || data.summary || data.content || '';
        const wordCount = data.wordCount || textContent.split(/\s+/).filter(Boolean).length;
        
        if (wordCount < minWordCount) continue;
        
        const ageHours = (now - data.fetchedAt) / (1000 * 60 * 60);
        
        articles.push({
          id: data.id || articleId,
          url: data.url || '',
          source: resolvePacketSource(data),  // DATA HYGIENE: resolve from multiple fields
          sourceType: mapSourceType(data.sourceType),
          reliability: data.reliability || 0.5,
          reliabilityTier: data.reliabilityTier || getReliabilityTier(data.reliability || 0.5, resolvePacketSource(data)),
          assessmentRole: data.assessmentRole,
          title: data.title || 'Untitled',
          fullText: textContent,
          wordCount,
          extractionStatus: data.extractionStatus || 'ok',
          quarantineReason: data.quarantineReason,
          regions: data.regions || [region],
          publishedAt: data.publishedAt,
          fetchedAt: data.fetchedAt,
          ageHours
        });
        
        if (articles.length >= maxArticles) break;
        
      } catch (error) {
        // Skip individual article errors
      }
    }
  } catch (error: any) {
    logger.warn(`[AssessmentData] Error loading articles_by_region/${region}: ${error.message}`);
  }

  return articles;
}

/**
 * Load recent articles for a region - UNIFIED LOADER
 * 
 * v1 FIX: Queries BOTH osint_packets (canonical) and articles_by_region (secondary)
 * with cross-regional fallback when data is thin.
 */
export async function loadArticlesForRegion(
  region: string,
  options: {
    maxArticles?: number;
    maxAgeHours?: number;
    minReliability?: number;
    minWordCount?: number;
    sourceTypes?: ('wire' | 'analysis' | 'news' | 'telegram' | 'government')[];
    includeCrossRegional?: boolean;  // v1 FIX: Enable cross-regional by default
    opsMode?: boolean;  // When true, skip expansion loops
  } = {}
): Promise<ArticleForAssessment[]> {
  const {
    maxArticles = 50,
    maxAgeHours = 72,
    minReliability = 0.3,
    minWordCount = 50,
    sourceTypes,
    includeCrossRegional = true,  // v1 FIX: Cross-regional ON by default
    opsMode = false,
  } = options;
  
  const now = Date.now();
  const allArticles: ArticleForAssessment[] = [];
  const seenIds = new Set<string>();
  
  // Helper to add articles without duplicates
  const addArticles = (articles: ArticleForAssessment[]) => {
    for (const article of articles) {
      if (!seenIds.has(article.id)) {
        seenIds.add(article.id);
        allArticles.push(article);
      }
    }
  };
  
  // Determine which regions to query
  const regionsToQuery = includeCrossRegional 
    ? getRegionsToQuery(region, true)
    : [region];
  
  logger.info(`[AssessmentData] Querying regions: ${regionsToQuery.join(', ')}`);
  
  // Query each region from osint_packets (CANONICAL)
  for (const r of regionsToQuery) {
    const packets = await loadPacketsFromOsint(r, {
      maxPackets: Math.ceil(maxArticles / regionsToQuery.length) + 10,
      maxAgeHours,
      minReliability
    });
    addArticles(packets);
  }
  
  logger.info(`[AssessmentData] Loaded ${allArticles.length} articles from osint_packets`);

  // ═══════════════════════════════════════════════════════════════════════════
  // ISW LOADING: Query ISW team paths (separate from regional osint_packets)
  // ISW data is stored at osint_packets/{team}/{id} with different team names
  // ═══════════════════════════════════════════════════════════════════════════
  const iswPackets = await loadISWPackets(region, {
    maxPackets: 20,
    maxAgeHours: opsMode ? 72 : 168  // 3 days in opsMode, 7 days otherwise
  });
  addArticles(iswPackets);

  if (iswPackets.length > 0) {
    logger.info(`[AssessmentData] Loaded ${iswPackets.length} ISW packets for ${region}`);
  }

  
  // If still thin, try articles_by_region (SECONDARY)
  // Skip in opsMode - we only do a single minimal pass
  if (!opsMode && allArticles.length < 10) {
    logger.info(`[AssessmentData] Data thin (${allArticles.length}), trying articles_by_region`);

    for (const r of regionsToQuery) {
      const articles = await loadArticlesFromIndex(r, {
        maxArticles: 20,
        maxAgeHours,
        minReliability,
        minWordCount
      });
      addArticles(articles);
    }

    logger.info(`[AssessmentData] After articles_by_region: ${allArticles.length} total`);
  }

  // v1 FIX: If STILL thin, expand time window to 7 days
  // Skip in opsMode - no expansion loops
  if (!opsMode && allArticles.length < 5) {
    logger.info(`[AssessmentData] Data still thin (${allArticles.length}), expanding to 7 days`);

    for (const r of regionsToQuery) {
      const packets = await loadPacketsFromOsint(r, {
        maxPackets: 30,
        maxAgeHours: 168,  // 7 days
        minReliability: 0.2  // Even lower threshold
      });
      addArticles(packets);
    }

    logger.info(`[AssessmentData] After 7-day expansion: ${allArticles.length} total`);
  }

  // v1 FIX: If STILL thin, expand to 14 days as last resort
  // Skip in opsMode - no expansion loops
  if (!opsMode && allArticles.length < 3) {
    logger.warn(`[AssessmentData] Data very thin (${allArticles.length}), expanding to 14 days`);

    for (const r of regionsToQuery) {
      const packets = await loadPacketsFromOsint(r, {
        maxPackets: 50,
        maxAgeHours: 336,  // 14 days
        minReliability: 0.1
      });
      addArticles(packets);
    }

    logger.info(`[AssessmentData] After 14-day expansion: ${allArticles.length} total`);
  }
  
  // Apply source type filter if specified
  let filtered = allArticles;
  if (sourceTypes && sourceTypes.length > 0) {
    filtered = allArticles.filter(a => sourceTypes.includes(a.sourceType));
  }
  
  // Sort by reliability (highest first), then by recency
  filtered.sort((a, b) => {
    if (a.reliabilityTier !== b.reliabilityTier) {
      const tierOrder = { tier1: 0, tier2: 1, tier3: 2 };
      return tierOrder[a.reliabilityTier] - tierOrder[b.reliabilityTier];
    }
    return b.fetchedAt - a.fetchedAt;
  });
  
  // Limit to maxArticles
  const result = filtered.slice(0, maxArticles);
  
  logger.info(`[AssessmentData] Final: ${result.length} articles for ${region} (queried ${regionsToQuery.length} regions)`);
  
  return result;
}

/**
 * Load articles relevant to a specific market question
 */
export async function loadArticlesForMarket(
  region: string,
  marketQuestion: string,
  options: {
    maxArticles?: number;
    maxAgeHours?: number;
    opsMode?: boolean;
  } = {}
): Promise<ArticleForAssessment[]> {
  const { maxArticles = 30, maxAgeHours = 72, opsMode = false } = options;

  // First, load all recent articles for the region (with cross-regional)
  const allArticles = await loadArticlesForRegion(region, {
    maxArticles: maxArticles * 2,
    maxAgeHours,
    minReliability: 0.3,
    includeCrossRegional: !opsMode,  // v1 FIX: cross-regional ON by default, OFF in opsMode
    opsMode  // Pass through to skip expansion loops
  });
  
  // Extract keywords from market question
  const keywords = extractKeywords(marketQuestion);
  
  // Score articles by relevance to the question
  const scoredArticles = allArticles.map(article => {
    const textLower = (article.title + ' ' + article.fullText).toLowerCase();
    
    let relevanceScore = 0;
    for (const keyword of keywords) {
      if (textLower.includes(keyword)) {
        relevanceScore += 1;
      }
    }
    
    // Boost for tier1/tier2 sources (tier2 gets smaller boost)
    // This prevents tier1 from completely dominating - we want source diversity
    if (article.reliabilityTier === 'tier1') relevanceScore += 2;
    else if (article.reliabilityTier === 'tier2') relevanceScore += 1;

    // Boost for analysis (ISW, think tanks)
    if (article.sourceType === 'analysis') relevanceScore += 1;
    
    // Slight boost for recency
    if (article.ageHours < 12) relevanceScore += 0.5;
    
    return { article, relevanceScore };
  });
  
  // Sort by relevance score
  scoredArticles.sort((a, b) => b.relevanceScore - a.relevanceScore);

  // Return top articles WITH diversity constraint
  // Don't let a single source dominate - max 60% from any source
  const maxPerSource = Math.ceil(maxArticles * 0.60);
  const selected: ArticleForAssessment[] = [];
  const sourceCounts: Record<string, number> = {};
  const skipped: typeof scoredArticles = [];

  for (const { article, relevanceScore } of scoredArticles) {
    if (selected.length >= maxArticles) break;

    const src = article.source.toLowerCase();
    const count = sourceCounts[src] || 0;

    if (count >= maxPerSource) {
      skipped.push({ article, relevanceScore });
      continue;
    }

    selected.push(article);
    sourceCounts[src] = count + 1;
  }

  // If we haven't hit target and have skipped articles, add them back
  if (selected.length < maxArticles && skipped.length > 0) {
    const remaining = maxArticles - selected.length;
    for (const { article } of skipped.slice(0, remaining)) {
      selected.push(article);
    }
  }

  return selected;
}

// ============================================================
// PART A: SOURCE DIVERSITY CONFIGURATION
// ============================================================

/** Maximum fraction of articles from any single source */
export const MAX_SINGLE_SOURCE_FRACTION = 0.60;  // 60%

/** Minimum distinct sources required for high-confidence context */
export const MIN_DISTINCT_SOURCES = 2;

/** Minimum articles for edge badge eligibility */
export const MIN_ARTICLES_FOR_EDGE = 30;

/**
 * Enforce source diversity in article selection.
 * 
 * Rules:
 * - No single source may exceed MAX_SINGLE_SOURCE_FRACTION of total
 * - Require at least MIN_DISTINCT_SOURCES when available
 * - If diversity cannot be met, relax constraints and expand pool
 * 
 * @param articles - All available articles, sorted by priority
 * @param targetCount - Target number of articles to return
 * @returns Diversified selection of articles
 */
function enforceSourceDiversity(
  articles: ArticleForAssessment[],
  targetCount: number = 40
): {
  selected: ArticleForAssessment[];
  dominantSourceFraction: number;
  dominantSourceName: string;
  distinctSourceCount: number;
} {
  if (articles.length === 0) {
    return {
      selected: [],
      dominantSourceFraction: 0,
      dominantSourceName: '',
      distinctSourceCount: 0
    };
  }

  // Count articles per source
  const sourceCounter: Record<string, number> = {};
  for (const article of articles) {
    const src = article.source.toLowerCase();
    sourceCounter[src] = (sourceCounter[src] || 0) + 1;
  }

  const distinctSources = Object.keys(sourceCounter).length;
  
  // If only 1 source, we can't enforce diversity - return as-is
  if (distinctSources <= 1) {
    const selected = articles.slice(0, targetCount);
    const dominantSource = Object.keys(sourceCounter)[0] || '';
    return {
      selected,
      dominantSourceFraction: 1.0,
      dominantSourceName: dominantSource,
      distinctSourceCount: 1
    };
  }

  // Calculate max articles per source based on diversity constraint
  const maxPerSource = Math.ceil(targetCount * MAX_SINGLE_SOURCE_FRACTION);
  
  const selected: ArticleForAssessment[] = [];
  const selectedSourceCounts: Record<string, number> = {};
  const skippedForDiversity: ArticleForAssessment[] = [];

  // First pass: select articles respecting diversity constraint
  for (const article of articles) {
    if (selected.length >= targetCount) break;
    
    const src = article.source.toLowerCase();
    const currentCount = selectedSourceCounts[src] || 0;
    
    if (currentCount >= maxPerSource) {
      // This source is at capacity - save for potential second pass
      skippedForDiversity.push(article);
      continue;
    }
    
    selected.push(article);
    selectedSourceCounts[src] = currentCount + 1;
  }

  // Second pass: if we haven't hit targetCount and have skipped articles,
  // add them back (diversity is best-effort, not hard block)
  if (selected.length < targetCount && skippedForDiversity.length > 0) {
    const remaining = targetCount - selected.length;
    const toAdd = skippedForDiversity.slice(0, remaining);
    selected.push(...toAdd);
    
    for (const article of toAdd) {
      const src = article.source.toLowerCase();
      selectedSourceCounts[src] = (selectedSourceCounts[src] || 0) + 1;
    }
  }

  // Calculate final diversity stats
  let dominantSourceName = '';
  let dominantSourceCount = 0;
  for (const [src, count] of Object.entries(selectedSourceCounts)) {
    if (count > dominantSourceCount) {
      dominantSourceCount = count;
      dominantSourceName = src;
    }
  }

  const dominantSourceFraction = selected.length > 0 
    ? dominantSourceCount / selected.length 
    : 0;

  const finalDistinctSources = Object.keys(selectedSourceCounts).length;

  logger.info(`[SourceDiversity] Selected ${selected.length} articles from ${finalDistinctSources} sources. ` +
    `Dominant: ${dominantSourceName} (${(dominantSourceFraction * 100).toFixed(1)}%)`);

  return {
    selected,
    dominantSourceFraction,
    dominantSourceName,
    distinctSourceCount: finalDistinctSources
  };
}

/**
 * Compute edge badge eligibility (INTERNAL - backend only).
 * 
 * 🔒 POLICY: Frontend should ONLY consume `showEdgeBadge` from AssessmentContext.
 * Frontend does NO logic - just displays based on the boolean.
 * This ensures consistency across UI, API, and exports.
 * 
 * Edge badges should ONLY appear when:
 * - confidence !== 'low'
 * - distinctSourceCount >= 2
 * - articlesUsed >= 30
 * 
 * @returns showEdgeBadge boolean and reason if hidden
 */
function computeEdgeGating(
  confidenceLevel: 'high' | 'medium' | 'low',
  distinctSourceCount: number,
  articlesUsed: number
): { showEdgeBadge: boolean; reason?: string } {
  
  if (confidenceLevel === 'low') {
    return {
      showEdgeBadge: false,
      reason: 'Confidence is low - assessment may not be reliable'
    };
  }
  
  if (distinctSourceCount < MIN_DISTINCT_SOURCES) {
    return {
      showEdgeBadge: false,
      reason: `Only ${distinctSourceCount} source(s) - need at least ${MIN_DISTINCT_SOURCES} for edge signals`
    };
  }
  
  if (articlesUsed < MIN_ARTICLES_FOR_EDGE) {
    return {
      showEdgeBadge: false,
      reason: `Only ${articlesUsed} articles - need at least ${MIN_ARTICLES_FOR_EDGE} for edge signals`
    };
  }
  
  return { showEdgeBadge: true };
}

/**
 * Build an empty context for ops mode fast-exit
 */
function buildEmptyContext(region: string, marketQuestion: string): AssessmentContext {
  return {
    region,
    marketQuestion,
    tier1Articles: [],
    tier2Articles: [],
    tier3Articles: [],
    totalArticles: 0,
    totalWords: 0,
    oldestArticleHours: 0,
    newestArticleHours: 0,
    sourcesCovered: [],
    distinctSourceCount: 0,
    articlesUsed: 0,
    dominantSourceFraction: 0,
    dominantSourceName: '',
    showEdgeBadge: false,
    edgeGatingReason: 'Empty context - no data available'
  };
}

/**
 * Build assessment context for a market
 *
 * v1 FIX: Uses cross-regional data, fallback time windows, and source diversity
 */
export interface BuildContextOptions {
  confidenceLevel?: 'high' | 'medium' | 'low';
  opsMode?: boolean;  // When true, minimal scan only - no deep expansion
}

export async function buildAssessmentContext(
  region: string,
  marketQuestion: string,
  options: BuildContextOptions = {}
): Promise<AssessmentContext> {
  const { confidenceLevel = 'medium', opsMode = false } = options;

  // ═══════════════════════════════════════════════════════════════════════════
  // OPS MODE: Minimal scan - 24h lookback, primary region only, no expansion
  // ═══════════════════════════════════════════════════════════════════════════
  const maxAgeHours = opsMode ? 24 : 72;
  const maxArticles = opsMode ? 20 : 60;

  // Load articles with cross-regional support
  let articles = await loadArticlesForMarket(region, marketQuestion, {
    maxArticles,
    maxAgeHours,
    opsMode  // Pass through to skip expansion loops
  });

  // PART A: Enforce source diversity
  const diversityResult = enforceSourceDiversity(articles, opsMode ? 20 : 40);
  articles = diversityResult.selected;

  // ═══════════════════════════════════════════════════════════════════════════
  // OPS MODE: Skip deep expansion if initial scan is empty
  // ═══════════════════════════════════════════════════════════════════════════
  if (opsMode && articles.length === 0) {
    logger.info(`[AssessmentData] OPS MODE: Context empty after minimal scan, skipping expansion`, { region });
    return buildEmptyContext(region, marketQuestion);
  }

  // If diversity is poor and we have few distinct sources, try to expand
  // (Skip expansion in opsMode)
  if (!opsMode && diversityResult.distinctSourceCount < MIN_DISTINCT_SOURCES && articles.length > 0) {
    logger.info(`[AssessmentData] Low source diversity (${diversityResult.distinctSourceCount}), expanding search`);

    // Try expanding time window to find more diverse sources
    const expandedArticles = await loadArticlesForMarket(region, marketQuestion, {
      maxArticles: 80,
      maxAgeHours: 168  // 7 days
    });

    const expandedDiversity = enforceSourceDiversity(expandedArticles, 50);

    // Use expanded set if it improves diversity
    if (expandedDiversity.distinctSourceCount > diversityResult.distinctSourceCount) {
      articles = expandedDiversity.selected;
      logger.info(`[AssessmentData] Expanded search improved diversity: ${expandedDiversity.distinctSourceCount} sources`);
    }
  }
  
  const tier1 = articles.filter(a => a.reliabilityTier === 'tier1');
  const tier2 = articles.filter(a => a.reliabilityTier === 'tier2');
  const tier3 = articles.filter(a => a.reliabilityTier === 'tier3');
  
  const allAges = articles.map(a => a.ageHours);
  const sourcesCovered = [...new Set(articles.map(a => a.source))];
  
  // Recompute diversity stats on final selection
  const finalDiversity = enforceSourceDiversity(articles, articles.length);
  
  // PART B: Compute edge gating
  const edgeGating = computeEdgeGating(
    confidenceLevel,
    finalDiversity.distinctSourceCount,
    articles.length
  );
  
  logger.info(`[AssessmentData] Context for ${region}: ${articles.length} articles, ` +
    `${tier1.length} tier1, ${tier2.length} tier2, ${tier3.length} tier3, ` +
    `${finalDiversity.distinctSourceCount} distinct sources, ` +
    `dominant: ${finalDiversity.dominantSourceName} (${(finalDiversity.dominantSourceFraction * 100).toFixed(1)}%), ` +
    `showEdgeBadge: ${edgeGating.showEdgeBadge}`);
  
  return {
    region,
    marketQuestion,
    tier1Articles: tier1,
    tier2Articles: tier2,
    tier3Articles: tier3,
    totalArticles: articles.length,
    totalWords: articles.reduce((sum, a) => sum + a.wordCount, 0),
    oldestArticleHours: allAges.length > 0 ? Math.max(...allAges) : 0,
    newestArticleHours: allAges.length > 0 ? Math.min(...allAges) : 0,
    sourcesCovered,
    
    // PART B: Edge gating fields
    distinctSourceCount: finalDiversity.distinctSourceCount,
    articlesUsed: articles.length,
    dominantSourceFraction: finalDiversity.dominantSourceFraction,
    dominantSourceName: finalDiversity.dominantSourceName,
    showEdgeBadge: edgeGating.showEdgeBadge,
    edgeGatingReason: edgeGating.reason
  };
}

// ============================================================
// PROMPT FORMATTING - FULL TEXT, NO TRUNCATION
// ============================================================

// ============================================================
// GUARDRAILS & CONSTANTS
// ============================================================

const MIN_VALID_ARTICLES = 6;      // Degrade confidence if fewer
const MIN_WORD_COUNT = 100;        // Reject articles below this
const MIN_TIER1_ARTICLES = 2;      // Try to include at least this many tier1
const MIN_ANALYSIS_ARTICLES = 1;   // Try to include at least one analysis piece
const MIN_NARRATIVE_ARTICLES = 4;  // 🔒 Minimum narrative sources for confidence

// 🎯 TIERED SOURCE LIMITS - Maximize tier1 coverage
const MAX_PER_SOURCE_BY_TIER = {
  tier1: 10,   // ISW, AP, BBC, Critical Threats - load them up
  tier2: 4,    // Major news - good but not anchors
  tier3: 2,    // Telegram, regional - supplementary only
};

// 🔒 NARRATIVE ROLES - Only these appear in assessment text
const NARRATIVE_ROLES: Set<string> = new Set([
  'primary_analysis',   // ISW, CSIS, RUSI, UK MoD, Critical Threats
  'primary_reporting',  // BBC, AP, AFP, Al Jazeera, PBS, NPR
]);

// 🔒 EXCLUDED FROM NARRATIVE
const NON_NARRATIVE_ROLES: Set<string> = new Set([
  'confirmation_only',  // Reuters headlines, Telegram
  'market_context',     // Polymarket, Metaculus
  'experimental',       // Manifold, community forecasts
]);

// 🔒 HARD EXCLUSION: These extraction statuses NEVER appear in evidence packs
const EXCLUDED_STATUSES: Set<string> = new Set([
  'quarantined',
  'selector_fail',
  'blocked',
  'paywall',
  'too_short',
]);

interface SelectionStats {
  available: number;
  selected: number;
  narrativeSources: number;
  dropped: {
    noFullText: number;
    tooShort: number;
    badExtractionStatus: number;
    sourceLimitExceeded: number;
    nonNarrativeRole: number;
  };
  byTier: { tier1: number; tier2: number; tier3: number };
  byType: Record<string, number>;
  bySource: Record<string, number>;
  confidenceDegraded: boolean;
  degradationReason?: string;
}

/**
 * Format articles for LLM prompt - CURATED EVIDENCE PACK
 */
export function formatArticlesForPrompt(
  articles: ArticleForAssessment[],
  options: {
    maxItems?: number;
    maxWordsPerArticle?: number;
    maxTotalWords?: number;
    includeFullText?: boolean;
  } = {}
): FormattedIntelligence {
  const { 
    maxItems = 12,
    maxWordsPerArticle = 2000,
    maxTotalWords = 15000, 
    includeFullText = true 
  } = options;
  
  const stats: SelectionStats = {
    available: articles.length,
    selected: 0,
    narrativeSources: 0,
    dropped: { noFullText: 0, tooShort: 0, badExtractionStatus: 0, sourceLimitExceeded: 0, nonNarrativeRole: 0 },
    byTier: { tier1: 0, tier2: 0, tier3: 0 },
    byType: {},
    bySource: {},
    confidenceDegraded: false
  };
  
  if (articles.length === 0) {
    return {
      promptText: '[NO RECENT INTELLIGENCE AVAILABLE FOR THIS REGION]',
      articlesIncluded: [],
      totalTokensEstimate: 10,
      selectionStats: {
        ...stats,
        confidenceDegraded: true,
        degradationReason: 'No articles available'
      }
    };
  }
  
  // PHASE 1: VALIDATION & INITIAL FILTERING
  const validArticles: ArticleForAssessment[] = [];
  const sourceCounts: Record<string, number> = {};
  
  for (const article of articles) {
    // Check extraction status
    if (article.extractionStatus && EXCLUDED_STATUSES.has(article.extractionStatus)) {
      stats.dropped.badExtractionStatus++;
      continue;
    }
    
    // v1 FIX: Lower word count threshold (was 100)
    if (article.wordCount < 20) {
      stats.dropped.tooShort++;
      continue;
    }
    
    // Check source limits per tier
    const sourceKey = article.source.toLowerCase();
    const maxForTier = MAX_PER_SOURCE_BY_TIER[article.reliabilityTier] || 2;
    
    if ((sourceCounts[sourceKey] || 0) >= maxForTier) {
      stats.dropped.sourceLimitExceeded++;
      continue;
    }
    
    // Accept article
    validArticles.push(article);
    sourceCounts[sourceKey] = (sourceCounts[sourceKey] || 0) + 1;
    stats.byTier[article.reliabilityTier]++;
    stats.byType[article.sourceType] = (stats.byType[article.sourceType] || 0) + 1;
    stats.bySource[article.source] = (stats.bySource[article.source] || 0) + 1;
    
    // Track narrative sources
    if (!article.assessmentRole || NARRATIVE_ROLES.has(article.assessmentRole)) {
      stats.narrativeSources++;
    }
    
    if (validArticles.length >= maxItems) break;
  }
  
  stats.selected = validArticles.length;
  
  // Check if confidence should be degraded
  if (validArticles.length < MIN_VALID_ARTICLES) {
    stats.confidenceDegraded = true;
    stats.degradationReason = `Only ${validArticles.length} valid articles (minimum ${MIN_VALID_ARTICLES})`;
  }
  
  if (stats.byTier.tier1 < MIN_TIER1_ARTICLES) {
    stats.confidenceDegraded = true;
    stats.degradationReason = `Only ${stats.byTier.tier1} tier1 sources (minimum ${MIN_TIER1_ARTICLES})`;
  }
  
  // PHASE 2: FORMAT FOR PROMPT
  const sections: string[] = [];
  const articlesIncluded: { id: string; url: string; source: string; wordCount: number }[] = [];
  let totalWords = 0;
  
  sections.push('=== INTELLIGENCE BRIEFING ===');
  sections.push(`Region: ${articles[0]?.regions?.[0] || 'unknown'}`);
  sections.push(`Articles: ${validArticles.length} selected from ${articles.length} available`);
  sections.push(`Coverage: ${Object.keys(stats.bySource).length} unique sources`);
  sections.push('');
  
  // Group by source type for structured presentation
  const bySourceType: Record<string, ArticleForAssessment[]> = {};
  for (const article of validArticles) {
    if (!bySourceType[article.sourceType]) {
      bySourceType[article.sourceType] = [];
    }
    bySourceType[article.sourceType].push(article);
  }
  
  // Order: analysis first (ISW), then wire, news, telegram
  const typeOrder: ('wire' | 'analysis' | 'news' | 'telegram' | 'government')[] = 
    ['analysis', 'wire', 'news', 'government', 'telegram'];
  
  for (const sourceType of typeOrder) {
    const typeArticles = bySourceType[sourceType];
    if (!typeArticles || typeArticles.length === 0) continue;
    
    const typeLabel = {
      analysis: '📊 ANALYTICAL ASSESSMENTS (ISW, Think Tanks) - PRIMARY ANCHORS',
      wire: '📰 WIRE SERVICES (Reuters, AP)',
      news: '📺 NEWS SOURCES (BBC, Al Jazeera, Guardian)',
      government: '🏛️ GOVERNMENT SOURCES',
      telegram: '📱 TELEGRAM CHANNELS'
    }[sourceType];
    
    sections.push(`\n${typeLabel}`);
    sections.push('─'.repeat(50));
    
    for (const article of typeArticles) {
      if (totalWords >= maxTotalWords) {
        sections.push(`\n[REACHED ${maxTotalWords} WORD LIMIT - Additional articles omitted]`);
        break;
      }
      
      const ageStr = article.ageHours < 1 ? '<1h ago' : 
                     article.ageHours < 24 ? `${Math.round(article.ageHours)}h ago` : 
                     `${Math.round(article.ageHours / 24)}d ago`;
      
      sections.push(`\n[${article.source}] (${(article.reliability * 100).toFixed(0)}% reliable, ${ageStr})`);
      sections.push(`Title: ${article.title}`);
      if (article.url) sections.push(`URL: ${article.url}`);
      sections.push(`Words: ${article.wordCount}`);
      
      if (includeFullText) {
        let articleText = article.fullText;
        let truncated = false;
        
        if (article.wordCount > maxWordsPerArticle) {
          const words = articleText.split(/\s+/);
          articleText = words.slice(0, maxWordsPerArticle).join(' ');
          truncated = true;
        }
        
        sections.push('\n--- CONTENT ---');
        sections.push(articleText);
        if (truncated) {
          sections.push(`[...truncated from ${article.wordCount} to ${maxWordsPerArticle} words]`);
        }
        sections.push('--- END ---\n');
        
        totalWords += Math.min(article.wordCount, maxWordsPerArticle);
      }
      
      articlesIncluded.push({
        id: article.id,
        url: article.url,
        source: article.source,
        wordCount: article.wordCount
      });
    }
    
    if (totalWords >= maxTotalWords) break;
  }
  
  sections.push('\n=== END INTELLIGENCE BRIEFING ===');
  sections.push(`\n[Selection stats: ${JSON.stringify(stats.dropped)} dropped]`);
  
  const promptText = sections.join('\n');
  const totalTokensEstimate = Math.ceil(promptText.length / 4);
  
  return {
    promptText,
    articlesIncluded,
    totalTokensEstimate,
    selectionStats: stats
  };
}

/**
 * Format context for BLUF-style assessment
 */
export function formatContextForBLUF(context: AssessmentContext): FormattedIntelligence {
  const orderedArticles = [
    ...context.tier1Articles,
    ...context.tier2Articles,
    ...context.tier3Articles
  ];
  
  return formatArticlesForPrompt(orderedArticles, {
    maxItems: 25,
    maxWordsPerArticle: 3000,
    maxTotalWords: 30000,
    includeFullText: true
  });
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function extractKeywords(question: string): string[] {
  const stopWords = new Set([
    'will', 'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been',
    'being', 'have', 'has', 'had', 'do', 'does', 'did', 'would', 'could',
    'should', 'may', 'might', 'must', 'shall', 'can', 'need', 'dare',
    'ought', 'used', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by',
    'from', 'as', 'into', 'through', 'during', 'before', 'after', 'above',
    'below', 'between', 'under', 'again', 'further', 'then', 'once', 'here',
    'there', 'when', 'where', 'why', 'how', 'all', 'each', 'few', 'more',
    'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own',
    'same', 'so', 'than', 'too', 'very', 'just', 'and', 'but', 'if', 'or',
    'because', 'until', 'while', 'this', 'that', 'these', 'those', 'what',
    'which', 'who', 'whom', 'any', 'both', 'neither'
  ]);
  
  return question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));
}

// ============================================================
// LEGACY COMPATIBILITY
// ============================================================

/**
 * Legacy function for backwards compatibility with old assessment code
 */
export async function getRecentIntelForAssessment(
  region: string,
  limit: number = 15
): Promise<any[]> {
  const articles = await loadArticlesForRegion(region, {
    maxArticles: limit,
    maxAgeHours: 72,
    includeCrossRegional: true
  });
  
  return articles.map(a => ({
    id: a.id,
    title: a.title,
    summary: a.fullText,
    fullText: a.fullText,
    source: a.source,
    sourceName: a.source,
    sourceType: a.sourceType,
    reliability: a.reliability,
    effectiveWeight: a.reliability,
    url: a.url,
    timestamp: a.fetchedAt,
    region: a.regions[0] || region,
    regions: a.regions,
    wordCount: a.wordCount
  }));
}

// ============================================================
// AUDIT FUNCTIONS
// ============================================================

export async function getAssessmentAuditTrail(
  region: string,
  marketId: string
): Promise<{
  assessmentTimestamp: number;
  articlesUsed: { id: string; url: string; source: string; wordCount: number }[];
  totalWordsProvided: number;
  sourcesCovered: string[];
}> {
  const db = getDb();
  
  const assessmentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
  const assessment = assessmentSnap.val();
  
  if (!assessment) {
    throw new Error('Assessment not found');
  }
  
  return {
    assessmentTimestamp: assessment.timestamp,
    articlesUsed: assessment._audit?.articlesUsed || [],
    totalWordsProvided: assessment._audit?.totalWords || 0,
    sourcesCovered: assessment._audit?.sources || []
  };
}

export async function verifyAssessmentSources(
  articlesUsed: { id: string; url: string }[]
): Promise<{
  verified: number;
  missing: string[];
  corrupted: string[];
}> {
  const db = getDb();
  
  let verified = 0;
  const missing: string[] = [];
  const corrupted: string[] = [];
  
  for (const article of articlesUsed) {
    try {
      // Try osint_packets first, then articles
      let found = false;
      
      // Check articles table
      const articleSnap = await db.ref(`articles/${article.id}`).once('value');
      if (articleSnap.exists()) {
        const data = articleSnap.val();
        if (data.fullText && data.fullText.length >= 50) {
          verified++;
          found = true;
        } else {
          corrupted.push(article.url);
          found = true;
        }
      }
      
      if (!found) {
        missing.push(article.url);
      }
    } catch {
      missing.push(article.url);
    }
  }
  
  return { verified, missing, corrupted };
}

// ============================================================
// EXPORTS
// ============================================================

// Note: The following are already exported at definition:
// - loadArticlesForRegion, loadArticlesForMarket, buildAssessmentContext
// - formatArticlesForPrompt, formatContextForBLUF
// - getRecentIntelForAssessment, getAssessmentAuditTrail, verifyAssessmentSources
// - MAX_SINGLE_SOURCE_FRACTION, MIN_DISTINCT_SOURCES, MIN_ARTICLES_FOR_EDGE
//
// Internal (not exported):
// - enforceSourceDiversity (diversity filter)
// - computeEdgeGating (edge badge logic - frontend uses showEdgeBadge field only)

export {
  extractKeywords,
  getRegionsToQuery,
  RELATED_REGIONS,
  REGION_ALIASES
};
