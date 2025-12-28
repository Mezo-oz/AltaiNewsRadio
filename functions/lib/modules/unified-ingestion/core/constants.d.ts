export declare const COVERAGE_THRESHOLD = 0.8;
export declare const MIN_WORD_COUNT = 100;
export declare const MIN_CONTENT_RATIO = 0.7;
export declare const QUARANTINE_THRESHOLDS: {
    minLetterRatio: number;
    maxBoilerplateCount: number;
    minUniqueLineRatio: number;
};
export declare const CIRCUIT_BREAKER_CONFIG: {
    maxConsecutiveFailures: number;
    pauseDurationMs: number;
    maxArticlesPerSourcePerRun: number;
    maxTotalFetchesPerCategoryRun: number;
};
export declare const REGION_KEYWORDS: Record<string, string[]>;
export declare function detectRegions(text: string): string[];
//# sourceMappingURL=constants.d.ts.map