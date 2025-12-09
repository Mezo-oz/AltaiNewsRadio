/**
 * News Fetching and Event Extraction
 * Monitors multiple sources for world events that may require data updates
 */
export interface NewsItem {
    title: string;
    description: string;
    source: string;
    url: string;
    publishedAt: string;
    relevanceScore?: number;
}
export interface ExtractedEvent {
    type: 'leader_change' | 'death' | 'election' | 'coup' | 'war' | 'ceasefire' | 'treaty' | 'sanctions' | 'military_action' | 'political_crisis' | 'economic_crisis' | 'territorial_change' | 'organization_change' | 'other';
    summary: string;
    entities: string[];
    date: string;
    sources: string[];
    confidence: 'high' | 'medium' | 'low';
    potentialImpact: string[];
}
/**
 * Fetch news from NewsAPI (requires API key)
 */
export declare function fetchNewsAPI(region: string, apiKey: string, hours?: number): Promise<NewsItem[]>;
/**
 * Fetch news from GDELT (free, no API key required)
 */
export declare function fetchGDELT(region: string, hours?: number): Promise<NewsItem[]>;
/**
 * Fetch news from Bing News API (requires API key)
 */
export declare function fetchBingNews(region: string, apiKey: string, count?: number): Promise<NewsItem[]>;
/**
 * Classify what type of event a news item represents
 */
export declare function classifyEventType(title: string, description: string): string;
/**
 * Filter news items that are likely to require data updates
 */
export declare function filterSignificantNews(news: NewsItem[]): NewsItem[];
/**
 * Deduplicate news items by similarity
 */
export declare function deduplicateNews(news: NewsItem[]): NewsItem[];
/**
 * Fetch news from all available sources for a region
 */
export declare function fetchAllNews(region: string, config: {
    newsApiKey?: string;
    bingApiKey?: string;
    hours?: number;
}): Promise<NewsItem[]>;
/**
 * Check if a source is trusted
 */
export declare function isTrustedSource(url: string): boolean;
/**
 * Filter news to only trusted sources
 */
export declare function filterTrustedSources(news: NewsItem[]): NewsItem[];
/**
 * Count trusted sources for an event
 */
export declare function countTrustedSources(news: NewsItem[], eventKeywords: string[]): number;
//# sourceMappingURL=news-fetcher.d.ts.map