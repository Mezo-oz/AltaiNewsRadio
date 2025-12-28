/**
 * Invariant Monitoring Types (V1.1)
 *
 * Read-only system integrity checks.
 * Alerts only — NEVER mutates state.
 */
export type InvariantStatus = "PASS" | "WARN" | "FAIL";
export interface InvariantViolation {
    invariant: string;
    status: InvariantStatus;
    message: string;
    context?: Record<string, unknown>;
}
export interface InvariantReport {
    generatedAt: string;
    systemVersion: string;
    overallStatus: InvariantStatus;
    violations: InvariantViolation[];
    summary: {
        checked: number;
        passed: number;
        warnings: number;
        failed: number;
    };
}
//# sourceMappingURL=invariantTypes.d.ts.map