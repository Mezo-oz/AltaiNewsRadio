/**
 * ASSESSMENT HARDENING - INTEGRITY METRICS
 *
 * Metric collection for daily integrity snapshots.
 *
 * @version 1.0.0
 */
export declare function getAssessmentMetrics(): Promise<{
    marketsAssessed: number;
    marketsSkippedLowEvidence: number;
    marketsSkippedPolicy: number;
    fallbackCount: number;
    totalAssessments: number;
}>;
export declare function getProposalMetrics(): Promise<{
    pendingProposals: number;
    oldestPendingProposalHours: number;
    proposalsPromotedToday: number;
    proposalsRejectedToday: number;
}>;
export declare function getIngestionMetrics(): Promise<{
    packetsReceivedToday: number;
    uniqueSourcesActive: number;
    countriesWithFreshData: string[];
}>;
//# sourceMappingURL=integrity-metrics.d.ts.map