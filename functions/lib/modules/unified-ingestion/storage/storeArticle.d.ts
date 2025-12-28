import type { Article } from "../core/types";
/**
 * Store article with full deduplication, cleanliness validation, and quarantine
 * NOW USES: Unicode-aware content validation + Telegram source bypass
 */
export declare function storeArticle(article: Article): Promise<{
    stored: boolean;
    reason?: string;
    quarantined?: boolean;
}>;
//# sourceMappingURL=storeArticle.d.ts.map