import type { Article } from "../core/types";
import type { SourceConfig } from "../sources/sourceRegistry";
/**
 * Fetch URL with retry logic
 * EXPORTED for use by ingestFromList
 */
export declare function fetchWithRetry(url: string, retries?: number): Promise<{
    html: string;
    durationMs: number;
} | null>;
/**
 * Extract full article content - NEVER TRUNCATES
 */
export declare function extractArticle(url: string, config: SourceConfig): Promise<Article | null>;
//# sourceMappingURL=extractArticle.d.ts.map