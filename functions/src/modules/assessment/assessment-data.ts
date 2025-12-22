/**
 * ASSESSMENT DATA LAYER
 * 
 * Provides FULL article text to the assessment system.
 * 
 * Design Principles:
 * 1. NEVER truncate content - LLM gets everything
 * 2. Every piece of data is auditable (source URL included)
 * 3. Intelligent token management - prioritize by relevance & reliability
 * 4. Single source of truth: /articles/{id}
 * 
 * This replaces the fragmented data loading in:
 * - deepAssessmentV2.ts (formatOsintSummary - 200 char limit)
 * - assessments.ts (formatIntelForPrompt - 300 char limit)
 */

import { logger } from 'firebase-functions';
import { getDb } from '../../utils';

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
// DATA LOADING
// ============================================================

/**
 * Load recent articles for a region - returns FULL text
 * 
 * GUARDRAIL: Hard fail if article is incomplete (no snippets allowed)
 */
export async function loadArticlesForRegion(
  region: string,
  options: {
    maxArticles?: number;
    maxAgeHours?: number;
    minReliability?: number;
    minWordCount?: number;  // GUARDRAIL: Reject incomplete articles
    sourceTypes?: ('wire' | 'analysis' | 'news' | 'telegram' | 'government')[];
  } = {}
): Promise<ArticleForAssessment[]> {
  const {
    maxArticles = 50,
    maxAgeHours = 72,
    minReliability = 0.5,
    minWordCount = 100,  // HARD MINIMUM - no snippets
    sourceTypes
  } = options;
  
  const db = getDb();
  const now = Date.now();
  const cutoffTime = now - (maxAgeHours * 60 * 60 * 1000);
  
  // Get article IDs for this region
  const indexSnap = await db.ref(`articles_by_region/${region}`)
    .orderByChild('fetchedAt')
    .startAt(cutoffTime)
    .limitToLast(maxArticles * 2)  // Fetch extra to filter
    .once('value');
  
  if (!indexSnap.exists()) {
    logger.warn(`[AssessmentData] No articles found for region: ${region}`);
    return [];
  }
  
  const articleIds = Object.keys(indexSnap.val());
  const articles: ArticleForAssessment[] = [];
  
  // Fetch full article data
  for (const articleId of articleIds) {
    try {
      const articleSnap = await db.ref(`articles/${articleId}`).once('value');
      if (!articleSnap.exists()) continue;
      
      const data = articleSnap.val();
      
      // Apply filters
      if (data.reliability < minReliability) continue;
      if (sourceTypes && !sourceTypes.includes(data.sourceType)) continue;
      
      // 🔒 GUARDRAIL: NO SNIPPETS ALLOWED
      // Hard reject any article without full text
      if (!data.fullText || data.wordCount < minWordCount) {
        logger.warn(`[AssessmentData] REJECTED incomplete article: ${data.url} (${data.wordCount || 0} words)`);
        continue;
      }
      
      const ageHours = (now - data.fetchedAt) / (1000 * 60 * 60);
      
      articles.push({
        id: data.id,
        url: data.url,
        source: data.source,
        sourceType: data.sourceType,
        reliability: data.reliability,
        reliabilityTier: data.reliabilityTier,
        assessmentRole: data.assessmentRole,  // 🔒 For narrative filtering
        title: data.title,
        fullText: data.fullText,  // COMPLETE TEXT
        wordCount: data.wordCount,
        extractionStatus: data.extractionStatus || 'ok',
        quarantineReason: data.quarantineReason,  // Pass through for debugging
        regions: data.regions,
        publishedAt: data.publishedAt,
        fetchedAt: data.fetchedAt,
        ageHours
      });
      
      if (articles.length >= maxArticles) break;
      
    } catch (error) {
      logger.warn(`[AssessmentData] Failed to load article ${articleId}`);
    }
  }
  
  // Sort by reliability (highest first), then by recency
  articles.sort((a, b) => {
    if (a.reliabilityTier !== b.reliabilityTier) {
      const tierOrder = { tier1: 0, tier2: 1, tier3: 2 };
      return tierOrder[a.reliabilityTier] - tierOrder[b.reliabilityTier];
    }
    return b.fetchedAt - a.fetchedAt;
  });
  
  logger.info(`[AssessmentData] Loaded ${articles.length} articles for ${region}`);
  return articles;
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
  } = {}
): Promise<ArticleForAssessment[]> {
  const { maxArticles = 30, maxAgeHours = 48 } = options;
  
  // First, load all recent articles for the region
  const allArticles = await loadArticlesForRegion(region, {
    maxArticles: maxArticles * 2,
    maxAgeHours,
    minReliability: 0.5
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
    
    // Boost for tier1 sources
    if (article.reliabilityTier === 'tier1') relevanceScore += 2;
    
    // Boost for analysis (ISW, think tanks)
    if (article.sourceType === 'analysis') relevanceScore += 1;
    
    // Slight boost for recency
    if (article.ageHours < 12) relevanceScore += 0.5;
    
    return { article, relevanceScore };
  });
  
  // Sort by relevance score
  scoredArticles.sort((a, b) => b.relevanceScore - a.relevanceScore);
  
  // Return top articles
  return scoredArticles.slice(0, maxArticles).map(s => s.article);
}

