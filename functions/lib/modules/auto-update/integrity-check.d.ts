/**
 * Integrity & Consistency Check for Structured Intelligence Data
 * Validates all JSON files before deployment or auto-update
 */
export interface ValidationResult {
    file: string;
    valid: boolean;
    errors: string[];
    warnings: string[];
}
export interface IntegrityReport {
    timestamp: string;
    overallValid: boolean;
    totalFiles: number;
    validFiles: number;
    invalidFiles: number;
    totalErrors: number;
    totalWarnings: number;
    results: ValidationResult[];
    summary: {
        actors: {
            valid: number;
            invalid: number;
        };
        indicators: {
            valid: number;
            invalid: number;
        };
        timelines: {
            valid: number;
            invalid: number;
        };
        scenarios: {
            valid: number;
            invalid: number;
        };
        organizations: {
            valid: number;
            invalid: number;
        };
    };
}
export declare function runIntegrityCheck(dataBasePath: string): IntegrityReport;
//# sourceMappingURL=integrity-check.d.ts.map