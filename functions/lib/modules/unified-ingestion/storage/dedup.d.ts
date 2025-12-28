import type { Article } from "../core/types";
/**
 * Check for duplicates using URL + hash + fingerprint
 * Per ChatGPT review: some sources republish with tiny changes
 */
export declare function checkDuplicate(article: Article): Promise<{
    isDuplicate: boolean;
    reason?: string;
}>;
//# sourceMappingURL=dedup.d.ts.map