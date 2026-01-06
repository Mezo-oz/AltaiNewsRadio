export interface EligibilityCheckResult {
    eligibleForAssessment: boolean;
    eligibilityReason: string;
    allowedAssessmentLevel: "none" | "triage" | "deep";
    retryAfter?: string;
}
export declare function checkAssessmentEligibility(marketId: string, country: string): Promise<EligibilityCheckResult>;
//# sourceMappingURL=eligibility-checker.d.ts.map