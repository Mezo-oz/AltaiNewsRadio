export interface SourceConfig {
  name: string;
  domain: string;
  reliability: number;
  reliabilityTier: 'tier1' | 'tier2' | 'tier3';
  sourceType: 'wire' | 'analysis' | 'news' | 'telegram' | 'government';
  
  // 🔒 ASSESSMENT ROLE - Controls what appears in narrative text
  // primary_analysis/primary_reporting = CAN appear in narrative
  // confirmation_only/market_context/experimental = CANNOT appear in narrative
  // Optional for backwards compatibility - defaults based on sourceType
  assessmentRole?: 'primary_analysis' | 'primary_reporting' | 'confirmation_only' | 'market_context' | 'experimental';
  
  // For RSS-based sources
  rssUrl?: string;
  
  // For scrape-based sources (ISW, etc)
  listUrl?: string;
  listSelector?: string;
  baseUrl?: string;  // Base URL for resolving relative links
  
  // Content extraction
  selectors: {
    title: string[];
    content: string[];
    date: string[];
    author: string[];
  };
  
  // Elements to remove before extraction
  removeSelectors: string[];
  
  // Rate limiting
  delayMs: number;
}

/**
 * Get assessmentRole for a source, with smart defaults
 */
function getAssessmentRole(config: SourceConfig): 'primary_analysis' | 'primary_reporting' | 'confirmation_only' | 'market_context' | 'experimental' {
  if (config.assessmentRole) return config.assessmentRole;
  
  // Default based on sourceType
  switch (config.sourceType) {
    case 'analysis':
    case 'government':
      return 'primary_analysis';
    case 'wire':
    case 'news':
      return 'primary_reporting';
    case 'telegram':
      return 'confirmation_only';
    default:
      return 'primary_reporting';
  }
}

// ============================================================
// SOURCE REGISTRY - All sources in one place
// ============================================================

