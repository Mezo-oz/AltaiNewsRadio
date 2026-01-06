/**
 * ASSESSMENT HARDENING - SKIP RECORDS
 *
 * Records skipped assessments for ops visibility.
 *
 * @version 1.0.0
 */
import { EligibilityCheckResult, AssessmentSkipRecord } from './types-eligibility';
export declare function writeSkipRecord(marketId: string, country: string, eligibility: EligibilityCheckResult): Promise<void>;
export declare function getSkipRecords(marketId: string, limit?: number): Promise<AssessmentSkipRecord[]>;
export declare function countSkipsToday(marketId: string): Promise<number>;
//# sourceMappingURL=skip-records.d.ts.map