/**
 * Store Article - PATCHED for Canonical OSINT Path
 *
 * CHANGES:
 * - Writes to osint_packets/{country}/{id} via writeCanonicalPacket()
 * - REMOVED: articles/{id} write
 * - REMOVED: articles_by_region/{region}/{id} write
 * - KEPT: All dedup logic, quarantine logic, cleanliness checks
 *
 * @version 2.1.0 - Added source normalization at write time
 */
import type { Article } from "../core/types";
/**
 * Store article with full deduplication, cleanliness validation, and quarantine
 * NOW WRITES TO: osint_packets/{country}/{id} (canonical path)
 */
export declare function storeArticle(article: Article): Promise<{
    stored: boolean;
    reason?: string;
    quarantined?: boolean;
}>;
//# sourceMappingURL=storeArticle.d.ts.map