export const SOURCE_REGISTRY: Record<string, SourceConfig> = {
  // === TIER 1: Wire Services & Primary Analysis ===
  
  // NOTE: AFP intentionally disabled public RSS/scraping - they sell content through syndication
  // Use AP + BBC as tier1 wire replacements instead
  
  // NOTE: Reuters is currently blocked (403/401 on all endpoints)
  // Tabled for now - using AP + BBC as replacement tier1 wires
  
  'apnews.com': {
    name: 'AP News',
    domain: 'apnews.com',
    reliability: 0.93,
    reliabilityTier: 'tier1',
    sourceType: 'wire',
    assessmentRole: 'primary_reporting',
    // RSS unreliable - use list-based ingestion instead
    listUrl: 'https://apnews.com/world-news',
    listSelector: 'a[href*="/article/"]',
    baseUrl: 'https://apnews.com',
    selectors: {
      title: ['h1.Page-headline', 'h1[class*="Headline"]', 'article h1', 'h1'],
      content: ['.RichTextStoryBody p', '.Article p', 'article p', '[class*="StoryBody"] p', 'main p'],
      date: ['.Timestamp', 'time[datetime]', '[class*="Timestamp"]'],
      author: ['.Page-authors', '.byline', '[class*="Author"]']
    },
    removeSelectors: ['.ad', '.related', 'aside', 'script', 'style', 'nav', 'footer'],
    delayMs: 2500
  },
  
  'understandingwar.org': {
    name: 'ISW',
    domain: 'understandingwar.org',
    reliability: 0.90,
    reliabilityTier: 'tier1',
    sourceType: 'analysis',
    assessmentRole: 'primary_analysis',  // Think tank analysis
    listUrl: 'https://www.understandingwar.org/publications',
    listSelector: 'a[href*="/backgrounder/"], a[href*="/research/"], .views-row a, .view-content a',
    baseUrl: 'https://www.understandingwar.org',
    selectors: {
      title: ['h1.page-title', 'h1'],
      content: ['.field-name-body p', '.body-content p', 'article p', '.node-content p', '.entry-content p', 'main p'],
      date: ['.field-name-post-date', '.date', 'time'],
      author: ['.field-name-field-author']
    },
    removeSelectors: ['.sidebar', 'nav', 'footer', 'script', 'style', '.share-buttons', '.social', '.related-posts'],
    delayMs: 2000
  },
  
  // === TIER 1: News ===
  
  'bbc.com': {
    name: 'BBC',
    domain: 'bbc.com',
    reliability: 0.88,
    reliabilityTier: 'tier1',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    rssUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    selectors: {
      title: ['h1#main-heading', 'h1[id*="heading"]', 'article h1', 'h1'],
      content: ['[data-component="text-block"] p', '[data-testid="paragraph"] p', 'article p', '.ssrcss-uf6wea-RichTextComponentWrapper p', '.article__body p', 'main p'],
      date: ['time[datetime]', '[data-testid="timestamp"]'],
      author: ['[data-testid="byline"]', '.author-name']
    },
    removeSelectors: ['.ad', 'aside', 'nav', 'footer', 'script', 'style', '[data-component="links-block"]', '[data-component="image-block"]'],
    delayMs: 2000
  },
  
  // === TIER 2: Regional & Specialized ===
  
  'aljazeera.com': {
    name: 'Al Jazeera',
    domain: 'aljazeera.com',
    reliability: 0.82,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    rssUrl: 'https://www.aljazeera.com/xml/rss/all.xml',
    selectors: {
      title: ['h1.article__title', 'header h1', 'article h1', 'h1'],
      content: ['.wysiwyg p', '.article__body p', 'article p', '[class*="article-body"] p', 'main p'],
      date: ['.article__date time', 'time[datetime]', '[class*="date"]'],
      author: ['.article__author-name', '[class*="author"]', '.byline']
    },
    removeSelectors: ['.ad', 'aside', '.related', 'script', 'style', 'nav', 'footer', '.more-on'],
    delayMs: 2000
  },
  
  // 🚫 DISABLED: Guardian blocks aggressively, ToS restrictive
  'theguardian.com': {
    name: 'The Guardian',
    domain: 'theguardian.com',
    reliability: 0.85,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'experimental',  // 🚫 DISABLED - blocks scrapers, ToS issues
    rssUrl: 'https://www.theguardian.com/world/rss',
    selectors: {
      title: ['h1[class*="headline"]', 'article h1', 'h1'],
      content: ['.article-body-commercial-selector p', '[data-gu-name="body"] p', 'article p', '#maincontent p', 'main p'],
      date: ['time[datetime]', '[class*="timestamp"]'],
      author: ['address a', '[rel="author"]', '[class*="byline"]']
    },
    removeSelectors: ['.ad', 'aside', 'script', 'style', 'nav', 'footer', '.related', 'figure'],
    delayMs: 1500
  },
  
  'criticalthreats.org': {
    name: 'Critical Threats',
    domain: 'criticalthreats.org',
    reliability: 0.87,
    reliabilityTier: 'tier1',
    sourceType: 'analysis',
    assessmentRole: 'primary_analysis',  // Think tank analysis
    listUrl: 'https://www.criticalthreats.org/analysis',
    listSelector: '.view-content a[href*="/analysis/"], .views-row a[href*="/analysis/"], article a[href*="/analysis/"], a[href*="/analysis/"]',
    baseUrl: 'https://www.criticalthreats.org',
    selectors: {
      title: ['h1.entry-title', 'h1'],
      content: ['.entry-content p', 'article p', 'main p'],
      date: ['.entry-date', 'time[datetime]'],
      author: ['.author']
    },
    removeSelectors: ['.sidebar', 'script', 'style', 'nav', 'footer'],
    delayMs: 2000
  },

  // === NEW TIER 1: Analysis & Think Tanks ===
  
  // 🚫 DISABLED: Axios blocks aggressively (403 errors in logs)
  'axios.com': {
    name: 'Axios',
    domain: 'axios.com',
    reliability: 0.88,
    reliabilityTier: 'tier1',
    sourceType: 'analysis',
    assessmentRole: 'experimental',  // 🚫 DISABLED - blocks all requests
    // List page blocked - use RSS feed instead
    rssUrl: 'https://api.axios.com/feed/',
    selectors: {
      title: ['h1', 'article h1', '[class*="headline"]'],
      content: ['[class*="story-body"] p', 'article p', 'main p', '[class*="content"] p'],
      date: ['time[datetime]', '[class*="date"]'],
      author: ['[class*="author"]', '.byline']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.ad', '[class*="newsletter"]', '[class*="related"]'],
    delayMs: 2000
  },
  
  'csis.org': {
    name: 'CSIS',
    domain: 'csis.org',
    reliability: 0.89,
    reliabilityTier: 'tier1',
    sourceType: 'analysis',
    assessmentRole: 'primary_analysis',  // Think tank analysis
    listUrl: 'https://www.csis.org/analysis',
    listSelector: 'a[href*="/analysis/"]',
    baseUrl: 'https://www.csis.org',
    selectors: {
      title: ['h1.page-title', 'h1', 'article h1'],
      content: ['.body-content p', '.field-body p', 'article p', 'main p'],
      date: ['.date', 'time[datetime]', '[class*="date"]'],
      author: ['.author', '[class*="author"]', '.byline']
    },
    removeSelectors: ['.sidebar', 'aside', 'nav', 'footer', 'script', 'style', '.related'],
    delayMs: 2500
  },
  
  'rusi.org': {
    name: 'RUSI',
    domain: 'rusi.org',
    reliability: 0.88,
    reliabilityTier: 'tier1',
    sourceType: 'analysis',
    assessmentRole: 'primary_analysis',  // Think tank analysis
    listUrl: 'https://www.rusi.org/explore-our-research/publications/commentary',
    listSelector: 'a[href*="/explore-our-research/"], a[href*="/publications/"]',
    baseUrl: 'https://www.rusi.org',
    selectors: {
      title: ['h1', 'article h1', '.page-title'],
      content: ['.article-content p', '.body p', 'article p', 'main p'],
      date: ['time[datetime]', '.date', '[class*="date"]'],
      author: ['.author', '[class*="author"]']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.sidebar'],
    delayMs: 2500
  },
  
  // === TIER 1: Government Sources ===
  
  'gov.uk': {
    name: 'UK MoD Defence Intelligence',
    domain: 'gov.uk',
    reliability: 0.92,
    reliabilityTier: 'tier1',
    sourceType: 'government',
    assessmentRole: 'primary_analysis',  // Government sources
    listUrl: 'https://www.gov.uk/government/collections/defence-intelligence-updates',
    listSelector: 'a[href*="/government/publications/"]',
    baseUrl: 'https://www.gov.uk',
    selectors: {
      title: ['h1', '.gem-c-title__text', 'article h1'],
      content: ['.govspeak p', '.gem-c-govspeak p', 'article p', 'main p'],
      date: ['time[datetime]', '.gem-c-metadata__definition'],
      author: ['.gem-c-metadata__definition']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related'],
    delayMs: 2000
  },
  
  // === NEW TIER 1: News ===
  
  'npr.org': {
    name: 'NPR',
    domain: 'npr.org',
    reliability: 0.87,
    reliabilityTier: 'tier1',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    listUrl: 'https://www.npr.org/sections/world/',
    listSelector: 'a[href*="/2025/"], a[href*="/2024/"]',
    baseUrl: 'https://www.npr.org',
    selectors: {
      title: ['h1', 'article h1', '.storytitle'],
      content: ['.storytext p', '#storytext p', 'article p', 'main p'],
      date: ['time[datetime]', '.dateblock', '[class*="date"]'],
      author: ['.byline', '[class*="author"]']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '#ad'],
    delayMs: 2000
  },
  
  'pbs.org': {
    name: 'PBS NewsHour',
    domain: 'pbs.org',
    reliability: 0.87,
    reliabilityTier: 'tier1',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    listUrl: 'https://www.pbs.org/newshour/world',
    listSelector: 'a[href*="/newshour/world/"]',
    baseUrl: 'https://www.pbs.org',
    selectors: {
      title: ['h1', 'article h1', '.post-title'],
      content: ['.body-text p', '.post-body p', 'article p', 'main p'],
      date: ['time[datetime]', '.post-date', '[class*="date"]'],
      author: ['.byline', '[class*="author"]']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related'],
    delayMs: 2000
  },
  
  // === NEW TIER 2: Regional News ===
  
  'france24.com': {
    name: 'France 24',
    domain: 'france24.com',
    reliability: 0.84,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    rssUrl: 'https://www.france24.com/en/rss',
    selectors: {
      title: ['h1', 'article h1', '.article__title'],
      content: ['.article__text p', '.t-content__body p', 'article p', 'main p'],
      date: ['time[datetime]', '.article__date', '[class*="date"]'],
      author: ['.article__author', '[class*="author"]']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
    delayMs: 2000
  },
  
  'dw.com': {
    name: 'Deutsche Welle',
    domain: 'dw.com',
    reliability: 0.85,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    rssUrl: 'https://rss.dw.com/rdf/rss-en-world',
    selectors: {
      title: ['h1', 'article h1', '.article-header h1'],
      content: ['.rich-text p', '.article-body p', 'article p', 'main p'],
      date: ['time[datetime]', '[class*="date"]'],
      author: ['.author', '[class*="author"]']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
    delayMs: 2000
  },
  
  'politico.eu': {
    name: 'Politico Europe',
    domain: 'politico.eu',
    reliability: 0.84,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    listUrl: 'https://www.politico.eu/section/foreign-affairs/',
    listSelector: 'a[href*="/article/"]',
    baseUrl: 'https://www.politico.eu',
    selectors: {
      title: ['h1', 'article h1', '.article-header h1'],
      content: ['.article__content p', '.story-text p', 'article p', 'main p'],
      date: ['time[datetime]', '[class*="date"]'],
      author: ['.author', '[class*="author"]', '.byline']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad', '.paywall'],
    delayMs: 2500
  },
  
  'japantimes.co.jp': {
    name: 'Japan Times',
    domain: 'japantimes.co.jp',
    reliability: 0.82,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    listUrl: 'https://www.japantimes.co.jp/news/world/',
    listSelector: 'a[href*="/news/"]',
    baseUrl: 'https://www.japantimes.co.jp',
    selectors: {
      title: ['h1', 'article h1', '.article-title'],
      content: ['.article-body p', '.jtarticle p', 'article p', 'main p'],
      date: ['time[datetime]', '.date', '[class*="date"]'],
      author: ['.author', '[class*="author"]', '.byline']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
    delayMs: 2000
  },
  
  // === TIER 2: Ukraine-Specific ===
  
  'kyivindependent.com': {
    name: 'Kyiv Independent',
    domain: 'kyivindependent.com',
    reliability: 0.83,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    // List page blocked - use RSS feed instead
    rssUrl: 'https://kyivindependent.com/feed/',
    selectors: {
      title: ['h1', 'article h1', '.post-title'],
      content: ['.post-content p', '.article-content p', 'article p', 'main p'],
      date: ['time[datetime]', '.post-date', '[class*="date"]'],
      author: ['.author', '[class*="author"]', '.byline']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad', '.newsletter'],
    delayMs: 2000
  },
  
  'kyivpost.com': {
    name: 'Kyiv Post',
    domain: 'kyivpost.com',
    reliability: 0.80,
    reliabilityTier: 'tier2',
    sourceType: 'news',
    assessmentRole: 'primary_reporting',  // News source
    listUrl: 'https://www.kyivpost.com/war',
    listSelector: 'a[href*="/post/"]',
    baseUrl: 'https://www.kyivpost.com',
    selectors: {
      title: ['h1', 'article h1', '.article-title'],
      content: ['.article-body p', '.post-content p', 'article p', 'main p'],
      date: ['time[datetime]', '.date', '[class*="date"]'],
      author: ['.author', '[class*="author"]', '.byline']
    },
    removeSelectors: ['aside', 'nav', 'footer', 'script', 'style', '.related', '.ad'],
    delayMs: 2000
  }
};