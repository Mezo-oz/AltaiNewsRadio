/**
 * SOURCE REGISTRY - SINGLE SOURCE OF TRUTH
 *
 * Canonical registry for all OSINT sources.
 * Tier, display name, language, and metadata in one place.
 *
 * @version 1.0.0
 */
export type SourceTier = 1 | 2 | 3;
export declare const SOURCE_TIER_DESCRIPTIONS: Record<SourceTier, string>;
export interface SourceEntry {
    id: string;
    displayName: string;
    tier: SourceTier;
    language: 'en' | 'ru' | 'uk' | 'he' | 'ar' | 'zh' | 'fa';
    country: string;
    type: 'telegram' | 'rss' | 'twitter' | 'website';
    telegramUsername?: string;
    url?: string;
    active: boolean;
    notes?: string;
}
export declare const SOURCE_REGISTRY: Record<string, SourceEntry>;
export declare function getSource(sourceId: string): SourceEntry | null;
export declare function getSourceTier(sourceId: string): SourceTier;
export declare function getSourceDisplayName(sourceId: string): string;
export declare function getSourcesByTier(tier: SourceTier): SourceEntry[];
export declare function getSourcesByCountry(country: string): SourceEntry[];
export declare function getActiveSources(): SourceEntry[];
export declare function getTierWeight(tier: SourceTier): number;
//# sourceMappingURL=source-registry.d.ts.map