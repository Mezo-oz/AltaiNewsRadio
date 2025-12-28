export interface SourceConfig {
    name: string;
    domain: string;
    reliability: number;
    reliabilityTier: 'tier1' | 'tier2' | 'tier3';
    sourceType: 'wire' | 'analysis' | 'news' | 'telegram' | 'government';
    assessmentRole?: 'primary_analysis' | 'primary_reporting' | 'confirmation_only' | 'market_context' | 'experimental';
    rssUrl?: string;
    listUrl?: string;
    listSelector?: string;
    baseUrl?: string;
    selectors: {
        title: string[];
        content: string[];
        date: string[];
        author: string[];
    };
    removeSelectors: string[];
    delayMs: number;
}
export declare const SOURCE_REGISTRY: Record<string, SourceConfig>;
//# sourceMappingURL=sourceRegistry.d.ts.map