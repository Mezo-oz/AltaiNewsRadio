/**
 * Canonical Source Identity Enforcement
 *
 * INVARIANT: Every signal MUST resolve to a canonical sourceId
 * INVARIANT: Missing sourceId = FAIL CLOSED
 * INVARIANT: All source mappings are deterministic
 *
 * Canonical format: {type}:{identifier}
 * Examples:
 * - telegram:rybar
 * - news:reuters
 * - thinktank:isw
 * - gov:mod_ukraine
 * - social:twitter_osint
 *
 * @version 1.0
 */
export type SourceType = 'telegram' | 'news' | 'thinktank' | 'gov' | 'social' | 'wire' | 'blog' | 'official' | 'unknown';
export interface CanonicalSource {
    sourceId: string;
    type: SourceType;
    identifier: string;
    displayName: string;
    reliability: number;
    bias?: 'pro_russia' | 'pro_ukraine' | 'pro_west' | 'pro_iran' | 'neutral' | 'unknown';
    region?: string;
    verified: boolean;
}
export interface SourceResolutionResult {
    success: boolean;
    source?: CanonicalSource;
    error?: string;
    errorCode?: SourceErrorCode;
    rawInput: string;
    resolvedAt: number;
}
export type SourceErrorCode = 'MISSING_SOURCE' | 'UNRESOLVABLE_SOURCE' | 'AMBIGUOUS_SOURCE' | 'BLOCKED_SOURCE' | 'INVALID_FORMAT';
/**
 * Resolve a source string to its canonical sourceId.
 *
 * INVARIANT: Missing source = FAIL CLOSED
 * INVARIANT: All resolutions are logged
 */
export declare function resolveSource(rawSource: string | undefined | null): SourceResolutionResult;
/**
 * Enforce that a packet has a valid canonical source.
 *
 * INVARIANT: Throws if source cannot be resolved
 */
export declare function requireCanonicalSource(packet: {
    source?: string;
    sourceId?: string;
}): CanonicalSource;
/**
 * Get canonical source by ID
 */
export declare function getCanonicalSource(sourceId: string): CanonicalSource | undefined;
/**
 * Check if a source is in the registry
 */
export declare function isKnownSource(sourceId: string): boolean;
/**
 * List all canonical sources
 */
export declare function listCanonicalSources(): CanonicalSource[];
/**
 * Add a new canonical source to the registry
 */
export declare function registerSource(source: CanonicalSource): void;
//# sourceMappingURL=source-identity.d.ts.map