/**
 * Build complete assessment context
 */
export async function buildAssessmentContext(
  region: string,
  marketQuestion: string
): Promise<AssessmentContext> {
  const articles = await loadArticlesForMarket(region, marketQuestion, {
    maxArticles: 40,
    maxAgeHours: 72
  });
  
  const tier1 = articles.filter(a => a.reliabilityTier === 'tier1');
  const tier2 = articles.filter(a => a.reliabilityTier === 'tier2');
  const tier3 = articles.filter(a => a.reliabilityTier === 'tier3');
  
  const allAges = articles.map(a => a.ageHours);
  
  return {
    region,
    marketQuestion,
    tier1Articles: tier1,
    tier2Articles: tier2,
    tier3Articles: tier3,
    totalArticles: articles.length,
    totalWords: articles.reduce((sum, a) => sum + a.wordCount, 0),
    oldestArticleHours: Math.max(...allAges, 0),
    newestArticleHours: Math.min(...allAges, 999),
    sourcesCovered: [...new Set(articles.map(a => a.source))]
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
// Tier1 (ISW, wire, analysis) = your anchors, get more
// Tier2/3 = supplementary, limit to ensure diversity
const MAX_PER_SOURCE_BY_TIER = {
  tier1: 10,   // ISW, AP, BBC, Critical Threats - load them up
  tier2: 4,    // Major news - good but not anchors
  tier3: 2,    // Telegram, regional - supplementary only
};

// 🔒 NARRATIVE ROLES - Only these appear in assessment text
// Per spec: primary_analysis and primary_reporting ONLY in narrative
const NARRATIVE_ROLES: Set<string> = new Set([
  'primary_analysis',   // ISW, CSIS, RUSI, UK MoD, Critical Threats
  'primary_reporting',  // BBC, AP, AFP, Al Jazeera, PBS, NPR
]);

// 🔒 EXCLUDED FROM NARRATIVE - Never in assessment text
// These can be used for confirmation/context but NOT cited in narrative
const NON_NARRATIVE_ROLES: Set<string> = new Set([
  'confirmation_only',  // Reuters headlines, Telegram
  'market_context',     // Polymarket, Metaculus
  'experimental',       // Manifold, community forecasts
]);

// 🔒 HARD EXCLUSION: These extraction statuses NEVER appear in evidence packs
// This is the quarantine enforcement point per ChatGPT review
const EXCLUDED_STATUSES: Set<string> = new Set([
  'quarantined',    // Bad extraction (junk content, high boilerplate)
  'selector_fail',  // Selectors didn't work
  'blocked',        // Site blocked us
  'paywall',        // Paywalled content
  'too_short',      // Not enough content
]);

interface SelectionStats {
  available: number;
  selected: number;
  narrativeSources: number;  // 🔒 Track narrative-approved sources
  dropped: {
    noFullText: number;
    tooShort: number;
    badExtractionStatus: number;
    sourceLimitExceeded: number;
    nonNarrativeRole: number;  // 🔒 Track excluded non-narrative sources
  };
  byTier: { tier1: number; tier2: number; tier3: number };
  byType: Record<string, number>;
  bySource: Record<string, number>;
  confidenceDegraded: boolean;
  degradationReason?: string;
}

/**
 * Format articles for LLM prompt - CURATED EVIDENCE PACK
 * 
 * Key insight from review: 45k words is TOO MUCH for the LLM.
 * We need a BOUNDED evidence pack: 8-15 items max, prioritized by:
 * - Tier (tier1 first)
 * - Recency
 * - Relevance to question
 * - Source diversity
 * 
 * GUARDRAILS:
 * 1. Validate each article (fullText, wordCount, extractionStatus)
 * 2. Enforce diversity (max per source, min tiers)
 * 3. Track selection rationale
 * 4. Degrade confidence if <6 valid items
 */
export function formatArticlesForPrompt(
  articles: ArticleForAssessment[],
  options: {
    maxItems?: number;         // Max articles to include (default 12)
    maxWordsPerArticle?: number;  // Truncate very long articles (default 2000)
    maxTotalWords?: number;    // Hard cap on total (default 15000)
    includeFullText?: boolean; // Include article text (default true)
  } = {}
): FormattedIntelligence {
  const { 
    maxItems = 12,
    maxWordsPerArticle = 2000,
    maxTotalWords = 15000, 
    includeFullText = true 
  } = options;
  
  // Initialize selection stats
  const stats: SelectionStats = {
    available: articles.length,
    selected: 0,
    narrativeSources: 0,  // 🔒 Track narrative-approved sources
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
      selectionStats: stats
    };
  }
  
  // 🔒 GUARDRAIL 0: Filter to narrative-approved sources ONLY
  // Per spec: Only primary_analysis and primary_reporting in narrative text
  const narrativeArticles = articles.filter(article => {
    const role = article.assessmentRole || 'primary_reporting';  // Default to reporting for legacy
    if (!NARRATIVE_ROLES.has(role)) {
      stats.dropped.nonNarrativeRole++;
      logger.debug(`[Assessment] Excluded ${article.source}: non-narrative role (${role})`);
      return false;
    }
    return true;
  });
  
  logger.info(`[Assessment] Narrative filter: ${narrativeArticles.length}/${articles.length} articles (${stats.dropped.nonNarrativeRole} excluded)`);
  
  // GUARDRAIL 1: Validate and filter articles
  const validArticles: ArticleForAssessment[] = [];
  const partialArticles: ArticleForAssessment[] = [];  // Fallback pool
  
  for (const article of narrativeArticles) {  // 🔒 Use filtered list
    // Check fullText exists
    if (!article.fullText || article.fullText.length < 50) {
      stats.dropped.noFullText++;
      continue;
    }
    
    // Check word count
    if (article.wordCount < MIN_WORD_COUNT) {
      stats.dropped.tooShort++;
      continue;
    }
    
    // Check extraction status
    // 🔒 HARD EXCLUSION: quarantined, selector_fail, blocked, paywall, too_short
    // These NEVER appear in evidence packs
    const status = article.extractionStatus || 'ok';
    
    if (EXCLUDED_STATUSES.has(status)) {
      stats.dropped.badExtractionStatus++;
      logger.debug(`[Assessment] Excluded ${article.source} article: extractionStatus=${status}`);
      continue;
    }
    
    if (status === 'ok') {
      validArticles.push(article);
    } else if (status === 'partial') {
      // Tier1 with partial = skip (we expect better from wire/analysis)
      if (article.reliabilityTier === 'tier1') {
        stats.dropped.badExtractionStatus++;
        logger.warn(`[Assessment] Tier1 source ${article.source} has partial extraction - skipping`);
        continue;
      }
      // Non-tier1 partial = fallback pool
      partialArticles.push(article);
    } else {
      // Unknown status = skip to be safe
      stats.dropped.badExtractionStatus++;
      logger.warn(`[Assessment] Unknown extractionStatus=${status} for ${article.source} - skipping`);
      continue;
    }
  }
  
  // If we don't have enough valid articles, pull from partial pool
  if (validArticles.length < MIN_VALID_ARTICLES && partialArticles.length > 0) {
    const needed = MIN_VALID_ARTICLES - validArticles.length;
    const toAdd = partialArticles.slice(0, needed);
    validArticles.push(...toAdd);
    logger.warn(`[Assessment] Added ${toAdd.length} partial-extraction articles as fallback`);
  }
  
  // Sort validArticles by tier → recency → wordCount (per ChatGPT suggestion)
  const tierOrder = { tier1: 0, tier2: 1, tier3: 2 };
  validArticles.sort((a, b) => {
    // First by tier (tier1 first)
    const tierDiff = tierOrder[a.reliabilityTier] - tierOrder[b.reliabilityTier];
    if (tierDiff !== 0) return tierDiff;
    
    // Then by recency (newer first)
    const ageDiff = a.ageHours - b.ageHours;
    if (Math.abs(ageDiff) > 1) return ageDiff;  // Only if >1 hour difference
    
    // Then by word count (longer = more substance)
    return b.wordCount - a.wordCount;
  });
  
  // GUARDRAIL 2: Enforce diversity constraints
  const sourceCount: Record<string, number> = {};
  const diverseArticles: ArticleForAssessment[] = [];
  
  // First pass: Ensure minimum tier1 and analysis articles
  const tier1Articles = validArticles.filter(a => a.reliabilityTier === 'tier1');
  const analysisArticles = validArticles.filter(a => a.sourceType === 'analysis');
  
  // Add tier1 articles first (up to minimum)
  for (const article of tier1Articles.slice(0, MIN_TIER1_ARTICLES)) {
    if (diverseArticles.length >= maxItems) break;
    sourceCount[article.source] = (sourceCount[article.source] || 0) + 1;
    diverseArticles.push(article);
    stats.byTier.tier1++;
    stats.byType[article.sourceType] = (stats.byType[article.sourceType] || 0) + 1;
    stats.bySource[article.source] = (stats.bySource[article.source] || 0) + 1;
  }
  
  // Add analysis articles (if not already added)
  for (const article of analysisArticles) {
    if (diverseArticles.length >= maxItems) break;
    if (diverseArticles.includes(article)) continue;
    
    const count = sourceCount[article.source] || 0;
    const maxForTier = MAX_PER_SOURCE_BY_TIER[article.reliabilityTier] || 3;
    if (count >= maxForTier) {
      stats.dropped.sourceLimitExceeded++;
      continue;
    }
    
    sourceCount[article.source] = count + 1;
    diverseArticles.push(article);
    stats.byTier[article.reliabilityTier]++;
    stats.byType[article.sourceType] = (stats.byType[article.sourceType] || 0) + 1;
    stats.bySource[article.source] = (stats.bySource[article.source] || 0) + 1;
  }
  
  // Fill remaining slots with other articles
  for (const article of validArticles) {
    if (diverseArticles.length >= maxItems) break;
    if (diverseArticles.includes(article)) continue;
    
    const count = sourceCount[article.source] || 0;
    const maxForTier = MAX_PER_SOURCE_BY_TIER[article.reliabilityTier] || 3;
    if (count >= maxForTier) {
      stats.dropped.sourceLimitExceeded++;
      continue;
    }
    
    sourceCount[article.source] = count + 1;
    diverseArticles.push(article);
    stats.byTier[article.reliabilityTier]++;
    stats.byType[article.sourceType] = (stats.byType[article.sourceType] || 0) + 1;
    stats.bySource[article.source] = (stats.bySource[article.source] || 0) + 1;
  }
  
  stats.selected = diverseArticles.length;
  
  // 🔒 Count narrative sources in final selection
  stats.narrativeSources = diverseArticles.filter(a => 
    NARRATIVE_ROLES.has(a.assessmentRole || 'primary_reporting')
  ).length;
  
  // GUARDRAIL 3: Check if confidence should be degraded
  if (diverseArticles.length < MIN_VALID_ARTICLES) {
    stats.confidenceDegraded = true;
    stats.degradationReason = `Only ${diverseArticles.length} valid articles (minimum ${MIN_VALID_ARTICLES})`;
    logger.warn(`[Assessment] Confidence degraded: ${stats.degradationReason}`);
  }
  
  // 🔒 NARRATIVE SOURCE CHECK - Degrade if insufficient narrative sources
  if (stats.narrativeSources < MIN_NARRATIVE_ARTICLES) {
    stats.confidenceDegraded = true;
    stats.degradationReason = `Insufficient Tier-1 narrative coverage: ${stats.narrativeSources} sources (minimum ${MIN_NARRATIVE_ARTICLES})`;
    logger.warn(`[Assessment] Confidence degraded: ${stats.degradationReason}`);
  }
  
  if (stats.byTier.tier1 === 0 && tier1Articles.length > 0) {
    stats.confidenceDegraded = true;
    stats.degradationReason = 'No tier1 articles in evidence pack despite availability';
  }
  
  // Warn if no analysis articles (ISW, think tanks) - these are important anchors
  if ((stats.byType['analysis'] || 0) === 0) {
    logger.warn(`[Assessment] No analysis articles (ISW, think tanks) in evidence pack`);
    if (analysisArticles.length > 0) {
      logger.warn(`[Assessment] ${analysisArticles.length} analysis articles were available but excluded`);
    }
  }
  
  // Group by source type for structure
  const byType: Record<string, ArticleForAssessment[]> = {
    analysis: [],
    wire: [],
    news: [],
    telegram: [],
    government: []
  };
  
  for (const article of diverseArticles) {
    byType[article.sourceType]?.push(article);
  }
  
  // Build prompt
  const sections: string[] = [];
  const articlesIncluded: { id: string; url: string; source: string; wordCount: number }[] = [];
  let totalWords = 0;
  
  // Format header with selection summary
  sections.push('=== INTELLIGENCE BRIEFING ===');
  sections.push(`Region: ${articles[0]?.regions.join(', ') || 'Unknown'}`);
  sections.push(`Sources: ${Object.keys(stats.bySource).join(', ')}`);
  sections.push(`Articles: ${diverseArticles.length} curated (${validArticles.length} valid, ${articles.length} total available)`);
  sections.push(`Tier breakdown: ${stats.byTier.tier1} tier1, ${stats.byTier.tier2} tier2, ${stats.byTier.tier3} tier3`);
  if (stats.confidenceDegraded) {
    sections.push(`⚠️ CONFIDENCE DEGRADED: ${stats.degradationReason}`);
  }
  sections.push(`Coverage: ${Math.round(Math.max(...articles.map(a => a.ageHours)))}h historical depth`);
  sections.push('');
  
  // Format each source type - ANALYSIS FIRST (ISW, think tanks are anchors)
  const typeOrder: ('analysis' | 'wire' | 'news' | 'government' | 'telegram')[] = 
    ['analysis', 'wire', 'news', 'government', 'telegram'];
  
  for (const sourceType of typeOrder) {
    const typeArticles = byType[sourceType];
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
      // Check total word limit
      if (totalWords >= maxTotalWords) {
        sections.push(`\n[REACHED ${maxTotalWords} WORD LIMIT - Additional articles omitted]`);
        break;
      }
      
      // Format article header
      const ageStr = article.ageHours < 1 ? '<1h ago' : 
                     article.ageHours < 24 ? `${Math.round(article.ageHours)}h ago` : 
                     `${Math.round(article.ageHours / 24)}d ago`;
      
      sections.push(`\n[${article.source}] (${(article.reliability * 100).toFixed(0)}% reliable, ${ageStr})`);
      sections.push(`Title: ${article.title}`);
      sections.push(`URL: ${article.url}`);
      sections.push(`Words: ${article.wordCount}`);
      
      if (includeFullText) {
        // BOUNDED: Truncate very long articles
        let articleText = article.fullText;
        let truncated = false;
        
        if (article.wordCount > maxWordsPerArticle) {
          // Take first N words
          const words = articleText.split(/\s+/);
          articleText = words.slice(0, maxWordsPerArticle).join(' ');
          truncated = true;
        }
        
        sections.push('\n--- CONTENT ---');
        sections.push(articleText);
        if (truncated) {
          sections.push(`[...truncated from ${article.wordCount} to ${maxWordsPerArticle} words - full text in /articles/${article.id}]`);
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
  sections.push(`\n[Full text for all ${articles.length} articles stored in /articles for audit]`);
  sections.push(`\n[Selection stats: ${JSON.stringify(stats.dropped)} dropped]`);
  
  const promptText = sections.join('\n');
  
  // Rough token estimate (1 token ≈ 4 chars for English)
  const totalTokensEstimate = Math.ceil(promptText.length / 4);
  
  return {
    promptText,
    articlesIncluded,
    totalTokensEstimate,
    selectionStats: stats  // GUARDRAIL 5: Include selection rationale
  };
}

/**
 * Format context for BLUF-style assessment
 */
export function formatContextForBLUF(context: AssessmentContext): FormattedIntelligence {
  // Prioritize tier1, then tier2, then tier3
  const orderedArticles = [
    ...context.tier1Articles,
    ...context.tier2Articles,
    ...context.tier3Articles
  ];
  
  // MAXIMIZED EVIDENCE PACK - user wants maximum effectiveness
  // Tier1 sources like ISW are gold - include as many as possible
  return formatArticlesForPrompt(orderedArticles, {
    maxItems: 25,              // Increased from 12 - more articles = better context
    maxWordsPerArticle: 3000,  // Increased from 2000 - ISW articles are ~7k words
    maxTotalWords: 30000,      // Increased from 15000 - ~120k tokens, well within Gemini's context
    includeFullText: true
  });
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function extractKeywords(question: string): string[] {
  // Remove common words and extract meaningful terms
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
 * Still returns full text, but in the old format
 */
export async function getRecentIntelForAssessment(
  region: string,
  limit: number = 15
): Promise<any[]> {
  const articles = await loadArticlesForRegion(region, {
    maxArticles: limit,
    maxAgeHours: 48
  });
  
  // Convert to legacy format but with FULL TEXT
  return articles.map(a => ({
    id: a.id,
    title: a.title,
    summary: a.fullText,  // FULL TEXT, not truncated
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

/**
 * Get audit trail for an assessment
 */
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
  
  // Get the assessment
  const assessmentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
  const assessment = assessmentSnap.val();
  
  if (!assessment) {
    throw new Error('Assessment not found');
  }
  
  // Get the audit data (stored with assessment)
  return {
    assessmentTimestamp: assessment.timestamp,
    articlesUsed: assessment._audit?.articlesUsed || [],
    totalWordsProvided: assessment._audit?.totalWords || 0,
    sourcesCovered: assessment._audit?.sources || []
  };
}

/**
 * Verify all data sources for an assessment
 */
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
      const snap = await db.ref(`articles/${article.id}`).once('value');
      
      if (!snap.exists()) {
        missing.push(article.url);
        continue;
      }
      
      const data = snap.val();
      if (!data.fullText || data.fullText.length < 50) {
        corrupted.push(article.url);
        continue;
      }
      
      verified++;
    } catch {
      missing.push(article.url);
    }
  }
  
  return { verified, missing, corrupted };
}

// ============================================================
// EXPORTS
// ============================================================

// Only export functions that aren't already exported inline
export {
  extractKeywords
};
// Note: loadArticlesForRegion, loadArticlesForMarket, buildAssessmentContext,
// formatArticlesForPrompt, formatContextForBLUF, getRecentIntelForAssessment,
// getAssessmentAuditTrail, verifyAssessmentSources are already exported at definition