export declare function hashApiKey(rawKey: string): string;
/**
 * Generate a new API key with hash
 * Format: anr_live_<uuid> or anr_test_<uuid>
 */
export declare function generateApiKey(prefix?: "anr_live" | "anr_test"): {
    rawKey: string;
    keyHash: string;
};
//# sourceMappingURL=keyUtils.d.ts.map