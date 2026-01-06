/**
 * ASSESSMENT ELIGIBILITY CHECKER
 *
 * Main entry point for checking assessment eligibility.
 * MUST be called BEFORE any LLM invocation.
 *
 * @version 1.0.0
 */
import { EligibilityCheckResult, MarketAssessmentPolicy } from './types-eligibility';
export declare function checkAssessmentEligibility(marketId: string, country: string, policy?: MarketAssessmentPolicy): Promise<EligibilityCheckResult>;
export declare function hasRecentOsint(country: string, maxAgeHours?: number): Promise<boolean>;
export declare function batchCheckEligibility(markets: Array<{
    marketId: string;
    country: string;
}>): Promise<Map<string, EligibilityCheckResult>>;
export { countRecentPackets, computeSourceDiversity } from './eligibility-metrics';
//# sourceMappingURL=eligibility-checker.d.ts.map